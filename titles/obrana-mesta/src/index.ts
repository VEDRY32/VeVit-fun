/**
 * Obrana města — klik vystřelí protiraketu z nejbližší věže s náboji.
 * Klávesnicí: šipky hýbou zaměřovačem, Z / X / C pálí z levé / prostřední / pravé věže.
 */

import {
  mountCanvasGame, drawHeader, createParticles, herniPaleta, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { manifest } from './manifest.js';

export { manifest };

const VW = 720;
const VH = 540;
const GROUND = VH - 40;
const TOWERS = [60, VW / 2, VW - 60];
const CITIES = [140, 210, 280, 440, 510, 580];
const AMMO = 10;

export const keymap: Partial<Keymap> = { b: ['KeyZ'], a: ['KeyX', 'Space'], x: ['KeyC'] };
export const controlHints = [
  { action: 'pointer', label: 'Vystřelit do místa', keys: 'klik / tap' },
  { action: 'left', label: 'Zaměřovač', keys: 'šipky' },
  { action: 'a', label: 'Levá / prostřední / pravá věž', keys: 'Z X C' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'kam má raketa letět' },
];

interface Missile { x0: number; y0: number; x: number; y: number; tx: number; ty: number; speed: number; split: number; enemy: boolean }
interface Blast { x: number; y: number; r: number; age: number; max: number }

function drawScene(c: CanvasRenderingContext2D, cities: boolean[], ammo: number[], t: number): void {
  const sky = c.createLinearGradient(0, 0, 0, VH);
  sky.addColorStop(0, '#0B1026');
  sky.addColorStop(1, '#2A1B3D');
  c.fillStyle = sky;
  c.fillRect(0, 0, VW, VH);
  c.fillStyle = '#3F2E1E';
  c.fillRect(0, GROUND, VW, VH - GROUND);
  c.fillStyle = '#65A30D';
  c.fillRect(0, GROUND, VW, 4);
  cities.forEach((alive, i) => {
    const x = CITIES[i]!;
    if (!alive) {
      c.fillStyle = '#44403C';
      c.fillRect(x - 22, GROUND - 6, 44, 6);
      return;
    }
    const heights = [18, 28, 22, 34, 16];
    heights.forEach((h, k) => {
      c.fillStyle = k % 2 ? '#60A5FA' : '#93C5FD';
      c.fillRect(x - 24 + k * 10, GROUND - h, 9, h);
      c.fillStyle = 'rgba(253,224,71,0.85)';
      for (let wy = GROUND - h + 4; wy < GROUND - 3; wy += 6) if ((k + wy + Math.floor(t)) % 3) c.fillRect(x - 22 + k * 10, wy, 2, 2);
    });
  });
  TOWERS.forEach((x, i) => {
    c.fillStyle = '#78716C';
    c.beginPath();
    c.moveTo(x - 30, GROUND); c.lineTo(x - 14, GROUND - 22); c.lineTo(x + 14, GROUND - 22); c.lineTo(x + 30, GROUND);
    c.fill();
    c.fillStyle = '#E7E5E4';
    for (let k = 0; k < ammo[i]!; k++) c.fillRect(x - 13 + (k % 5) * 6, GROUND - 18 + Math.floor(k / 5) * 7, 3, 5);
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const rng = ctx.rng;
    const fx = createParticles(rng.fork('fx'), 400);
    const cities = CITIES.map(() => true);
    let ammo = TOWERS.map(() => AMMO);
    let missiles: Missile[] = [];
    let blasts: Blast[] = [];
    let wave = 0;
    let toLaunch = 0;
    let launchTimer = 0;
    let score = 0;
    let between = 0;
    const cross = { x: VW / 2, y: VH / 2 };

    const targets = (): number[] => [...CITIES.filter((_, i) => cities[i]), ...TOWERS];
    const startWave = (): void => {
      wave++;
      toLaunch = 8 + wave * 3;
      launchTimer = 60;
      ammo = TOWERS.map(() => AMMO);
      api.juice.float(VW / 2, VH / 2 - 40, `Vlna ${wave}`, ctx.theme.accent, 30);
    };
    const enemy = (x0: number, y0: number): Missile => {
      const tx = rng.pick(targets());
      return { x0, y0, x: x0, y: y0, tx, ty: GROUND - 6, speed: 0.55 + wave * 0.09 + rng.range(0, 0.25), split: wave >= 3 && rng.chance(0.18) ? rng.range(150, 280) : 0, enemy: true };
    };
    const fire = (tower: number, x: number, y: number): void => {
      if (y > GROUND - 30) return;
      let t = tower;
      if (t < 0) {
        const order = [0, 1, 2].filter((k) => ammo[k]! > 0).sort((a, b) => Math.abs(TOWERS[a]! - x) - Math.abs(TOWERS[b]! - x));
        t = order[0] ?? -1;
      }
      if (t < 0 || ammo[t]! <= 0) { ctx.audio.play('error'); return; }
      ammo[t]!--;
      const x0 = TOWERS[t]!, y0 = GROUND - 24;
      missiles.push({ x0, y0, x: x0, y: y0, tx: x, ty: y, speed: t === 1 ? 9 : 6.5, split: 0, enemy: false });
      ctx.audio.play('move');
    };
    startWave();

    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        const input = ctx.input;
        const p = input.pointer;
        if (p.pressed) fire(-1, p.x, p.y);
        if (input.held('left')) cross.x -= 6;
        if (input.held('right')) cross.x += 6;
        if (input.held('up')) cross.y -= 6;
        if (input.held('down')) cross.y += 6;
        cross.x = Math.max(0, Math.min(VW, cross.x));
        cross.y = Math.max(50, Math.min(GROUND - 30, cross.y));
        if (input.pressed('b')) fire(0, cross.x, cross.y);
        if (input.pressed('a')) fire(1, cross.x, cross.y);
        if (input.pressed('x')) fire(2, cross.x, cross.y);

        if (between > 0) {
          if (--between === 0) startWave();
        } else if (toLaunch > 0 && --launchTimer <= 0) {
          missiles.push(enemy(rng.range(20, VW - 20), 44));
          toLaunch--;
          launchTimer = Math.max(14, 70 - wave * 6) + rng.int(0, 30);
        }

        const spawned: Missile[] = [];
        for (const m of missiles) {
          const dx = m.tx - m.x, dy = m.ty - m.y, d = Math.hypot(dx, dy);
          if (d <= m.speed) {
            m.x = m.tx; m.y = m.ty;
            blasts.push({ x: m.x, y: m.y, r: 0, age: 0, max: m.enemy ? 26 : 42 });
            if (m.enemy) {
              const ci = CITIES.findIndex((x, i) => cities[i] && Math.abs(x - m.x) < 30);
              if (ci >= 0) { cities[ci] = false; api.juice.shake(8, 0.35); ctx.audio.play('lose'); fx.emit({ x: m.x, y: GROUND - 10, count: 40, color: herniPaleta.oranzova, speed: 3, life: 40 }); }
              const ti = TOWERS.findIndex((x) => Math.abs(x - m.x) < 30);
              if (ti >= 0) ammo[ti] = 0;
            } else ctx.audio.play('hit');
            m.speed = -1;
            continue;
          }
          m.x += (dx / d) * m.speed;
          m.y += (dy / d) * m.speed;
          if (m.enemy && m.split && m.y > m.split) {
            m.split = 0;
            for (let k = 0; k < 2; k++) { const e = enemy(m.x, m.y); e.x0 = m.x; e.y0 = m.y; spawned.push(e); }
          }
        }
        missiles = missiles.filter((m) => m.speed > 0).concat(spawned);
        for (const b of blasts) {
          b.age++;
          b.r = b.age < 20 ? (b.age / 20) * b.max : b.max * (1 - (b.age - 20) / 25);
          for (const m of missiles) {
            if (!m.enemy || m.speed < 0) continue;
            if (Math.hypot(m.x - b.x, m.y - b.y) < b.r) {
              m.speed = -1;
              score += 25 * Math.min(4, wave);
              api.juice.float(m.x, m.y, `+${25 * Math.min(4, wave)}`, '#FDE68A', 13);
              blasts.push({ x: m.x, y: m.y, r: 0, age: 0, max: 30 });
              fx.emit({ x: m.x, y: m.y, count: 10, color: '#FDE68A', speed: 2, life: 24 });
            }
          }
        }
        missiles = missiles.filter((m) => m.speed > 0);
        blasts = blasts.filter((b) => b.age < 45);
        api.score(score);

        if (!cities.some(Boolean)) { api.finish({ win: false, score, stats: { vlna: wave } }); return; }
        if (between === 0 && toLaunch === 0 && !missiles.some((m) => m.enemy)) {
          const bonus = cities.filter(Boolean).length * 100 + ammo.reduce((a, b) => a + b, 0) * 5;
          score += bonus;
          api.juice.float(VW / 2, VH / 2, `Vlna ubráněna +${bonus}`, herniPaleta.zelena, 22);
          ctx.audio.play('levelUp');
          between = 150;
        }
      },
      draw(c, t) {
        drawScene(c, cities, ammo, t);
        for (const m of missiles) {
          c.strokeStyle = m.enemy ? withAlpha(herniPaleta.cervena, 0.8) : withAlpha('#93C5FD', 0.8);
          c.lineWidth = 2;
          c.beginPath(); c.moveTo(m.x0, m.y0); c.lineTo(m.x, m.y); c.stroke();
          c.fillStyle = '#FFFFFF';
          c.fillRect(m.x - 1.5, m.y - 1.5, 3, 3);
          if (!m.enemy) {
            c.strokeStyle = '#93C5FD';
            c.beginPath(); c.moveTo(m.tx - 5, m.ty - 5); c.lineTo(m.tx + 5, m.ty + 5); c.moveTo(m.tx + 5, m.ty - 5); c.lineTo(m.tx - 5, m.ty + 5); c.stroke();
          }
        }
        for (const b of blasts) {
          const g = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, Math.max(1, b.r));
          g.addColorStop(0, '#FFFFFF');
          g.addColorStop(0.5, '#FDE68A');
          g.addColorStop(1, withAlpha(herniPaleta.oranzova, 0.2));
          c.fillStyle = g;
          c.beginPath(); c.arc(b.x, b.y, Math.max(0, b.r), 0, Math.PI * 2); c.fill();
        }
        fx.render(c);
        c.strokeStyle = ctx.theme.accent;
        c.lineWidth = 2;
        c.beginPath(); c.arc(cross.x, cross.y, 9, 0, Math.PI * 2); c.moveTo(cross.x - 14, cross.y); c.lineTo(cross.x + 14, cross.y); c.moveTo(cross.x, cross.y - 14); c.lineTo(cross.x, cross.y + 14); c.stroke();
        drawHeader(c, VW, `Skóre ${score}`, `Vlna ${wave} · města ${cities.filter(Boolean).length}`, ctx.theme);
      },
    };
  });
}

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  c.save();
  c.scale(canvas.width / VW, canvas.height / VH);
  drawScene(c, [true, true, false, true, true, true], [7, 10, 4], t);
  for (let i = 0; i < 5; i++) {
    const x0 = 80 + i * 140, k = ((t * 0.25 + i * 0.37) % 1);
    const x = x0 + (CITIES[i]! - x0) * k, y = 40 + (GROUND - 40) * k;
    c.strokeStyle = withAlpha(herniPaleta.cervena, 0.8);
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(x0, 40); c.lineTo(x, y); c.stroke();
  }
  const r = 20 + Math.sin(t * 3) * 14;
  c.fillStyle = '#FDE68A';
  c.beginPath(); c.arc(VW / 2, 220, Math.abs(r), 0, Math.PI * 2); c.fill();
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints };
