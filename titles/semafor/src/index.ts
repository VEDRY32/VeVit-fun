/**
 * Semafor — klik na semafor ho přepne (zelená → žlutá → červená a zpět).
 * Klávesy: mezerník = prohodit směry (i s vyklizením), Z = sever–jih,
 * X = západ–východ. Provoz počítají pravidla v `@vevit-games/rules/semafor`.
 */

import {
  between, createMotion, createParticles, drawHeader, ease, herniPaleta, mountCanvasGame,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { createSemafor, CX, CY, H, HALF, W, type Semafor } from '@vevit-games/rules/semafor';
import { manifest } from './manifest.js';
import { drawCar, drawGround, drawLight, drawSky, drawWalker, LIGHT_POS, skyAt, type Sky } from './render.js';

export { manifest };

export const keymap: Partial<Keymap> = { b: ['KeyZ'], x: ['KeyX'], a: ['Space'] };
export const controlHints = [
  { action: 'pointer', label: 'Přepnout semafor', keys: 'klik na semafor' },
  { action: 'b', label: 'Sever–jih / západ–východ', keys: 'Z / X' },
  { action: 'a', label: 'Bezpečně prohodit směry', keys: 'mezerník' },
];

export const touchControls: TouchControls = {
  left: [
    { action: 'b', label: 'Sever–jih', icon: '↕' },
    { action: 'x', label: 'Západ–východ', icon: '↔' },
  ],
  right: [
    { action: 'a', label: 'Prohodit', icon: '⇄', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na semafor nebo silnici = přepnout' },
];

function banner(c: CanvasRenderingContext2D, text: string, sub: string, y: number, k: number, color: string): void {
  c.save();
  c.translate(W / 2, y);
  c.scale(k, k);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '500 15px Inter, system-ui, sans-serif';
  const small = sub ? c.measureText(sub).width : 0;
  c.font = '800 28px Inter, system-ui, sans-serif';
  const w = Math.max(c.measureText(text).width, small) + 60, h = sub ? 84 : 60;
  c.fillStyle = 'rgba(10,16,26,0.85)';
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 16); c.fill();
  c.strokeStyle = color; c.lineWidth = 2; c.stroke();
  c.fillStyle = color;
  c.fillText(text, 0, sub ? -12 : 1);
  if (sub) { c.fillStyle = '#E4EAF4'; c.font = '500 15px Inter, system-ui, sans-serif'; c.fillText(sub, 0, 19); }
  c.restore();
}

/** Křižovatka i s dorovnáním pohybu mezi dvěma kroky simulace. */
function scene(c: CanvasRenderingContext2D, g: Semafor, last: Map<number, number>, alpha: number, hover: 0 | 1 | -1, sky: Sky): void {
  const s = g.state;
  drawGround(c, sky);
  for (const w of s.walkers) drawWalker(c, w, sky.time);
  for (const car of s.cars) drawCar(c, { ...car, shown: between(last.get(car.id) ?? car.pos, car.pos, alpha) }, sky);
  drawSky(c, sky);
  LIGHT_POS.forEach(([x, y, axis]) => drawLight(c, x, y, s.lights[axis], s.queued === axis, hover === axis, sky.time));
}

/** Který směr leží pod ukazatelem: semafor, nebo jeho silnice. */
function axisAt(x: number, y: number): 0 | 1 | -1 {
  const hit = LIGHT_POS.find(([lx, ly]) => Math.abs(x - lx) < 30 && Math.abs(y - ly) < 44);
  if (hit) return hit[2];
  if (y < 44) return -1;
  if (Math.abs(x - CX) < HALF + 10 && Math.abs(y - CY) > HALF) return 0;
  return Math.abs(y - CY) < HALF + 10 && Math.abs(x - CX) > HALF ? 1 : -1;
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    const fx = createParticles(ctx.rng.fork('fx'), 300);
    const motion = createMotion(ctx.theme.reducedMotion);
    const game = createSemafor(ctx.rng);
    let last = new Map<number, number>();
    let crash = 0;
    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        const s = game.state;
        if (crash > 0) {
          if (s.crash && crash % 5 === 0) fx.emit({ x: s.crash.x, y: s.crash.y, count: 1, color: '#4B4E57', speed: 0.6, life: 70, size: 12, gravity: -0.03, shape: 'kruh' });
          if (--crash === 0) api.finish({ win: false, score: s.passed, stats: { auta: s.passed } });
          return;
        }
        const input = ctx.input, p = input.pointer;
        const flip = (axis: 0 | 1): void => { game.toggle(axis); ctx.audio.play('click'); };
        if (input.pressed('b')) flip(0);
        if (input.pressed('x')) flip(1);
        if (input.pressed('a')) { game.swap(); ctx.audio.play('click', 0.8); }
        if (p.released) { const axis = axisAt(p.x, p.y); if (axis >= 0) flip(axis as 0 | 1); }
        last = new Map(s.cars.map((car) => [car.id, car.pos]));
        for (const ev of game.step()) {
          if (ev.type === 'projel') {
            api.score(s.passed);
            motion.play('auto', 0.25);
            if (s.passed % 25 === 0) { ctx.audio.play('levelUp'); api.juice.float(W / 2, 90, `${s.passed} aut!`, herniPaleta.zluta, 24); }
          }
          if (ev.type === 'zelena') ctx.audio.play('tick', 1.5);
          if (ev.type === 'troubi') ctx.audio.play('error', 1.4);
          if (ev.type === 'bouracka') {
            fx.emit({ x: ev.x, y: ev.y, count: 26, color: '#C8CED8', speed: 4, life: 46, size: 5, drag: 0.94, shape: 'ulomek' });
            fx.emit({ x: ev.x, y: ev.y, count: 24, color: '#FFB347', speed: 4.6, life: 34, size: 4, shape: 'jiskra', glow: true });
            api.juice.shake(12, 0.5);
            api.juice.flash('#FCA5A5', 0.25);
            ctx.audio.play('hit');
          }
          if (ev.type === 'nervy') ctx.audio.play('lose');
        }
        if (s.over) { crash = 110; motion.play('konec', 0.4); }
        if (s.anger > 70 && api.ticks() % 45 === 0) ctx.audio.play('tick', 0.7);
      },
      draw(c, time, { alpha, dt }) {
        motion.tick(dt);
        const s = game.state, p = ctx.input.pointer, calm = ctx.theme.reducedMotion || ctx.theme.lowQuality;
        scene(c, game, last, s.over ? 1 : alpha, s.over ? -1 : axisAt(p.x, p.y), skyAt(s.tick / 60, calm));
        fx.render(c);
        drawHeader(c, W, `Projelo ${s.passed}`, 'Nervozita', ctx.theme);
        const x = W - 250, w = 140, k = Math.min(1, s.anger / 100), hot = s.anger > 70 ? 0.5 + 0.5 * Math.sin(time * 9) : 1;
        c.fillStyle = 'rgba(255,255,255,0.15)';
        c.beginPath(); c.roundRect(x, 14, w, 14, 7); c.fill();
        c.globalAlpha = hot;
        c.fillStyle = s.anger > 70 ? herniPaleta.cervena : s.anger > 40 ? herniPaleta.zluta : herniPaleta.zelena;
        if (k > 0.01) { c.beginPath(); c.roundRect(x, 14, Math.max(14, w * k), 14, 7); c.fill(); }
        c.globalAlpha = 1;
        c.fillStyle = 'rgba(255,255,255,0.35)';
        c.fillRect(x + 6, 16, Math.max(0, w * k - 12), 2);
        if (s.tick < 420) {
          c.fillStyle = `rgba(12,16,28,${0.78 * Math.min(1, (420 - s.tick) / 60)})`;
          c.beginPath(); c.roundRect(W / 2 - 220, 50, 440, 32, 12); c.fill();
          c.fillStyle = `rgba(248,250,252,${Math.min(1, (420 - s.tick) / 60)})`; c.font = '600 14px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText('Mezerník prohodí směry bezpečně, klik na semafor hned.', W / 2, 66);
        }
        if (s.over) banner(c, s.over === 'bouracka' ? 'Bouračka!' : 'Řidičům došla trpělivost', `Projelo ${s.passed} aut`, H / 2 - 110, ease.back(motion.t('konec')), '#FFB08F');
      },
    };
  });
}

let attract: { g: Semafor; at: number } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.g.state.over) { attract = { g: createSemafor(createRng('semafor')), at: 0 }; for (let i = 0; i < 500; i++) attract.g.step(); }
  if (++attract.at % 260 === 0) attract.g.swap();
  attract.g.step();
  const k = Math.max(canvas.width / W, canvas.height / H);
  c.save();
  c.translate((canvas.width - W * k) / 2, (canvas.height - H * k) / 2);
  c.scale(k, k);
  scene(c, attract.g, new Map(), 1, -1, { night: 0, rain: 0, time: t });
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
