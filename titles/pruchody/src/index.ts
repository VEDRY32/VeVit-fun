/** Průchody — hlavolam s hybností a dvojicí průchodů. */

import {
  backdrop, between, createLoop, createStage, createSurface, ease, herniPaleta, isTouchDevice, starsFor, centerText,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createPruchody, TILE, type PruchodyGame,
} from '@vevit-games/rules/pruchody';
import { manifest } from './manifest.js';
import { drawWorld, placeByFinger, PORTAL_COLORS } from './draw.js';
import { mountEditor } from './editor.js';

const HEADER = 48;
const VIEW_W = 640;
const VIEW_H = 288;

export { manifest };

export const keymap: Partial<Keymap> = {
  a: ['Space'],
  b: ['KeyR'],
};

export const controlHints = [
  { action: 'pointer', label: 'Levý klik oranžový, pravý modrý', keys: 'myš' },
  { action: 'a', label: 'Pustit kuličku', keys: 'mezerník' },
];

export const touchControls = (mode: string): TouchControls | undefined => (mode === 'editor' ? undefined : {
  left: [{ action: 'x', label: 'Barva', icon: '◐' }, { action: 'b', label: 'Znovu', icon: '⟲' }],
  right: [{ action: 'a', label: 'Pustit', icon: '▶', primary: true }],
});

