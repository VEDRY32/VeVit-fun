/** Mávník — papírový drak nad městem s paralaxou. */

import {
  paleta, herniPaleta,
  createLoop, createSurface, createReplayRecorder, createStage, centerText, withAlpha, glow,
  type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { createMavnik, WORLD_W, WORLD_H, BIRD_X, type MavnikMode } from '@vevit-games/rules/mavnik';
import { toFloat } from '@vevit-games/engine';
import { manifest } from './manifest.js';
import { createRibbon, drawKite, drawSky, drawTower, updateRibbon } from './render.js';

const BIRD_SCREEN_X = toFloat(BIRD_X);

export { manifest };

export const keymap: Partial<Keymap> = {
  a: ['Space'],
  up: ['ArrowUp', 'KeyW'],
};

export const controlHints = [
  { action: 'a', label: 'Mávnout', keys: 'mezerník / tap' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'kamkoli do hry = mávnout' },
];

const attractRibbon = createRibbon();

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;

  const scale = height / WORLD_H;
  const view = width / scale;
  c.save();
  c.scale(scale, scale);
  drawSky(c, t * 60, view);
  // Průlety leží na sinusovce, po které drak letí, takže do ničeho nenarazí.
  const path = (at: number): number => WORLD_H / 2 + Math.sin(at / 75) * 80;
  const kite = view * 0.35;
  const moved = t * 110;
  const first = Math.floor(moved / 210);
  for (let i = first - 1; (i - 1) * 210 - moved < view; i++) {
    const x = i * 210 - moved;
    const center = path(i * 210 + 29);
    drawTower(c, x, 0, 58, center - 88, true, i, false);
    drawTower(c, x, center + 88, 58, WORLD_H - center - 88, false, i + 50, false);
  }
  const y = path(moved + kite);
  attractRibbon.forEach((p, i) => { p.x = -16 - i * 6; p.y = path(moved + kite - 16 - i * 6) + Math.sin(t * 9 - i * 0.8) * (0.6 + i * 0.3); });
  drawKite(c, kite, y, Math.cos((moved + kite) / 75) * 0.5, 0, attractRibbon, herniPaleta.oranzova);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: WORLD_W, logicalHeight: WORLD_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;
  const mode = ctx.mode as MavnikMode;

  let game = createMavnik(ctx.seed, mode);
  let recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let scroll = 0;
  const best = ctx.scores.localBest(mode);

  /** Index sloupu, jehož proletění překoná rekord; jinak -1. */
  const recordPipe = (): number => {
    if (!best || best <= 0) return -1;
    let ahead = best - game.state.score;
    if (ahead < 0) return -1;
    for (let i = 0; i < game.state.pipes.length; i++) {
      if (game.state.pipes[i]!.scored) continue;
      if (ahead === 0) return i;
      ahead--;
    }
    return -1;
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('lose');
    stage.juice.shake(8, 0.35);
    stage.juice.flash('#ffffff', 0.15);
    stage.particles.emit({ x: BIRD_SCREEN_X + 8, y: game.birdY(), count: 24, color: ctx.theme.accent, speed: 3.2, speedVariance: 2, life: 44, size: 7, gravity: 0.12, shape: 'ulomek' });
    const durationMs = Math.round((game.state.tick * 1000) / 60);
    void ctx.scores.submit({
      runId: null, mode, score: game.state.score, durationMs,
      replay: recorder.finish(),
    });
    ctx.emit({ type: 'gameover', score: game.state.score, durationMs });
  };

  const stage = createStage(ctx, WORLD_W, WORLD_H);
  const ribbon = createRibbon();
  ribbon.forEach((p) => { p.y = game.birdY(); });
  let towers = 0;

  const draw = (c: CanvasRenderingContext2D, alpha: number, dt: number): void => {
    const { state } = game;
    const moving = state.started && !state.over;
    const back = moving ? 1 - alpha : 0;
    const speed = 2.6;
    drawSky(c, scroll - back * speed, WORLD_W, !ctx.theme.lowQuality);

    const record = recordPipe();
    game.pipeRects().forEach((rect, i) => {
      // Sloupy jdou po dvou (horní, dolní) ve stejném pořadí jako `pipes`.
      const index = Math.floor(i / 2);
      const isRecord = index === record;
      drawTower(c, rect.x + back * speed, rect.y, rect.w, rect.h, rect.y === 0, (towers + index) * 2 + (i % 2), isRecord);
      if (isRecord && rect.y === 0) {
        centerText(c, 'REKORD', rect.x + rect.w / 2, rect.y + rect.h - 24, '800 11px Inter, system-ui, sans-serif', '#ffffff', 'rgba(60,30,0,0.8)');
      }
    });

    const velocity = state.started ? state.velocity / 65536 : 0;
    const idle = state.started ? 0 : Math.sin(stage.time * 3) * 6;
    const y = game.birdY() - velocity * back + idle;
    updateRibbon(ribbon, y, stage.time, dt);
    stage.particles.render(c, alpha);
    const flap = stage.motion.running('mavnuti') ? Math.sin(Math.PI * stage.motion.t('mavnuti')) : 0;
    drawKite(c, BIRD_SCREEN_X, y, stage.motion.to('naklon', state.rotation, 18), flap, ribbon, ctx.theme.accent);

    const bump = stage.motion.running('bod') ? 1 + 0.22 * Math.sin(Math.PI * stage.motion.t('bod')) : 1;
    centerText(c, String(state.score), WORLD_W / 2, 56, `800 ${Math.round(48 * bump)}px Inter, system-ui, sans-serif`, '#ffffff', 'rgba(35,20,60,0.55)');

    if (!state.started) {
      centerText(c, 'Mávni a leť', WORLD_W / 2, WORLD_H / 2 + 90, '700 22px Inter, system-ui, sans-serif', '#ffffff', 'rgba(35,20,60,0.6)');
    }
    if (state.over && game.medal() !== 'zadna') {
      const color = { bronz: '#CD7F32', stribro: '#D5DAE3', zlato: herniPaleta.zluta, zadna: '#ffffff' }[game.medal()];
      glow(c, WORLD_W / 2, 150, 90, color, 0.8);
      centerText(c, { bronz: 'Bronzová medaile', stribro: 'Stříbrná medaile', zlato: 'Zlatá medaile', zadna: '' }[game.medal()], WORLD_W / 2, 150, '800 26px Inter, system-ui, sans-serif', color, withAlpha(paleta.noc, 0.85));
    }
  };

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        const mask = input.snapshot();
        recorder.record(mask);
        const before = game.state.velocity;
        const first = game.state.pipes[0];
        game.step(mask);
        if (first !== game.state.pipes[0]) towers++;
        if (game.state.velocity < 0 && game.state.velocity < before) {
          stage.motion.play('mavnuti', 0.22);
          ctx.audio.play('whoosh', 1.2);
          stage.particles.emit({ x: BIRD_SCREEN_X - 8, y: game.birdY() + 10, count: 5, color: '#ffffff', speed: 1.4, life: 22, size: 6, gravity: 0, drag: 0.94, angle: Math.PI * 0.7, spread: 1, shape: 'kruh' });
        }
        if (game.state.started && !game.state.over) scroll += 2.6;

        if (game.state.score !== lastScore) {
          ctx.audio.play('pickup');
          stage.motion.play('bod', 0.25);
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.over) finish();
      },
      frozen: stage.juice.frozen,
      render(alpha, dt) { stage.frame(surface, dt, (c) => draw(c, alpha, dt)); },
    },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );

  // Tapnutí kamkoliv na plochu je mávnutí — na mobilu nejpřirozenější.
  const onPointerDown = (): void => input.setVirtual('a', true);
  const onPointerUp = (): void => input.setVirtual('a', false);
  surface.canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  loop.start();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
    destroy() {
      loop.stop();
      surface.canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints };
