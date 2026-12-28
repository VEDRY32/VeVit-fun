/**
 * Ovčák — pes běží za prstem / kurzorem (drž), nebo šipkami. Mezerník
 * (nebo dvojité ťuknutí) = štěk: ovce v okolí se na chvíli rozprchnou.
 *
 * Pohyb stáda i psa počítají pravidla v `@vevit-games/rules/ovcak`.
 */

import {
  between, createMotion, createParticles, drawHeader, ease, formatTime, mountCanvasGame, starsFor,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { createOvcak, H, inPen, LEVELS, TOP, W, type Ovcak } from '@vevit-games/rules/ovcak';
import { manifest } from './manifest.js';
import { drawCount, drawDog, drawGround, drawStock, type Pose } from './render.js';

export { manifest };

export const keymap: Partial<Keymap> = { a: ['Space'] };
export const controlHints = [
  { action: 'pointer', label: 'Pes běží za prstem', keys: 'drž / táhni' },
  { action: 'left', label: 'Pes', keys: 'šipky' },
  { action: 'a', label: 'Štěknout', keys: 'mezerník / dvojklik' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'a', label: 'Štěknout', icon: '🐾', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'drž a táhni', label: 'pes běží za prstem' },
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

interface Last { sheep: { x: number; y: number }[]; dog: { x: number; y: number } }
const remember = (g: Ovcak): Last => ({ sheep: g.state.sheep.map((s) => ({ x: s.x, y: s.y })), dog: { x: g.state.dog.x, y: g.state.dog.y } });

/** Celá louka i s dorovnáním pohybu mezi dvěma kroky simulace. */
function scene(c: CanvasRenderingContext2D, g: Ovcak, last: Last, alpha: number, walk: number[], run: number, t: number): void {
  const { state, level } = g;
  const flock: Pose[] = state.sheep.map((s, i) => ({ id: s.id, x: between(last.sheep[i]!.x, s.x, alpha), y: between(last.sheep[i]!.y, s.y, alpha), a: s.a, stress: s.stress, panic: s.panic, speed: Math.hypot(s.vx, s.vy), walk: walk[i] ?? 0 }));
  const dog = { x: between(last.dog.x, state.dog.x, alpha), y: between(last.dog.y, state.dog.y, alpha), a: state.dog.a };
  drawGround(c, level, state.level, t, flock);
  drawCount(c, level, state.inside, state.sheep.length);
  drawStock(c, level, flock, () => drawDog(c, dog, run, Math.hypot(state.dog.vx, state.dog.vy), state.bark, t), dog.y, t);
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    const fx = createParticles(ctx.rng.fork('fx'), 260);
    const motion = createMotion(ctx.theme.reducedMotion);
    let game = createOvcak(Math.min(LEVELS.length - 1, ctx.startLevel ?? 0), ctx.rng);
    let last = remember(game);
    let walk: number[] = [];
    let run = 0;
    let target: { x: number; y: number } | null = null;
    let lastTap = -100;
    let done = 0;
    let total = 0;
    let note = '';

    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        const { state, level } = game;
        if (done > 0) {
          if (--done === 0) {
            if (state.level + 1 >= LEVELS.length) { api.finish({ win: true, score: total, stats: { urovne: LEVELS.length }, leaderboard: !ctx.startLevel }); return; }
            game = createOvcak(state.level + 1, ctx.rng);
            last = remember(game);
            walk = [];
            target = null;
            ctx.audio.play('levelUp');
          }
          return;
        }
        const input = ctx.input, p = input.pointer;
        let bark = input.pressed('a');
        if (p.pressed) {
          if (api.ticks() - lastTap < 18) bark = true;
          lastTap = api.ticks();
        }
        if (p.down && p.y > TOP) target = { x: p.x, y: p.y };
        const ax = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0), ay = (input.held('down') ? 1 : 0) - (input.held('up') ? 1 : 0);
        if (ax || ay) target = null;
        last = remember(game);
        const events = game.step({ ax, ay, target, bark });
        const { dog, sheep } = state;
        const speed = Math.hypot(dog.vx, dog.vy);
        run += speed;
        if (speed > 2.6 && api.ticks() % 5 === 0) fx.emit({ x: dog.x - Math.cos(dog.a) * 12, y: dog.y - Math.sin(dog.a) * 12, count: 2, color: api.ticks() % 2 ? '#7FB24A' : '#A98B5A', speed: 0.9, life: 18, size: 3, gravity: 0.05, shape: 'ulomek' });
        sheep.forEach((s, i) => { walk[i] = (walk[i] ?? i * 3) + Math.hypot(s.vx, s.vy); });
        for (const ev of events) {
          if (ev.type === 'stek') { ctx.audio.play('error', 1.6); api.juice.shake(2, 0.12); }
          if (ev.type === 'dovnitr') {
            const s = sheep.find((q) => q.id === ev.id)!;
            ctx.audio.play('pickup', 0.9 + state.inside * 0.05);
            fx.emit({ x: s.x, y: s.y + 6, count: 8, color: '#CDB083', speed: 1.1, life: 26, size: 5, shape: 'kruh' });
          }
          if (ev.type === 'ven') ctx.audio.play('error', 0.8);
          if (ev.type === 'hotovo') {
            const seconds = state.tick / 60;
            total += Math.round(seconds * 1000);
            ctx.emit({ type: 'level', index: state.level, stars: starsFor(seconds, level.par, level.par * 2) });
            ctx.audio.play('clear');
            note = `Čas ${formatTime(seconds * 1000)}, tři hvězdy do ${level.par} s`;
            motion.play('konec', 0.4);
            fx.emit({ x: level.pen.x + level.pen.w / 2, y: level.pen.y + level.pen.h / 2, count: 40, color: '#FFE27A', speed: 4, life: 46, size: 4, shape: 'jiskra', glow: true });
            done = 130;
          }
        }
        api.score(total + (state.done ? 0 : state.tick));
      },
      draw(c, time, { alpha, dt }) {
        motion.tick(dt);
        const { state, level } = game, t = ctx.theme.reducedMotion ? 0 : time;
        // Kam pes běží.
        scene(c, game, last, done > 0 ? 1 : alpha, walk, run, t);
        if (target && Math.hypot(target.x - state.dog.x, target.y - state.dog.y) > 18) {
          c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 2; c.setLineDash([5, 5]); c.lineDashOffset = -t * 20;
          c.beginPath(); c.arc(target.x, target.y, 11, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
        }
        fx.render(c);
        drawHeader(c, W, `${state.level + 1}. ${level.name} · v ohradě ${state.inside}/${state.sheep.length}`, formatTime((state.tick * 1000) / 60), ctx.theme);
        // Jak dlouho pes ještě nemůže štěkat.
        const ready = 1 - state.cooldown / 90;
        c.fillStyle = 'rgba(255,255,255,0.18)';
        c.beginPath(); c.roundRect(W / 2 - 30, 17, 90, 8, 4); c.fill();
        c.fillStyle = ready >= 1 ? '#8FF0B4' : '#F2B35A';
        c.beginPath(); c.roundRect(W / 2 - 30, 17, Math.max(8, 90 * ready), 8, 4); c.fill();
        c.fillStyle = '#DCE5EF'; c.font = '600 12px Inter, system-ui, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle';
        c.fillText('štěk', W / 2 - 36, 21);
        if (state.level === 0 && state.tick < 300) {
          c.fillStyle = 'rgba(12,24,10,0.75)';
          c.beginPath(); c.roundRect(W / 2 - 230, TOP + 10, 460, 34, 12); c.fill();
          c.fillStyle = '#F8FAFC'; c.font = '600 14px Inter, system-ui, sans-serif'; c.textAlign = 'center';
          c.fillText('Drž prst nebo myš, pes běží za ním. Ovce utíkají od psa.', W / 2, TOP + 28);
        }
        if (done > 0) banner(c, `${level.name}: hotovo!`, note, H / 2, ease.back(motion.t('konec')), '#FFE27A');
      },
    };
  });
}

