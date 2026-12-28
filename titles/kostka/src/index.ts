/** Kostka — převalující se kvádr nad dlaždicovým ostrovem. */

import {
  createSwipe, herniPaleta, createLoop, createStage, createSurface, starsFor, createReplayRecorder, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createKostka, LEVELS, FALL_TICKS,
  type Block, type KostkaGame, type Dir,
} from '@vevit-games/rules/kostka';
import { BIT } from '@vevit-games/rules';
import { manifest } from './manifest.js';
import { drawAbyss, drawBoard, fitView, point, smooth, type Pose } from './render.js';

const VIEW_W = 640;
const VIEW_H = 520;
const HEADER = 56;
/** Délka převalení v sekundách. */
const ROLL = 0.15;
const COLOR = '#2EC4D6';

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  b: ['KeyR'],
  x: ['KeyZ', 'Backspace'],
};

export const controlHints = [
  { action: 'left', label: 'Převalit kostku', keys: '← ↑ → ↓' },
  { action: 'x', label: 'Krok zpět', keys: 'Z' },
  { action: 'b', label: 'Úroveň znovu', keys: 'R' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'] },
  right: [
    { action: 'x', label: 'Zpět', icon: '↶', primary: true },
    { action: 'b', label: 'Znovu', icon: '⟲' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'švihni', label: 'převalit kostku' },
];

let sample: KostkaGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  sample ??= createKostka('ukazka', 4);
  const game = sample;
  drawAbyss(c, width, height, t);
  // Kvádr se po začátku úrovně převaluje tam a zase zpět.
  const legal: Dir | undefined = (['right', 'down', 'left', 'up'] as const).find((d) => { const ok = game.move(d) && !game.state.lost; game.undo(); return ok; });
  const there = Math.floor(t * 1.3) % 2 === 0, k = smooth(Math.min(1, ((t * 1.3) % 1) * 2.2));
  const v = fitView(game.state.width, game.state.height, width, height, 0);
  drawBoard(c, v, game, { from: game.state.block, dir: legal ?? null, roll: there ? k : 1 - k, fall: 0, sink: false }, COLOR, t, { bridge: () => 1, lift: () => 0, broken: () => 0 });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;
  const stage = createStage(ctx, VIEW_W, VIEW_H);

  const game: KostkaGame = createKostka(ctx.seed, ctx.startLevel ?? 0);
  let movesAtLevelStart = 0;
  const emitLevel = (index: number): void => {
    const used = game.state.totalMoves - movesAtLevelStart;
    const par = LEVELS[index]?.par ?? used;
    ctx.emit({ type: 'level', index, stars: starsFor(used, par, Math.ceil(par * 1.5)) });
    movesAtLevelStart = game.state.totalMoves;
  };
  let recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastLevel = game.state.level;
  let wonEmitted = false;
  let lastMoves = 0;

  /** Poslední převalení na obraze. */
  let from: Block = { ...game.state.block };
  let rollDir: Dir | null = null;
  let rolledAt = -9;
  let loadedAt = 0;
  let droppedAt = 0.2;
  let landed = true;
  /** Tahy z prstu a myši; projdou stejnou maskou jako klávesy, aby se dostaly i do záznamu. */
  const pending: Dir[] = [];
  const best = ctx.storage.get<Record<string, number>>('nejlepsi', {});

  const view = (): ReturnType<typeof fitView> => fitView(game.state.width, game.state.height, VIEW_W, VIEW_H, HEADER);

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('win');
    stage.celebrate();
    const durationMs = game.state.tick * (1000 / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.totalMoves, durationMs,
      replay: recorder.finish(),
      stats: { urovne: LEVELS.length },
      leaderboard: !ctx.startLevel,
    });
    ctx.emit({
      type: 'win', score: game.state.totalMoves, durationMs,
      stats: { tahy: game.state.totalMoves },
    });
  };

  const draw = (c: CanvasRenderingContext2D): void => {
    const s = game.state, time = stage.time, spec = LEVELS[s.level], calm = ctx.theme.reducedMotion;
    drawAbyss(c, VIEW_W, VIEW_H, calm ? 0 : time);
    c.font = '600 15px Inter, system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#F1F5F9';
    c.fillText(`Úroveň ${s.level + 1}/${LEVELS.length} · ${spec?.name ?? ''}`, 18, HEADER / 2);
    c.textAlign = 'right';
    c.fillStyle = s.moves > (spec?.par ?? 0) ? '#C4CEDD' : '#7CFFB2';
    const record = best[s.level];
    c.fillText(`Tahy ${s.moves} / ${spec?.par ?? 0}${record ? ` · nejlíp ${record}` : ''}`, VIEW_W - 18, HEADER / 2);

    const roll = rollDir && !calm ? smooth(Math.min(1, (time - rolledAt) / ROLL)) : 1;
    // Pád začne, až se kvádr dovalí.
    const fall = s.fallTicks > 0 ? Math.max(0, Math.min(1, (FALL_TICKS - s.fallTicks - (calm ? 0 : 9)) / (FALL_TICKS - (calm ? 1 : 9)))) : 0;
    const pose: Pose = { from, dir: rollDir, roll, fall, sink: s.solved, up: calm ? 0 : 9 * (1 - smooth(Math.min(1, Math.max(0, (time - droppedAt) / 0.35)))) };
    const v = view();
    if (!landed && roll >= 1) {
      landed = true;
      if (s.fallTicks === 0) for (const cell of game.blockCells()) { const [x, y] = point(v, cell.x + 0.5, cell.y + 0.9); stage.particles.emit({ x, y, count: 5, color: '#B9C7DD', speed: 1.1, life: 16, size: 3, gravity: 0.02, shape: 'kruh' }); }
    }
    drawBoard(c, v, game, pose, COLOR, time, {
      bridge: (i) => stage.motion.to(`most${s.level}:${i}`, s.bridgeOn[i] ? 1 : 0, 12),
      lift: (i) => (calm ? 0 : -3 * (1 - Math.min(1, Math.max(0, (time - loadedAt - ((i % s.width) + Math.floor(i / s.width)) * 0.022) / 0.3))) ** 3),
      broken: (i) => (s.broken[i] ? fall : 0),
    });
    stage.particles.render(c);
    if (s.solved && fall > 0) { const cell = game.blockCells()[0]!, [x, y] = point(v, cell.x + 0.5, cell.y + 0.5); c.strokeStyle = withAlpha('#7CFFB2', 1 - fall); c.lineWidth = 4; c.beginPath(); c.ellipse(x, y, v.size * (0.5 + fall * 1.6), v.size * (0.4 + fall * 1.2), 0, 0, Math.PI * 2); c.stroke(); }

    if (s.won) {
      c.fillStyle = 'rgba(8,14,28,0.72)';
      c.fillRect(0, 0, VIEW_W, VIEW_H);
      centerText(c, 'Všechny úrovně hotové', VIEW_W / 2, VIEW_H / 2 - 12, '700 30px Inter, system-ui, sans-serif', herniPaleta.zluta);
      centerText(c, `${s.totalMoves} tahů celkem`, VIEW_W / 2, VIEW_H / 2 + 24, '500 16px Inter, system-ui, sans-serif', '#E2E8F0');
    }
  };

  const swipe = createSwipe(surface.canvas, (dir) => {
    if (!game.state.won && pending.length < 3) pending.push(dir);
  });

  /** Klik nebo tap ve směru od kostky = tah tím směrem. */
  const onPointerUp = (e: PointerEvent): void => {
    if (game.state.won || swipe.swiped()) return;
    const local = surface.toLogical(e.clientX, e.clientY);
    const v = view();
    const cells = game.blockCells();
    const [cx, cy] = point(v, cells.reduce((s, c) => s + c.x, 0) / cells.length + 0.5, cells.reduce((s, c) => s + c.y, 0) / cells.length + 0.5, 0.5);
    const dx = local.x - cx;
    const dy = local.y - cy;
    if (Math.hypot(dx, dy) < v.size * 0.5) return;
    const dir: Dir = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up');
    if (pending.length < 3) pending.push(dir);
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        let mask = input.snapshot();
        // Tah z prstu potřebuje hranu stisku, proto počká na krok, kdy bit nesvítí.
        if (pending.length > 0 && game.state.fallTicks === 0 && (game.state.previousMask & BIT[pending[0]!]) === 0) mask |= BIT[pending.shift()!];
        recorder.record(mask);

        const levelBefore = game.state.level;
        const movesBefore = game.state.totalMoves;
        const depth = game.state.history.length;
        const blockBefore = { ...game.state.block };
        const bridges = game.state.bridgeOn.join();
        const solvedBefore = game.state.solved;
        const lostBefore = game.state.lost;

        game.step(mask);

        const s = game.state;
        if (s.totalMoves > movesBefore) {
          const { x, y } = s.block;
          from = blockBefore;
          rollDir = x > blockBefore.x ? 'right' : x < blockBefore.x ? 'left' : y > blockBefore.y ? 'down' : 'up';
          rolledAt = stage.time;
          landed = false;
          ctx.audio.play('place', s.block.orientation === 'stojici' ? 0.8 : 1);
          if (s.bridgeOn.join() !== bridges) ctx.audio.play('slide');
        } else if (s.level !== levelBefore || s.history.length < depth || (lostBefore && !s.lost)) {
          from = { ...s.block };
          rollDir = null;
          pending.length = 0;
          if (s.level !== levelBefore) loadedAt = stage.time;
          if (s.history.length === 0) droppedAt = stage.time + (s.level === levelBefore ? 0 : 0.25);
          else ctx.audio.play('whoosh', 1.4);
        }
        if (s.solved && !solvedBefore) {
          ctx.audio.play('levelUp');
          if (!best[s.level] || s.moves < best[s.level]!) { best[s.level] = s.moves; ctx.storage.set('nejlepsi', best); }
        }
        if (s.lost && !lostBefore) ctx.audio.play('lose');
        if (game.state.level !== lastLevel) {
          emitLevel(lastLevel);
          lastLevel = game.state.level;
          ctx.audio.play('clear');
        }
        if (game.state.won && !wonEmitted) {
          wonEmitted = true;
          emitLevel(game.state.level);
        }
        if (game.state.totalMoves !== lastMoves) {
          lastMoves = game.state.totalMoves;
          ctx.emit({ type: 'score', value: lastMoves });
        }
        if (game.state.won) finish();
      },
      frozen: stage.juice.frozen,
      render(_alpha, dt) { stage.frame(surface, dt, draw); },
    },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );

  loop.start();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
    destroy() {
      loop.stop();
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      swipe.destroy();
      surface.destroy();
    },
  };
}

export const module_: GameModule = {
  manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints,
};
