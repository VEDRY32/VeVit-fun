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
import { RADII, TONES, drawRock, drawSaucer, drawShield, drawShip, drawShock, drawShot, drawSpace, type Rock, type Saucer, type Shot } from './render.js';

export { manifest };

const VW = 720;
const VH = 540;
const TOP = 44;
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

const wrap = (v: number, lo: number, hi: number): number => (v < lo ? v + (hi - lo) : v >= hi ? v - (hi - lo) : v);
/** Hmotnost kamene roste s plochou. */
const mass = (r: Rock): number => RADII[r.size]! ** 2;

function makeRock(rng: Rng, x: number, y: number, size: number, speed: number): Rock {
  const a = rng.range(0, Math.PI * 2);
  const v = rng.range(0.6, 1.2) * speed * (4 - size) * 0.55;
  return {
    x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, size, spin: rng.range(-0.03, 0.03), angle: 0, tone: rng.int(0, 3),
    shape: Array.from({ length: 13 }, () => rng.range(0.78, 1.06)),
    craters: Array.from({ length: 4 }, () => [rng.range(-0.55, 0.55), rng.range(-0.55, 0.55), rng.range(0.1, 0.24)] as [number, number, number]),
  };
}

/** Pružná srážka dvou kamenů; hybnost zůstává zachovaná. */
export function bounceRocks(a: Rock, b: Rock): boolean {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  const min = (RADII[a.size]! + RADII[b.size]!) * 0.92;
  if (d >= min) return false;
  const nx = dx / d, ny = dy / d;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return false;
  const ma = mass(a), mb = mass(b);
  const j = (2 * closing) / (ma + mb);
  a.vx -= j * mb * nx; a.vy -= j * mb * ny;
  b.vx += j * ma * nx; b.vy += j * ma * ny;
  const spin = a.spin; a.spin = b.spin; b.spin = spin;
  return true;
}

