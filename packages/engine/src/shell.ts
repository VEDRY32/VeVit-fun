/**
 * Kostra jednoduché 2D hry: plátno, smyčka, ukazatel, konec hry a skóre.
 *
 * Každá menší hra (logické hlavolamy, karty, deskovky) dřív opakovala
 * stejných ~80 řádků — vytvoření plochy, smyčku, odeslání skóre, úklid.
 * Tady je to jednou; hra dodá jen `update` a `draw`.
 */

import { createLoop } from './loop.js';
import { createSurface } from './render/surface.js';
import { createJuice, type Juice } from './render/juice.js';
import { shade } from './render/draw.js';
import { confetti } from './render/sada.js';
import { OSLAVA } from './render/scena.js';
import type { GameContext, GameInstance } from './types.js';

export interface CanvasGameApi {
  readonly ctx: GameContext;
  readonly width: number;
  readonly height: number;
  readonly juice: Juice;
  /** Kroky logiky od startu (60 za sekundu). */
  ticks(): number;
  /** Uplynulý čas v milisekundách podle kroků logiky. */
  elapsedMs(): number;
  /** Zastaví hodiny (např. při animaci výhry) nebo je znovu pustí. */
  setClock(running: boolean): void;
  /** Konec hry — přehraje zvuk, odešle skóre a ohlásí výsledek portálu. */
  finish(result: { win: boolean; score: number; stats?: Record<string, number>; leaderboard?: boolean }): void;
  isFinished(): boolean;
  /** Průběžné skóre do hlavičky portálu. */
  score(value: number): void;
}

/** Údaje o snímku pro plynulé vykreslení na jakémkoli displeji. */
export interface FrameInfo {
  /** 0..1 mezi předchozím a současným krokem logiky. */
  alpha: number;
  /** Skutečný čas od minulého snímku v sekundách. */
  dt: number;
}

export interface CanvasGameHooks {
  /** Jeden krok logiky. Ukazatel je v `ctx.input.pointer` v logických souřadnicích. */
  update?(): void;
  draw(c: CanvasRenderingContext2D, time: number, frame: FrameInfo): void;
  destroy?(): void;
}

export function mountCanvasGame(
  el: HTMLElement,
  ctx: GameContext,
  size: { width: number; height: number },
  setup: (api: CanvasGameApi) => CanvasGameHooks,
): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: size.width,
    logicalHeight: size.height,
    letterbox: ctx.theme.background,
  });
  const juice = createJuice({ reducedMotion: ctx.theme.reducedMotion, lowQuality: ctx.theme.lowQuality });
  let ticks = 0;
  let clockTicks = 0;
  let clock = true;
  let finished = false;
  let time = 0;
  let lastScore: number | null = null;
  let wonAt = -1;

  const api: CanvasGameApi = {
    ctx,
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
        time += dt;
        juice.update(dt);
        surface.begin();
        const c = surface.ctx;
        c.save();
        juice.apply(c);
        hooks.draw(c, time, { alpha, dt });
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
      surface.destroy();
    },
  };
}

/** Obdélník, do kterého ukazatel míří. */
export function hitRect(p: { x: number; y: number }, x: number, y: number, w: number, h: number): boolean {
  return p.x >= x && p.y >= y && p.x < x + w && p.y < y + h;
}

/** Jednoduché tlačítko kreslené na plátně. */
export interface CanvasButton { id: string; label: string; x: number; y: number; w: number; h: number; active?: boolean }

export function drawButton(c: CanvasRenderingContext2D, b: CanvasButton, theme: { text: string; accent: string; surface?: string }): void {
  c.save();
  const base = b.active ? theme.accent : theme.surface ?? '#16181D';
  const fill = c.createLinearGradient(0, b.y, 0, b.y + b.h);
  fill.addColorStop(0, shade(base, 0.12));
  fill.addColorStop(1, shade(base, -0.14));
  c.fillStyle = fill;
  c.strokeStyle = b.active ? theme.accent : 'rgba(238,242,255,0.18)';
  c.lineWidth = 1;
  const r = Math.min(10, b.h / 2);
  c.beginPath();
  c.roundRect(b.x, b.y, b.w, b.h, r);
  c.fill();
  c.stroke();
  c.fillStyle = b.active ? '#0B0C10' : theme.text;
  c.font = `600 ${Math.round(Math.min(16, b.h * 0.42))}px Inter, system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  c.restore();
}

/** Které tlačítko bylo v tomto kroku stisknuto (puštěním nad ním). */
export function clickedButton(
  pointer: { x: number; y: number; released: boolean; slop?: number },
  buttons: readonly CanvasButton[],
): CanvasButton | null {
  if (!pointer.released) return null;
  const exact = buttons.find((b) => hitRect(pointer, b.x, b.y, b.w, b.h));
  if (exact || !pointer.slop) return exact ?? null;
  // Prst smí tlačítko o kousek minout; když se zásahy překryjí, vyhrává bližší.
  let best: CanvasButton | null = null;
  let bestDistance = pointer.slop;
  for (const b of buttons) {
    const dx = Math.max(b.x - pointer.x, 0, pointer.x - (b.x + b.w));
    const dy = Math.max(b.y - pointer.y, 0, pointer.y - (b.y + b.h));
    const distance = Math.hypot(dx, dy);
    if (distance <= bestDistance) { best = b; bestDistance = distance; }
  }
  return best;
}

/** Hlavička hry: text vlevo a vpravo nahoře. */
export function drawHeader(c: CanvasRenderingContext2D, width: number, left: string, right: string, theme: { text: string; textMuted: string }): void {
  c.save();
  // Tmavý závoj pod textem, aby byl čitelný i nad krajinou.
  const veil = c.createLinearGradient(0, 0, 0, 48);
  veil.addColorStop(0, 'rgba(4,6,14,0.62)');
  veil.addColorStop(0.7, 'rgba(4,6,14,0.3)');
  veil.addColorStop(1, 'rgba(4,6,14,0)');
  c.fillStyle = veil;
  c.fillRect(0, 0, width, 48);
  c.textBaseline = 'middle';
  c.font = '700 18px Inter, system-ui, sans-serif';
  c.fillStyle = theme.text;
  c.textAlign = 'left';
  c.fillText(left, 16, 24);
  c.textAlign = 'right';
  c.fillStyle = theme.textMuted;
  c.font = '600 16px Inter, system-ui, sans-serif';
  c.fillText(right, width - 16, 24);
  c.restore();
}

/** Čas ve formátu m:ss. */
export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