let attract: { g: Ovcak; walk: number[]; run: number } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.g.state.done || attract.g.state.tick > 3600) attract = { g: createOvcak(6, createRng('ovcak')), walk: [], run: 0 };
  const { g } = attract, { state, level } = g, { pen } = level, goal = { x: pen.x + (pen.gate === 'w' ? -20 : pen.w / 2), y: pen.y + pen.h / 2 };
  // Pes se drží za nejvzdálenější ovcí a tlačí ji k bráně.
  const out = state.sheep.filter((s) => !inPen(pen, s)), far = [...out].sort((a, b) => Math.hypot(b.x - goal.x, b.y - goal.y) - Math.hypot(a.x - goal.x, a.y - goal.y))[0];
  if (far) { const d = Math.hypot(far.x - goal.x, far.y - goal.y) || 1; g.step({ ax: 0, ay: 0, bark: false, target: { x: far.x + ((far.x - goal.x) / d) * 60, y: far.y + ((far.y - goal.y) / d) * 60 } }); }
  state.sheep.forEach((s, i) => { attract!.walk[i] = (attract!.walk[i] ?? i * 3) + Math.hypot(s.vx, s.vy); });
  attract.run += Math.hypot(state.dog.vx, state.dog.vy);
  const k = Math.max(canvas.width / W, canvas.height / (H - TOP));
  c.save();
  c.translate((canvas.width - W * k) / 2, -TOP * k);
  c.scale(k, k);
  scene(c, g, remember(g), 1, attract.walk, attract.run, t);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