/** Rozpad: úlomky převezmou rychlost kamene, část rázu střely a rozletí se proti sobě. */
export function splitRock(rng: Rng, r: Rock, shot: { vx: number; vy: number }, speed: number): Rock[] {
  if (r.size <= 1) return [];
  const a = Math.atan2(shot.vy, shot.vx) + Math.PI / 2 + rng.range(-0.4, 0.4);
  const v = rng.range(0.75, 1.25) * speed * (5 - r.size) * 0.5;
  return [1, -1].map((side) => {
    const piece = makeRock(rng, r.x + Math.cos(a) * side * RADII[r.size - 1]! * 0.7, r.y + Math.sin(a) * side * RADII[r.size - 1]! * 0.7, r.size - 1, speed);
    piece.vx = r.vx + shot.vx * 0.06 + Math.cos(a) * side * v;
    piece.vy = r.vy + shot.vy * 0.06 + Math.sin(a) * side * v;
    piece.tone = r.tone;
    return piece;
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const rng = ctx.rng;
    const fx = createParticles(rng.fork('fx'), ctx.theme.lowQuality ? 90 : 500);
    const ship = { x: VW / 2, y: (VH + TOP) / 2, vx: 0, vy: 0, a: -Math.PI / 2, safe: 120, thrust: false };
    let rocks: Rock[] = [];
    let shots: Shot[] = [];
    let saucer: Saucer | null = null;
    let saucerTimer = 60 * 14;
    let waves: { x: number; y: number; age: number; size: number; color: string }[] = [];
    let lives = 3;
    let score = 0;
    let wave = 0;
    let cooldown = 0;
    let respawn = 0;
    /** Kroky, po které se čeká na volný střed. */
    let waited = 0;
    let nextLife = 10000;
    let flame = 0;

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

    const explode = (x: number, y: number, color: string, n: number, size = 30): void => {
      fx.emit({ x, y, count: n, color, speed: 2.4, speedVariance: 1.6, life: 38, size: 7, gravity: 0, drag: 0.96, shape: 'ulomek' });
      fx.emit({ x, y, count: Math.ceil(n / 2), color: herniPaleta.oranzova, speed: 3.4, life: 22, size: 4, gravity: 0, drag: 0.94, shape: 'jiskra', glow: true });
      waves.push({ x, y, age: 0, size, color });
    };
    /** Loď se vrátí, až kolem středu nic neletí. */
    const clear = (): boolean => rocks.every((r) => {
      for (let t = 0; t <= 45; t += 15) if (Math.hypot(r.x + r.vx * t - VW / 2, r.y + r.vy * t - (VH + TOP) / 2) < RADII[r.size]! + 46) return false;
      return true;
    });
    const loseShip = (): void => {
      explode(ship.x, ship.y, ctx.theme.accent, 40, 90);
      api.juice.shake(10, 0.45);
      api.juice.freeze(0.08);
      api.juice.flash('#FCA5A5', 0.2);
      ctx.audio.play('explode');
      lives--;
      if (lives <= 0) { api.finish({ win: false, score, stats: { vlna: wave } }); return; }
      respawn = 90;
    };

    return {
      update() {
        fx.update();
        for (const w of waves) w.age++;
        waves = waves.filter((w) => w.age < 30);
        for (const r of rocks) { r.x = wrap(r.x + r.vx, 0, VW); r.y = wrap(r.y + r.vy, TOP, VH); r.angle += r.spin; }
        if (api.isFinished()) return;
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
            fx.emit({ x: ship.x - Math.cos(ship.a) * 13, y: ship.y - Math.sin(ship.a) * 13, count: 1, color: api.ticks() % 2 ? herniPaleta.oranzova : herniPaleta.zluta, speed: 2, life: 18, size: 5, gravity: 0, angle: ship.a + Math.PI, spread: 0.5, shape: 'kruh', glow: true });
          }
          flame += ((ship.thrust ? 1 : 0) - flame) * 0.25;
          ship.vx *= 0.992;
          ship.vy *= 0.992;
          const sp = Math.hypot(ship.vx, ship.vy);
          if (sp > 6) { ship.vx *= 6 / sp; ship.vy *= 6 / sp; }
          ship.x = wrap(ship.x + ship.vx, 0, VW);
          ship.y = wrap(ship.y + ship.vy, TOP, VH);
          if (cooldown > 0) cooldown--;
          if (fire && cooldown === 0 && shots.filter((s) => !s.enemy).length < 6) {
            shots.push({ x: ship.x + Math.cos(ship.a) * 18, y: ship.y + Math.sin(ship.a) * 18, vx: ship.vx + Math.cos(ship.a) * 8, vy: ship.vy + Math.sin(ship.a) * 8, life: 55, enemy: false });
            // Zpětný ráz je jemný, ale na volnoběh znát.
            ship.vx -= Math.cos(ship.a) * 0.05;
            ship.vy -= Math.sin(ship.a) * 0.05;
            cooldown = 10;
            ctx.audio.play('shoot', 0.95 + rng.next() * 0.1);
          }
          if (ship.safe > 0) ship.safe--;
        } else if (--respawn <= 0) {
          if (clear() || ++waited > 240) {
            ship.x = VW / 2; ship.y = (VH + TOP) / 2; ship.vx = ship.vy = 0; ship.a = -Math.PI / 2; ship.safe = 150;
            respawn = 0; waited = 0;
            ctx.audio.play('whoosh');
          } else respawn = 1;
        }
        for (const s of shots) { s.x = wrap(s.x + s.vx, 0, VW); s.y = wrap(s.y + s.vy, TOP, VH); s.life--; }
        for (let i = 0; i < rocks.length; i++) for (let k = i + 1; k < rocks.length; k++) {
          const a = rocks[i]!, b = rocks[k]!;
          if (bounceRocks(a, b)) fx.emit({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, count: 4, color: '#A8A29E', speed: 1.2, life: 20, size: 4, gravity: 0, shape: 'ulomek' });
        }
        // Talíř přilétá od druhé vlny a míří čím dál lépe.
        if (!saucer && wave >= 2 && --saucerTimer <= 0) {
          const dir = rng.chance(0.5) ? 1 : -1;
          saucer = { x: dir > 0 ? -30 : VW + 30, y: rng.range(TOP + 60, VH - 60), dir, time: 0 };
          ctx.audio.play('whoosh');
        }
        if (saucer) {
          saucer.time++;
          saucer.x += saucer.dir * 1.7;
          saucer.y += Math.sin(saucer.time * 0.045) * 1.5;
          if (saucer.time % 75 === 40 && alive) {
            const a = Math.atan2(ship.y - saucer.y, ship.x - saucer.x) + rng.range(-1, 1) * Math.max(0.08, 0.5 - wave * 0.05);
            shots.push({ x: saucer.x, y: saucer.y, vx: Math.cos(a) * 4.4, vy: Math.sin(a) * 4.4, life: 90, enemy: true });
            ctx.audio.play('tick');
          }
          const hit = shots.find((s) => !s.enemy && s.life > 0 && Math.hypot(s.x - saucer!.x, (s.y - saucer!.y) * 1.5) < 24);
          if (hit) {
            hit.life = 0;
            score += 500;
            api.juice.float(saucer.x, saucer.y, '+500', herniPaleta.zelena, 22);
            explode(saucer.x, saucer.y, herniPaleta.zelena, 26, 60);
            ctx.audio.play('explode');
            saucer = null; saucerTimer = rng.int(60 * 14, 60 * 26);
          } else if (saucer.x < -40 || saucer.x > VW + 40) { saucer = null; saucerTimer = rng.int(60 * 12, 60 * 24); }
        }
        // Zásahy.
        const born: Rock[] = [];
        for (const r of rocks) {
          const R = RADII[r.size]!;
          const hit = shots.find((s) => s.life > 0 && Math.hypot(s.x - r.x, s.y - r.y) < R + 2);
          if (!hit) continue;
          hit.life = 0;
          const size = r.size;
          if (!hit.enemy) { score += POINTS[size]!; api.juice.float(r.x, r.y, `+${POINTS[size]}`, '#FDE68A', 14); }
          explode(r.x, r.y, TONES[r.tone]!, 6 + size * 4, R * 1.7);
          ctx.audio.play(size === 3 ? 'explode' : 'hit', 1.5 - size * 0.18);
          if (size === 3) api.juice.shake(3);
          born.push(...splitRock(rng, r, hit, 1 + wave * 0.12));
          r.size = 0;
        }
        rocks = rocks.filter((r) => r.size > 0).concat(born);
        shots = shots.filter((s) => s.life > 0);
        if (score >= nextLife) { lives++; nextLife += 10000; ctx.audio.play('levelUp'); api.juice.float(ship.x, ship.y - 20, '+1 loď', herniPaleta.zelena, 18); }
        api.score(score);
        // Srážka s lodí.
        if (alive && ship.safe === 0) {
          const struck = rocks.some((r) => Math.hypot(r.x - ship.x, r.y - ship.y) < RADII[r.size]! + 8)
            || shots.some((s) => s.enemy && Math.hypot(s.x - ship.x, s.y - ship.y) < 11)
            || (saucer != null && Math.hypot(saucer.x - ship.x, saucer.y - ship.y) < 28);
          if (struck) { loseShip(); if (lives <= 0) return; }
        }
        if (rocks.length === 0) { ctx.audio.play('levelUp'); startWave(); }
      },
      draw(c, time, { alpha }) {
        const k = alpha - 1;
        const calm = ctx.theme.reducedMotion;
        drawSpace(c, VW, VH, calm ? 0 : ship.x * 0.08 + time * 2, calm ? 0 : ship.y * 0.08, time);
        for (const r of rocks) wrapped(r.x + r.vx * k, r.y + r.vy * k, RADII[r.size]! * 1.2, (x, y) => drawRock(c, r, x, y, r.angle + r.spin * k));
        for (const w of waves) drawShock(c, w.x, w.y, w.age / 30, w.size, w.color);
        for (const s of shots) drawShot(c, s.x + s.vx * k, s.y + s.vy * k, s.vx, s.vy, s.enemy);
        if (saucer) drawSaucer(c, saucer.x + saucer.dir * 1.7 * k, saucer.y, time);
        fx.render(c, alpha);
        if (respawn === 0 && !api.isFinished()) {
          wrapped(ship.x + ship.vx * k, ship.y + ship.vy * k, 20, (x, y) => drawShip(c, x, y, ship.a, flame, ctx.theme.accent, time));
          if (ship.safe > 0) drawShield(c, ship.x + ship.vx * k, ship.y + ship.vy * k, Math.min(1, ship.safe / 40), time);
        }
        drawHeader(c, VW, `Skóre ${score}`, `Vlna ${wave}`, ctx.theme);
        for (let i = 0; i < lives; i++) drawShip(c, VW / 2 - (lives - 1) * 11 + i * 22, 24, -Math.PI / 2, 0, ctx.theme.accent, 0, 0.55);
      },
    };
  });
}

