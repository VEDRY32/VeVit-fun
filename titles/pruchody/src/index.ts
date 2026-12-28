/** Průchody — hlavolam s hybností a dvojicí průchodů. */

import {
  paleta, herniPaleta,
  createLoop, createSurface, isTouchDevice, starsFor, centerText, withAlpha,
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
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);

  const game = createPruchody('ukazka');
  game.place(0, TILE * 3 + TILE / 2, (game.state.height - 1) * TILE + 2);
  game.place(1, TILE - 2, TILE * 2 + TILE / 2);
  game.release();
  for (let i = 0; i < Math.floor((t * 60) % 240); i++) game.step();

  const scale = Math.min(width / (game.state.width * TILE), height / (game.state.height * TILE));
  c.save();
  c.translate(
    (width - game.state.width * TILE * scale) / 2,
    (height - game.state.height * TILE * scale) / 2,
  );
  c.scale(scale, scale);
  drawWorld(c, game, t * 60, herniPaleta.zluta);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  if (ctx.mode === 'editor') return mountEditor(el, ctx);
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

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

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('win');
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

  const draw = (): void => {
    const c = surface.ctx;
    const s = game.state;
    const level = game.levels[s.level]!;
    c.fillStyle = ctx.theme.background;
    c.fillRect(0, 0, VIEW_W, VIEW_H);

    c.font = '500 13px system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Úroveň ${s.level + 1}/${game.levels.length} · ${level.name}`, 12, 16);
    c.fillText(level.hint, 12, 34);
    c.textAlign = 'right';
    c.fillStyle = ctx.theme.text;
    c.font = '600 18px system-ui, sans-serif';
    c.fillText(String(s.score), VIEW_W - 12, 20);
    c.font = '500 12px system-ui, sans-serif';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Pokusů ${s.attempts}`, VIEW_W - 12, 38);
    if (touch) {
      c.fillText('Další průchod', VIEW_W - 124, 20);
      c.fillStyle = PORTAL_COLORS[nextPortal];
      c.beginPath();
      c.arc(VIEW_W - 108, 20, 8, 0, Math.PI * 2);
      c.fill();
    }

    const { x, y, k } = offset();
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    drawWorld(c, game, s.ticks, ctx.theme.accent);
    c.restore();

    if (s.levelDone) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.84);
      c.fillRect(0, 0, VIEW_W, VIEW_H);
      centerText(c, 'Kulička v cíli!', VIEW_W / 2, VIEW_H / 2,
        '600 24px system-ui, sans-serif', ctx.theme.accent);
    }
    if (s.won) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.9);
      c.fillRect(0, 0, VIEW_W, VIEW_H);
      centerText(c, 'Všechny úrovně hotové', VIEW_W / 2, VIEW_H / 2,
        '600 24px system-ui, sans-serif', ctx.theme.accent);
    }
  };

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
    if (placed && byFinger) nextPortal = nextPortal === 0 ? 1 : 0;
    ctx.audio.play(placed ? 'click' : 'error');
  };
  const onContextMenu = (e: Event): void => e.preventDefault();
  surface.canvas.addEventListener('pointerdown', onPointerDown);
  surface.canvas.addEventListener('contextmenu', onContextMenu);

  const loop = createLoop(
    {
      update() {
        if (finished) return;
        input.sample();
        if (input.pressed('a')) {
          game.release();
          ctx.audio.play('move');
        }
        if (input.pressed('b')) game.reset();
        if (input.pressed('x')) nextPortal = nextPortal === 0 ? 1 : 0;

        game.step();
        tickCount++;

        if (game.state.score !== lastScore) {
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.level !== lastLevel) {
          emitLevel(lastLevel);
          lastLevel = game.state.level;
          nextPortal = 0;
          ctx.audio.play('levelUp');
        }
        if (game.state.won) {
          emitLevel(game.state.level);
          finish();
        }
      },
      render() {
        surface.begin();
        draw();
      },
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
