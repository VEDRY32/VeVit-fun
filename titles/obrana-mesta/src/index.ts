/**
 * Obrana města — klik vystřelí protiraketu z nejbližší věže s náboji.
 * Klávesnicí: šipky hýbou zaměřovačem, Z / X / C pálí z levé / prostřední / pravé věže.
 */

import {
  mountCanvasGame, drawHeader, createParticles, createMotion, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { manifest } from './manifest.js';
import { CITIES, GROUND, TOWERS, VH, VW, drawBlast, drawCross, drawMissile, drawScene } from './render.js';

export { manifest };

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

interface Missile { x0: number; y0: number; x: number; y: number; tx: number; ty: number; speed: number; split: number; enemy: boolean; vx: number; vy: number }
/** `chain` je pořadí v řetězu výbuchů; každý další dává víc bodů. */
interface Blast { x: number; y: number; r: number; age: number; max: number; chain: number; enemy: boolean }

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
    let lastX = -1;
    let lastY = -1;
    let best = 1;
    const motion = createMotion(ctx.theme.reducedMotion);
    const cross = { x: VW / 2, y: VH / 2 };

    const targets = (): number[] => [...CITIES.filter((_, i) => cities[i]), ...TOWERS];
    const startWave = (): void => {
      wave++;
      toLaunch = 8 + wave * 3;
      // Každou čtvrtou vlnu se jedna čtvrť opraví, takže se dá vrátit do hry.
      const ruin = cities.indexOf(false);
      if (wave % 4 === 0 && ruin >= 0) {
        cities[ruin] = true;
        api.juice.float(CITIES[ruin]!, GROUND - 70, 'Čtvrť opravena', herniPaleta.zelena, 18);
        ctx.audio.play('levelUp');
      }
      launchTimer = 60;
      ammo = TOWERS.map(() => AMMO);
      api.juice.float(VW / 2, VH / 2 - 40, `Vlna ${wave}`, ctx.theme.accent, 30);
    };
    const enemy = (x0: number, y0: number): Missile => {
      const tx = rng.pick(targets());
      return { x0, y0, x: x0, y: y0, tx, ty: GROUND - 6, speed: 0.55 + wave * 0.09 + rng.range(0, 0.25), split: wave >= 3 && rng.chance(0.18) ? rng.range(150, 280) : 0, enemy: true, vx: 0, vy: 0 };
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
      missiles.push({ x0, y0, x: x0, y: y0, tx: x, ty: y, speed: t === 1 ? 9 : 6.5, split: 0, enemy: false, vx: 0, vy: 0 });
      motion.play(`raz${t}`, 0.25);
      fx.emit({ x: x0, y: y0, count: 10, color: '#CBD5E1', speed: 1.4, life: 26, size: 8, gravity: -0.02, shape: 'kruh' });
      ctx.audio.play('shoot');
    };
    startWave();

    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        const input = ctx.input;
        const p = input.pointer;
        if (p.inside && (p.x !== lastX || p.y !== lastY)) { lastX = p.x; lastY = p.y; cross.x = p.x; cross.y = p.y; }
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
            blasts.push({ x: m.x, y: m.y, r: 0, age: 0, max: m.enemy ? 26 : 42, chain: 0, enemy: m.enemy });
            if (m.enemy) {
              const ci = CITIES.findIndex((x, i) => cities[i] && Math.abs(x - m.x) < 30);
              if (ci >= 0) { cities[ci] = false; api.juice.shake(11, 0.45); api.juice.freeze(0.07); api.juice.flash(herniPaleta.oranzova, 0.25); ctx.audio.play('explode', 0.7); fx.emit({ x: m.x, y: GROUND - 14, count: 26, color: '#7D93C8', speed: 4.5, speedVariance: 3, life: 60, size: 9, gravity: 0.16, shape: 'ulomek' }); fx.emit({ x: m.x, y: GROUND - 14, count: 24, color: herniPaleta.oranzova, speed: 3.5, life: 34, size: 5, gravity: 0.05, shape: 'jiskra', glow: true }); }
              const ti = TOWERS.findIndex((x) => Math.abs(x - m.x) < 30);
              if (ti >= 0) { ammo[ti] = 0; api.juice.shake(5, 0.25); }
            } else ctx.audio.play('explode', 1.4);
            m.speed = -1;
            continue;
          }
          m.vx = (dx / d) * m.speed;
          m.vy = (dy / d) * m.speed;
          m.x += m.vx;
          m.y += m.vy;
          if (!m.enemy && api.ticks() % 2 === 0) fx.emit({ x: m.x - m.vx, y: m.y - m.vy, count: 1, color: '#94A3B8', speed: 0.3, life: 26, size: 6, gravity: -0.01, shape: 'kruh' });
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
              const chain = b.chain + 1;
              const gain = 25 * Math.min(4, wave) * Math.min(5, chain);
              score += gain;
              best = Math.max(best, chain);
              api.juice.float(m.x, m.y, chain > 1 ? `+${gain} řetěz ×${Math.min(5, chain)}` : `+${gain}`, chain > 1 ? herniPaleta.zelena : '#FDE68A', 13 + Math.min(10, chain * 2));
              ctx.audio.play('explode', 1 + chain * 0.1);
              blasts.push({ x: m.x, y: m.y, r: 0, age: 0, max: 30, chain, enemy: true });
              fx.emit({ x: m.x, y: m.y, count: 12, color: '#FDE68A', speed: 2.6, life: 28, size: 5, gravity: 0.05, shape: 'jiskra', glow: true });
            }
          }
        }
        missiles = missiles.filter((m) => m.speed > 0);
        blasts = blasts.filter((b) => b.age < 45);
        api.score(score);

        if (!cities.some(Boolean)) { api.finish({ win: false, score, stats: { vlna: wave, retez: best } }); return; }
        if (between === 0 && toLaunch === 0 && !missiles.some((m) => m.enemy)) {
          const bonus = cities.filter(Boolean).length * 100 + ammo.reduce((a, b) => a + b, 0) * 5;
          score += bonus;
          api.juice.float(VW / 2, VH / 2, `Vlna ubráněna +${bonus}`, herniPaleta.zelena, 22);
          ctx.audio.play('levelUp');
          between = 150;
        }
      },
      draw(c, t, { alpha, dt }) {
        motion.tick(dt);
        const k = alpha - 1;
        const still = ctx.theme.reducedMotion;
        drawScene(c, cities, ammo, cross, (i) => (motion.running(`raz${i}`) ? 1 - motion.t(`raz${i}`) : 0), still ? 0 : t);
        for (const m of missiles) {
          if (!m.enemy) {
            c.strokeStyle = 'rgba(147,197,253,0.8)';
            c.lineWidth = 2;
            c.beginPath(); c.moveTo(m.tx - 5, m.ty - 5); c.lineTo(m.tx + 5, m.ty + 5); c.moveTo(m.tx + 5, m.ty - 5); c.lineTo(m.tx - 5, m.ty + 5); c.stroke();
          }
          drawMissile(c, m.x0, m.y0, m.x + m.vx * k, m.y + m.vy * k, m.enemy, m.split > 0, t);
        }
        for (const b of blasts) drawBlast(c, b.x, b.y, b.r, b.age + k, b.max, b.enemy);
        fx.render(c, alpha);
        if (!api.isFinished()) drawCross(c, cross.x, cross.y, ctx.theme.accent, still ? 0 : t, ammo.some((n) => n > 0));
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
  const aim = { x: VW / 2 + Math.sin(t * 0.7) * 200, y: 200 };
  drawScene(c, [true, true, false, true, true, true], [7, 10, 4], aim, () => 0, t);
  for (let i = 0; i < 5; i++) {
    const x0 = 80 + i * 140, k = (t * 0.22 + i * 0.37) % 1, stop = 0.5 + i * 0.08;
    const at = (p: number): [number, number] => [x0 + (CITIES[i]! - x0) * p, 20 + (GROUND - 20) * p];
    const [x, y] = at(k), [bx, by] = at(stop);
    if (k < stop) drawMissile(c, x0, 20, x, y, true, i === 2, t);
    else { const age = (k - stop) * 150; drawBlast(c, bx, by, age < 20 ? age * 2 : Math.max(0, 40 * (1 - (age - 20) / 25)), age, 40, i % 2 === 0); }
    const from = TOWERS[i % 3]!;
    const m = (k - stop + 0.22) / 0.22;
    if (m > 0 && m < 1) drawMissile(c, from, GROUND - 24, from + (bx - from) * m, GROUND - 24 + (by - GROUND + 24) * m, false, false, t);
  }
  c.restore();
}

export const hintAnchor = 'vlevo-nahore' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints, hintAnchor };