export const touchHints = [
  { action: 'pointer', keys: 'ťukni na zeď', label: 'průchod, barvy se střídají samy' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  backdrop(c, width, height, { top: '#33415A', bottom: '#1B2333', light: '#BBD5FF', vignette: 0.3 });

  const game = createPruchody('ukazka');
  game.place(0, TILE * 3 + TILE / 2, (game.state.height - 1) * TILE + 2);
  game.place(1, TILE - 2, TILE * 2 + TILE / 2);
  game.release();
  const trail: { x: number; y: number }[] = [];
  for (let i = 0; i < Math.floor((t * 60) % 240); i++) { game.step(); trail.push({ x: game.state.ball.x, y: game.state.ball.y }); }

  const scale = Math.max(width / (game.state.width * TILE), height / (game.state.height * TILE));
  c.save();
  c.translate(
    (width - game.state.width * TILE * scale) / 2,
    (height - game.state.height * TILE * scale) / 2,
  );
  c.scale(scale, scale);
  drawWorld(c, game, t * 60, herniPaleta.zluta, { trail: trail.slice(-14) });
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  if (ctx.mode === 'editor') return mountEditor(el, ctx);
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;
  const stage = createStage(ctx, VIEW_W, VIEW_H);

  const game: PruchodyGame = createPruchody(ctx.seed, ctx.startLevel ?? 0);
  let levelStartTick = 0;
  let tickCount = 0;
  const emitLevel = (index: number): void => {
    const seconds = (tickCount - levelStartTick) / 60;
    ctx.emit({ type: 'level', index, stars: starsFor(seconds, 30, 90) });
    levelStartTick = tickCount;
  };
  /** Barva, kterou položí další ťuknutí prstem; po položení se prohodí. */
  let nextPortal: 0 | 1 = 0;
  const touch = isTouchDevice();
  let finished = false;
  let lastScore = 0;
  let lastLevel = game.state.level;

  let before = { ...game.state.ball };
  let trail: { x: number; y: number }[] = [];
  let run: { x: number; y: number }[] = [];
  let lastRun: { x: number; y: number }[] = [];
  let preview: { x: number; y: number }[] = [];

  /** Kousek letu za druhým ústím, spočítaný na kopii úrovně. */
  const predict = (): void => {
    preview = [];
    if (!game.state.portals[0] || !game.state.portals[1]) return;
    const probe = createPruchody(ctx.seed, game.state.level, game.levels);
    probe.state.portals = [{ ...game.state.portals[0] }, { ...game.state.portals[1] }];
    probe.release();
    let out = -1;
    for (let i = 0; i < 400 && probe.state.released && !probe.state.levelDone; i++) {
      const { x, y } = probe.state.ball;
      probe.step();
      const b = probe.state.ball;
      if (out < 0 && Math.hypot(b.x - x, b.y - y) > 20) out = i;
      if (out >= 0) preview.push({ x: b.x, y: b.y });
      if (out >= 0 && i - out > 13) break;
    }
    if (out < 0) preview = [];
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('win');
    stage.celebrate();
    const durationMs = game.state.ticks * (1000 / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      stats: { urovne: game.levels.length },
    });
    ctx.emit({
      type: 'win', score: game.state.score, durationMs,
      stats: { urovne: game.levels.length },
    });
  };

  /** Větší úrovně se zmenší, aby se vešly pod hlavičku. */
  const offset = (): { x: number; y: number; k: number } => {
    const w = game.state.width * TILE, h = game.state.height * TILE;
    const k = Math.min(1, (VIEW_W - 8) / w, (VIEW_H - HEADER - 4) / h);
    return { x: (VIEW_W - w * k) / 2, y: HEADER + (VIEW_H - HEADER - h * k) / 2, k };
  };

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    const level = game.levels[s.level]!;
    backdrop(c, VIEW_W, VIEW_H, { top: '#1E283A', bottom: '#0D131E', light: '#BBD5FF', vignette: 0.2 });

    c.font = '700 14px Inter, system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#F1F5F9';
    c.fillText(`Úroveň ${s.level + 1}/${game.levels.length} · ${level.name}`, 12, 16);
    c.font = '500 13px Inter, system-ui, sans-serif';
    c.fillStyle = '#B6C3D6';
    c.fillText(level.hint, 12, 35);
    c.textAlign = 'right';
    c.fillStyle = '#F1F5F9';
    c.font = '800 18px Inter, system-ui, sans-serif';
    c.fillText(String(s.score), VIEW_W - 12, 17);
    c.font = '500 12px Inter, system-ui, sans-serif';
    c.fillStyle = '#B6C3D6';
    c.fillText(`Pokusů ${s.attempts}`, VIEW_W - 12, 36);
    if (touch) {
      c.fillText('Další průchod', VIEW_W - 124, 17);
      c.fillStyle = PORTAL_COLORS[nextPortal];
      c.beginPath();
      c.arc(VIEW_W - 108, 17, 8, 0, Math.PI * 2);
      c.fill();
    }

    const { x, y, k } = offset();
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    drawWorld(c, game, ctx.theme.reducedMotion ? 0 : stage.time * 60, herniPaleta.zluta, {
      ball: { x: between(before.x, s.ball.x, alpha, 20), y: between(before.y, s.ball.y, alpha, 20) },
      trail: s.released ? trail : [], last: lastRun, preview, open: (i) => ease.back(stage.motion.t(`pruchod${i}`)),
    });
    stage.particles.render(c);
    c.restore();

    if (s.levelDone || s.won) {
      c.fillStyle = 'rgba(8,14,26,0.62)';
      c.fillRect(0, VIEW_H / 2 - 30, VIEW_W, 60);
      centerText(c, s.won ? 'Všechny úrovně hotové' : 'Kulička v cíli!', VIEW_W / 2, VIEW_H / 2, '800 26px Inter, system-ui, sans-serif', '#86EFAC');
    }
  };
  const spark = (x: number, y: number, color: string, count: number): void => { stage.particles.emit({ x, y, count, color, speed: 2.2, life: 26, size: 3.4, gravity: 0.03, shape: 'kruh', glow: true }); };

  const onPointerDown = (e: PointerEvent): void => {
    if (game.state.won) return;
    const local = surface.toLogical(e.clientX, e.clientY);
    const { x, y, k } = offset();
    // Myš má na každý průchod jedno tlačítko, prst pokládá střídavě.
    const byFinger = e.pointerType === 'touch';
    const wx = (local.x - x) / k;
    const wy = (local.y - y) / k;
    const placed = byFinger
      ? placeByFinger(game, nextPortal, wx, wy)
      : game.place(e.button === 2 ? 1 : 0, wx, wy);
    if (placed) {
      const index = byFinger ? nextPortal : e.button === 2 ? 1 : 0;
      stage.motion.play(`pruchod${index}`, 0.3);
      spark(wx, wy, PORTAL_COLORS[index], 12);
      predict();
    }
    if (placed && byFinger) nextPortal = nextPortal === 0 ? 1 : 0;
    ctx.audio.play(placed ? 'place' : 'error', e.button === 2 ? 1.2 : 1);
  };
  const onContextMenu = (e: Event): void => e.preventDefault();
  surface.canvas.addEventListener('pointerdown', onPointerDown);
  surface.canvas.addEventListener('contextmenu', onContextMenu);

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        if (input.pressed('a')) {
          game.release();
          ctx.audio.play('move');
        }
        if (input.pressed('b')) game.reset();
        if (input.pressed('x')) nextPortal = nextPortal === 0 ? 1 : 0;

        before = { ...game.state.ball };
        const attempts = game.state.attempts, going = game.state.released;
        game.step();
        tickCount++;
        const { ball } = game.state;
        if (going && game.state.released) {
          const jump = Math.hypot(ball.x - before.x, ball.y - before.y);
          if (jump > 20) { trail = []; spark(before.x, before.y, '#FFFFFF', 10); spark(ball.x, ball.y, '#FFFFFF', 14); ctx.audio.play('whoosh', 1.3); }
          else if (Math.hypot(ball.vx - before.vx, ball.vy - before.vy) > 2.5) { ctx.audio.play('bounce', 0.8); spark(ball.x, ball.y, '#CBD5E1', 5); }
          trail.push({ x: ball.x, y: ball.y });
          if (trail.length > 14) trail.shift();
          run.push({ x: ball.x, y: ball.y });
          if (run.length > 900) run.shift();
        } else if (run.length > 0) {
          lastRun = run;
          run = [];
          trail = [];
          if (going && !game.state.levelDone && attempts > 0) { ctx.audio.play('hit'); spark(before.x, before.y, '#EF4444', 20); stage.juice.shake(5); }
        }
        if (game.state.levelDone && game.state.ticks === 0) { ctx.audio.play('clear'); spark(game.state.goal.x, game.state.goal.y, '#86EFAC', 34); }

        if (game.state.score !== lastScore) {
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.level !== lastLevel) {
          emitLevel(lastLevel);
          lastLevel = game.state.level;
          nextPortal = 0;
          preview = [];
          lastRun = [];
          run = [];
          ctx.audio.play('levelUp');
        }
        if (game.state.won) {
          emitLevel(game.state.level);
          finish();
        }
      },
      frozen: stage.juice.frozen,
      render(alpha, dt) { stage.frame(surface, dt, (c) => draw(c, alpha)); },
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
      surface.canvas.removeEventListener('pointerdown', onPointerDown);
      surface.canvas.removeEventListener('contextmenu', onContextMenu);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
