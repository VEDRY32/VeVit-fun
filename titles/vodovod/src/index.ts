/** Vodovod — otáčení trubek proti času. */

import {
  block, drawHeader, ease, herniPaleta, createMotion, createParticles, createRng, mountCanvasGame, paleta,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createVodovod, generateLevel, levelSpec, type VodovodGame } from '@vevit-games/rules/vodovod';
import { manifest } from './manifest.js';
import { drawBoard, drawRoom, WATER, type Layout } from './render.js';

export { manifest };

const VW = 640;
const VH = 520;
const TOP = 56;

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  a: ['Space', 'Enter'], b: ['KeyF'],
};

export const controlHints = [
  { action: 'pointer', label: 'Otočit trubku', keys: 'klik / tap' },
  { action: 'left', label: 'Kurzor', keys: '← ↑ → ↓' },
  { action: 'a', label: 'Otočit', keys: 'mezerník' },
  { action: 'b', label: 'Pustit vodu hned (bonus)', keys: 'F' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'b', label: 'Pustit vodu', icon: '💧' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na trubku = otočit' },
];

function layout(game: VodovodGame): Layout {
  const s = game.state;
  const cell = Math.floor(Math.min((VW - 130) / s.width, (VH - TOP - 56) / s.height));
  return { cell, ox: Math.floor((VW - cell * s.width) / 2), oy: TOP + Math.floor((VH - TOP - 50 - cell * s.height) / 2) };
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const game = createVodovod(ctx.seed);
    const { input } = ctx;
    let cursor = -1;
    let lastFilled = 0;
    let lastLevel = 0;
    let lastHead = -1;
    const motion = createMotion(ctx.theme.reducedMotion);
    const particles = createParticles(ctx.rng.fork('fx'), 260);
    let quake = 0;
    /** Odkud do dílku přitekla voda. */
    const entered = new Map<number, number>();
    const turn = (index: number): void => {
      const ok = game.rotate(index);
      ctx.audio.play(ok ? 'rotate' : 'error');
      if (ok) motion.play(`otoc${index}`, 0.16);
    };
    const center = (i: number): [number, number] => { const { cell, ox, oy } = layout(game); return [ox + ((i % game.state.width) + 0.5) * cell, oy + (Math.floor(i / game.state.width) + 0.5) * cell]; };
    return {
      update() {
        if (api.isFinished()) return;
        const s = game.state;
        const p = input.pointer;
        const { cell, ox, oy } = layout(game);
        if (p.released) {
          const cx = Math.floor((p.x - ox) / cell), cy = Math.floor((p.y - oy) / cell);
          if (cx >= 0 && cy >= 0 && cx < s.width && cy < s.height) {
            cursor = cy * s.width + cx;
            turn(cursor);
          } else if (p.y > VH - 44 && s.countdown > 0) {
            game.hurry();
            ctx.audio.play('click');
          }
        }
        const move = (dx: number, dy: number): void => {
          if (cursor < 0) { cursor = s.sourceRow * s.width; return; }
          const x = Math.max(0, Math.min(s.width - 1, (cursor % s.width) + dx));
          const y = Math.max(0, Math.min(s.height - 1, Math.floor(cursor / s.width) + dy));
          cursor = y * s.width + x;
          ctx.audio.play('tick', 1.4);
        };
        if (input.repeated('left')) move(-1, 0);
        if (input.repeated('right')) move(1, 0);
        if (input.repeated('up')) move(0, -1);
        if (input.repeated('down')) move(0, 1);
        if (input.pressed('a') && cursor >= 0) turn(cursor);
        if (input.pressed('b') && s.countdown > 0) { game.hurry(); ctx.audio.play('splash'); }

        particles.update();
        game.step();
        if (s.head >= 0 && s.head !== lastHead) { entered.set(s.head, s.headFrom); if (lastHead < 0) ctx.audio.play('splash'); }
        lastHead = s.head;
        if (s.sure && s.head >= 0 && quake++ === 0) { const [x, y] = center(s.head); api.juice.float(x, y - 30, 'Trasa hotová!', herniPaleta.zelena, 22); ctx.audio.play('pickup'); }
        if (s.filled !== lastFilled) {
          lastFilled = s.filled;
          ctx.audio.play('tick', 0.7 + Math.min(1, s.filled / 30));
        }
        if (s.levelDone === 89) { ctx.audio.play('clear'); api.juice.flash(WATER, 0.25); }
        if (s.level !== lastLevel) { entered.clear(); quake = 0; lastHead = -1; lastLevel = s.level; lastFilled = 0; cursor = -1; ctx.audio.play('levelUp'); }
        api.score(s.score);
        if (s.over) {
          api.juice.shake(8);
          ctx.audio.play('splash');
          const [x, y] = center(Math.max(0, s.leak));
          for (const color of [WATER, '#BDEBFF']) particles.emit({ x, y, count: 40, color, speed: 5, life: 60, size: 6, gravity: 0.16, angle: -Math.PI / 2, spread: 2.4, shape: 'kruh' });
          api.finish({ win: false, score: s.score, stats: { uroven: s.level + 1 } });
        }
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        const s = game.state;
        const right = s.countdown > 0 ? `voda za ${Math.ceil(s.countdown / 60)} s` : s.fast ? 'zrychleno ×' : 'teče…';
        drawRoom(c, VW, VH);
        const plan = !api.isFinished() && s.levelDone === 0 ? game.trace() : null;
        // Varovat jen tehdy, když je voda blízko a dál neproteče.
        const danger = plan && !plan.complete && s.countdown < 180 && plan.steps <= 2 ? plan.stop : -1;
        drawBoard(c, game, layout(game), { cursor, time: ctx.theme.reducedMotion ? 0 : time, motion: motion, entered, danger });
        particles.render(c);
        drawHeader(c, VW, `Úroveň ${s.level + 1} · ${s.score}`, right, ctx.theme);
        if (s.countdown > 0 && !api.isFinished()) {
          block(c, VW / 2 - 170, VH - 38, 340, 28, '#2F7FB3', { radius: 9, depth: 3 });
          c.fillStyle = '#FFFFFF';
          c.font = '600 13px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(`Pustit vodu hned (F) · bonus +${Math.floor(s.countdown / 6)}`, VW / 2, VH - 23);
        }
        if (s.levelDone > 0) banner(c, `Úroveň ${s.level + 1} hotová!`, paleta.zelena, ease.back(Math.min(1, (90 - s.levelDone) / 18)));
        if (api.isFinished()) banner(c, 'Vytéká to!', '#FF7A7A', 1);
      },
    };
  });
}

