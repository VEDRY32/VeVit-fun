/**
 * Planetky — šipky točí a přidávají tah, mezerník střílí.
 * Dotykem: drž prst, loď se natočí k němu, letí a sama střílí.
 */

import {
  mountCanvasGame, drawHeader, createParticles, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createRng, type Rng } from '@vevit-games/engine/core';
import { manifest } from './manifest.js';

export { manifest };

const VW = 720;
const VH = 540;
const TOP = 44;
const RADII = [0, 12, 22, 38];
const POINTS = [0, 100, 50, 20];

export const keymap: Partial<Keymap> = { a: ['Space', 'KeyK'], up: ['ArrowUp', 'KeyW'] };
export const controlHints = [
  { action: 'left', label: 'Otáčení', keys: '← →' },
  { action: 'up', label: 'Tah motoru', keys: '↑' },
  { action: 'a', label: 'Střelba', keys: 'mezerník' },
  { action: 'pointer', label: 'Drž prst: natočit, letět, střílet', keys: 'dotyk' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right'] },
  right: [
    { action: 'up', label: 'Tah', icon: '▲' },
    { action: 'a', label: 'Střelba', icon: '●', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'nebo drž prst ve hře', label: 'loď tam letí a střílí sama' },
];

interface Rock { x: number; y: number; vx: number; vy: number; size: number; spin: number; angle: number; shape: number[] }
interface Shot { x: number; y: number; vx: number; vy: number; life: number }

const wrap = (v: number, lo: number, hi: number): number => (v < lo ? v + (hi - lo) : v >= hi ? v - (hi - lo) : v);

function makeRock(rng: Rng, x: number, y: number, size: number, speed: number): Rock {
  const a = rng.range(0, Math.PI * 2);
  const v = rng.range(0.6, 1.2) * speed * (4 - size) * 0.55;
  return { x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size, spin: rng.range(-0.03, 0.03), angle: 0, shape: Array.from({ length: 11 }, () => rng.range(0.72, 1.08)) };
}

function drawRock(c: CanvasRenderingContext2D, r: Rock): void {
  const R = RADII[r.size]!;
  c.save();
  c.translate(r.x, r.y);
  c.rotate(r.angle);
  c.fillStyle = r.size === 3 ? '#57534E' : r.size === 2 ? '#78716C' : '#A8A29E';
  c.strokeStyle = '#D6D3D1';
  c.lineWidth = 2;
  c.beginPath();
  r.shape.forEach((k, i) => {
    const a = (i / r.shape.length) * Math.PI * 2;
    if (i === 0) c.moveTo(Math.cos(a) * R * k, Math.sin(a) * R * k); else c.lineTo(Math.cos(a) * R * k, Math.sin(a) * R * k);
  });
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath(); c.arc(R * 0.25, -R * 0.2, R * 0.22, 0, Math.PI * 2); c.fill();
  c.restore();
}

function drawShip(c: CanvasRenderingContext2D, x: number, y: number, a: number, thrust: boolean, color: string): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  if (thrust) {
    c.fillStyle = herniPaleta.oranzova;
    c.beginPath(); c.moveTo(-10, -5); c.lineTo(-20, 0); c.lineTo(-10, 5); c.fill();
  }
  c.fillStyle = color;
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(16, 0); c.lineTo(-11, -10); c.lineTo(-6, 0); c.lineTo(-11, 10);
  c.closePath();
  c.fill();
  c.stroke();
  c.restore();
}

function drawStars(c: CanvasRenderingContext2D): void {
  c.fillStyle = '#05070D';
  c.fillRect(0, 0, VW, VH);
  c.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 70; i++) c.fillRect((i * 97) % VW, TOP + ((i * 61) % (VH - TOP)), 1.5, 1.5);
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const rng = ctx.rng;
    const fx = createParticles(rng.fork('fx'), 500);
    const ship = { x: VW / 2, y: (VH + TOP) / 2, vx: 0, vy: 0, a: -Math.PI / 2, safe: 120, thrust: false };
    let rocks: Rock[] = [];
    let shots: Shot[] = [];
    let lives = 3;
    let score = 0;
    let wave = 0;
    let cooldown = 0;
    let respawn = 0;
    let nextLife = 10000;

    const startWave = (): void => {
      wave++;
      const n = 3 + wave;
      for (let i = 0; i < n; i++) {
        let x = 0, y = 0;
        do { x = rng.range(0, VW); y = rng.range(TOP, VH); } while (Math.hypot(x - ship.x, y - ship.y) < 160);
        rocks.push(makeRock(rng, x, y, 3, 1 + wave * 0.12));
      }
      api.juice.float(VW / 2, VH / 2, `Vlna ${wave}`, ctx.theme.accent, 30);
    };
    startWave();

    const explode = (x: number, y: number, color: string, n: number): void => fx.emit({ x, y, count: n, color, speed: 2.4, life: 34, size: 3, gravity: 0, drag: 0.96 });

    return {
      update() {
        if (api.isFinished()) { fx.update(); return; }
        if (api.juice.frozen()) return;
        const input = ctx.input;
        const p = input.pointer;
        const alive = respawn <= 0;
        ship.thrust = false;
        if (alive) {
          let fire = input.held('a');
          if (input.held('left')) ship.a -= 0.075;
          if (input.held('right')) ship.a += 0.075;
          ship.thrust = input.held('up');
          if (p.down && p.y > TOP) {
            const target = Math.atan2(p.y - ship.y, p.x - ship.x);
            let d = target - ship.a;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            ship.a += Math.max(-0.09, Math.min(0.09, d));
            if (Math.abs(d) < 0.5 && Math.hypot(p.x - ship.x, p.y - ship.y) > 70) ship.thrust = true;
            fire = Math.abs(d) < 0.3;
          }
          if (ship.thrust) {
            ship.vx += Math.cos(ship.a) * 0.13;
            ship.vy += Math.sin(ship.a) * 0.13;
            if (api.ticks() % 3 === 0) fx.emit({ x: ship.x - Math.cos(ship.a) * 12, y: ship.y - Math.sin(ship.a) * 12, count: 1, color: herniPaleta.oranzova, speed: 1.5, life: 16, size: 2, gravity: 0, angle: ship.a + Math.PI, spread: 0.6 });
          }
          ship.vx *= 0.992;
          ship.vy *= 0.992;
          const sp = Math.hypot(ship.vx, ship.vy);
          if (sp > 6) { ship.vx *= 6 / sp; ship.vy *= 6 / sp; }
          ship.x = wrap(ship.x + ship.vx, 0, VW);
          ship.y = wrap(ship.y + ship.vy, TOP, VH);
          if (cooldown > 0) cooldown--;
          if (fire && cooldown === 0 && shots.length < 6) {
            shots.push({ x: ship.x + Math.cos(ship.a) * 16, y: ship.y + Math.sin(ship.a) * 16, vx: ship.vx + Math.cos(ship.a) * 8, vy: ship.vy + Math.sin(ship.a) * 8, life: 55 });
            cooldown = 10;
            ctx.audio.play('tick');
          }
          if (ship.safe > 0) ship.safe--;
        } else if (--respawn <= 0) {
          ship.x = VW / 2; ship.y = (VH + TOP) / 2; ship.vx = ship.vy = 0; ship.a = -Math.PI / 2; ship.safe = 150;
        }
        for (const s of shots) { s.x = wrap(s.x + s.vx, 0, VW); s.y = wrap(s.y + s.vy, TOP, VH); s.life--; }
        for (const r of rocks) { r.x = wrap(r.x + r.vx, -40, VW + 40); r.y = wrap(r.y + r.vy, TOP - 40, VH + 40); r.angle += r.spin; }
        // Zásahy.
        const born: Rock[] = [];
        for (const r of rocks) {
          const R = RADII[r.size]!;
          const hit = shots.find((s) => s.life > 0 && Math.hypot(s.x - r.x, s.y - r.y) < R);
          if (!hit) continue;
          hit.life = 0;
          r.size = -r.size;
          score += POINTS[-r.size]!;
          api.juice.float(r.x, r.y, `+${POINTS[-r.size]}`, '#FDE68A', 14);
          explode(r.x, r.y, '#D6D3D1', 6 + -r.size * 4);
          ctx.audio.play(-r.size === 3 ? 'hit' : 'clear');
          if (-r.size === 3) api.juice.shake(3);
          if (-r.size > 1) for (let k = 0; k < 2; k++) born.push(makeRock(rng, r.x, r.y, -r.size - 1, 1 + wave * 0.12));
        }
        rocks = rocks.filter((r) => r.size > 0).concat(born);
        shots = shots.filter((s) => s.life > 0);
        if (score >= nextLife) { lives++; nextLife += 10000; ctx.audio.play('levelUp'); api.juice.float(ship.x, ship.y - 20, '+1 loď', herniPaleta.zelena, 18); }
        api.score(score);
        // Srážka s lodí.
        if (alive && ship.safe === 0 && rocks.some((r) => Math.hypot(r.x - ship.x, r.y - ship.y) < RADII[r.size]! + 9)) {
          explode(ship.x, ship.y, ctx.theme.accent, 40);
          api.juice.shake(8, 0.4);
          api.juice.flash('#FCA5A5', 0.2);
          ctx.audio.play('lose');
          lives--;
          if (lives <= 0) { api.finish({ win: false, score, stats: { vlna: wave } }); return; }
          respawn = 90;
        }
        if (rocks.length === 0) { ctx.audio.play('levelUp'); startWave(); }
        fx.update();
      },
      draw(c) {
        drawStars(c);
        for (const r of rocks) drawRock(c, r);
        c.fillStyle = '#FDE68A';
        for (const s of shots) { c.beginPath(); c.arc(s.x, s.y, 2.5, 0, Math.PI * 2); c.fill(); }
        if (respawn <= 0 && !api.isFinished() && (ship.safe === 0 || Math.floor(ship.safe / 6) % 2 === 0)) drawShip(c, ship.x, ship.y, ship.a, ship.thrust, ctx.theme.accent);
        fx.render(c);
        drawHeader(c, VW, `Skóre ${score}`, `Vlna ${wave} · ${'▲'.repeat(Math.max(0, lives))}`, ctx.theme);
      },
    };
  });
}

let attract: { rocks: Rock[] } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract) { const r = createRng('planetky-ukazka'); attract = { rocks: Array.from({ length: 7 }, (_, i) => makeRock(r, r.range(0, VW), r.range(TOP, VH), 1 + (i % 3), 1.4)) }; }
  for (const r of attract.rocks) { r.x = wrap(r.x + r.vx, -40, VW + 40); r.y = wrap(r.y + r.vy, TOP - 40, VH + 40); r.angle += r.spin; }
  c.save();
  c.scale(canvas.width / VW, canvas.height / VH);
  drawStars(c);
  for (const r of attract.rocks) drawRock(c, r);
  drawShip(c, VW / 2, VH / 2 + 20, t * 0.8, true, '#818CF8');
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