/** Předmět na okraji se kreslí i na protější straně, takže přes hranu přejede plynule. */
function wrapped(x: number, y: number, r: number, draw: (x: number, y: number) => void): void {
  const xs = x < r ? [x, x + VW] : x > VW - r ? [x, x - VW] : [x];
  const ys = y < TOP + r ? [y, y + VH - TOP] : y > VH - r ? [y, y - VH + TOP] : [y];
  for (const px of xs) for (const py of ys) draw(px, py);
}

let attract: { rocks: Rock[] } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract) { const r = createRng('planetky-ukazka'); attract = { rocks: Array.from({ length: 7 }, (_, i) => makeRock(r, r.range(0, VW), r.range(TOP, VH), 1 + (i % 3), 1.4)) }; }
  c.save();
  c.scale(canvas.width / VW, canvas.height / VH);
  drawSpace(c, VW, VH, t * 14, 0, t);
  for (const r of attract.rocks) {
    const at = (v: number, lo: number, hi: number): number => ((((v - lo) % (hi - lo)) + hi - lo) % (hi - lo)) + lo;
    wrapped(at(r.x + r.vx * t * 45, 0, VW), at(r.y + r.vy * t * 45, TOP, VH), RADII[r.size]! * 1.2, (x, y) => drawRock(c, r, x, y, r.spin * t * 45));
  }
  const a = t * 0.8;
  for (let i = 0; i < 3; i++) { const d = 30 + ((t * 420 + i * 110) % 330); drawShot(c, VW / 2 + Math.cos(a) * d, VH / 2 + 20 + Math.sin(a) * d, Math.cos(a) * 8, Math.sin(a) * 8, false); }
  drawShip(c, VW / 2, VH / 2 + 20, a, 1, '#818CF8', t, 1.5);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