function banner(c: CanvasRenderingContext2D, text: string, color: string, k: number): void {
  c.save();
  c.translate(VW / 2, VH / 2);
  c.scale(k, k);
  c.fillStyle = 'rgba(8,16,26,0.78)';
  c.beginPath(); c.roundRect(-170, -34, 340, 68, 18); c.fill();
  c.fillStyle = color;
  c.font = '800 28px Inter, system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 0, 2);
  c.restore();
}

const still = createMotion(true);
let solved: ReturnType<typeof generateLevel> | null = null;
const from = new Map<number, number>();
let attract: VodovodGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  // Předvádí se vyřešená trasa: špatné dílky se otáčejí těsně před vodou.
  if (!attract || attract.state.over || attract.state.level > 0) { attract = createVodovod('ukazka'); from.clear(); }
  const g = attract;
  solved ??= generateLevel(createRng('vodovod:ukazka'), levelSpec(0));
  const wrong = solved.path.find((i) => g.state.tiles[i] !== solved!.solution[i]);
  if (wrong == null) g.state.countdown = Math.min(g.state.countdown, 20);
  else if (Math.floor(t * 60) % 14 === 0) { g.rotate(wrong); still.play(`otoc${wrong}`, 0.16); }
  if (g.state.head >= 0) from.set(g.state.head, g.state.headFrom);
  g.step();
  drawRoom(c, canvas.width, canvas.height);
  c.save();
  const scale = Math.min(canvas.width / VW, canvas.height / VH) * 1.15;
  c.translate((canvas.width - VW * scale) / 2, (canvas.height - VH * scale) / 2 - TOP * scale * 0.5);
  c.scale(scale, scale);
  drawBoard(c, g, layout(g), { cursor: -1, time: t, motion: still, entered: from, danger: -1 });
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
