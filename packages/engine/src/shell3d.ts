/**
 * Kostra 3D hry: WebGL plocha + HUD, smyčka, juice, konec hry a skóre.
 * Totéž co `mountCanvasGame`, jen kreslení dostane renderer a 2D vrstvu HUD.
 */

import { createLoop } from './loop.js';
import { createJuice, type Juice } from './render/juice.js';
import { confetti } from './render/sada.js';
import { OSLAVA } from './render/scena.js';
import { createView3D, type View3D } from './render3d/view.js';
import type { Renderer3D } from './render3d/renderer.js';
import type { FrameInfo } from './shell.js';
import type { GameContext, GameInstance } from './types.js';

export interface Game3DApi {
  readonly ctx: GameContext;
  readonly view: View3D;
  readonly renderer: Renderer3D;
  readonly width: number;
  readonly height: number;
  readonly juice: Juice;
  ticks(): number;
  elapsedMs(): number;
  setClock(running: boolean): void;
  finish(result: { win: boolean; score: number; stats?: Record<string, number>; leaderboard?: boolean }): void;
  isFinished(): boolean;
  score(value: number): void;
}

export interface Game3DHooks {
  update?(): void;
  /** Vykreslení scény přes `api.renderer` (begin + draw…). */
  render(time: number, frame: FrameInfo): void;
  /** HUD ve 2D v logických souřadnicích; vrstva je už vyčištěná. */
  hud?(c: CanvasRenderingContext2D, time: number, frame: FrameInfo): void;
  destroy?(): void;
}

export function mount3DGame(
  el: HTMLElement,
  ctx: GameContext,
  size: { width: number; height: number },
  setup: (api: Game3DApi) => Game3DHooks,
): GameInstance {
  const view = createView3D(el, { logicalWidth: size.width, logicalHeight: size.height, letterbox: ctx.theme.background, lowQuality: ctx.theme.lowQuality });
  const renderer = view.renderer;
  renderer.setBackground(ctx.theme.background);
  renderer.setLight([-0.35, -1, -0.45], 1);
  const juice = createJuice({ reducedMotion: ctx.theme.reducedMotion, lowQuality: ctx.theme.lowQuality });
  let ticks = 0;
  let clockTicks = 0;
  let clock = true;
  let finished = false;
  let time = 0;
  let lastScore: number | null = null;
  let wonAt = -1;

  const api: Game3DApi = {
    ctx,
    view,
    renderer,
    width: size.width,
    height: size.height,
    juice,
    ticks: () => ticks,
    elapsedMs: () => Math.round((clockTicks * 1000) / 60),
    setClock(running) { clock = running; },
    finish({ win, score, stats, leaderboard }) {
      if (finished) return;
      finished = true;
      clock = false;
      if (win && !ctx.theme.reducedMotion) wonAt = time;
      ctx.audio.play(win ? 'win' : 'lose');
      const durationMs = api.elapsedMs();
      void ctx.scores.submit({ runId: null, mode: ctx.mode, score, durationMs, ...(stats ? { stats } : {}), ...(leaderboard === false ? { leaderboard } : {}) });
      ctx.emit({ type: win ? 'win' : 'gameover', score, durationMs, ...(stats ? { stats } : {}) });
    },
    isFinished: () => finished,
    score(value) {
      if (value === lastScore) return;
      lastScore = value;
      ctx.emit({ type: 'score', value });
    },
  };

  const hooks = setup(api);

  const loop = createLoop(
    {
      update() {
        ctx.input.sample();
        ticks++;
        if (clock && !finished) clockTicks++;
        hooks.update?.();
      },
      frozen: juice.frozen,
      render(alpha, dt) {
        const frame = { alpha, dt };
        time += dt;
        juice.update(dt);
        hooks.render(time, frame);
        view.beginHud();
        const c = view.hud;
        c.save();
        juice.apply(c);
        hooks.hud?.(c, time, frame);
        c.restore();
        if (wonAt >= 0) confetti(c, size.width, size.height, time - wonAt, OSLAVA, ctx.theme.lowQuality ? 30 : 90);
        juice.drawOverlay(c, size.width, size.height);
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
      hooks.destroy?.();
      view.destroy();
    },
  };
}

/** Jednoduchý text HUDu s podkladem, aby byl čitelný přes 3D scénu. */
export function hudText(c: CanvasRenderingContext2D, text: string, x: number, y: number, align: CanvasTextAlign = 'left', size = 15, color = '#F8FAFC'): void {
  c.font = `700 ${size}px Inter, system-ui, sans-serif`;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.lineWidth = 4;
  c.strokeStyle = 'rgba(2,6,23,0.75)';
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
  c.textBaseline = 'alphabetic';
}
