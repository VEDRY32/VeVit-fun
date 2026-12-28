/**
 * Kuličkodráha — propojení pravidel, enginu a vykreslování.
 */

import {
  createLoop, createView3D, createReplayRecorder, createJuice, createRng,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createKulickodraha } from '@vevit-games/rules/kulickodraha';
import { manifest } from './manifest.js';
import {
  renderAttract, createTrackMeshes, createBallView, drawTrack, prepareRenderer, VIEW_WIDTH, VIEW_HEIGHT,
} from './render.js';

export { manifest, renderAttract };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  a: ['Space'],
};

export const controlHints = [
  { action: 'left', label: 'Řízení do stran', keys: '← →' },
  { action: 'a', label: 'Skok (držením výš)', keys: 'mezerník' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right'] },
  right: [
    { action: 'a', label: 'Skok', icon: '⤒', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'podrž skok', label: 'vyskočíš výš' },
];

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const view = createView3D(el, {
    logicalWidth: VIEW_WIDTH, logicalHeight: VIEW_HEIGHT, letterbox: ctx.theme.background,
    lowQuality: ctx.theme.lowQuality,
  });
  const r = view.renderer;
  prepareRenderer(r);
  const meshes = createTrackMeshes(r);
  const juice = createJuice({ reducedMotion: ctx.theme.reducedMotion, lowQuality: ctx.theme.lowQuality });
  let time = 0;
  const { input } = ctx;

  const game = createKulickodraha(ctx.seed);
  const recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  const ball = createBallView(createRng(`${ctx.seed}:jiskry`), { sparks: !ctx.theme.lowQuality });
  let finished = false;
  let lastScore = 0;
  const best = ctx.scores.localBest(ctx.mode);


  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('lose');
    juice.shake(10, 0.4);
    const durationMs = Math.round((game.state.tick * 1000) / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      replay: recorder.finish(),
    });
    ctx.emit({ type: 'gameover', score: game.state.score, durationMs });
  };

  const loop = createLoop(
    {
      update() {
        input.sample();
        if (finished) {
          if (input.pressed('a')) ctx.emit({ type: 'restart' });
          return;
        }
        const mask = input.snapshot();
        recorder.record(mask);
        game.step(mask);
        const { impact } = ball.tick(game);
        if (impact > 0.1) {
          ctx.audio.play('tick');
        }

        if (game.state.score !== lastScore) {
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.over) finish();
      },
      frozen: juice.frozen,
      render(alpha, dt) {
        time += dt;
        juice.update(dt);
        drawTrack(r, meshes, game, ball.frame(game, finished ? 1 : alpha), time, view.aspect, {
          effects: !ctx.theme.lowQuality, speedZoom: !ctx.theme.reducedMotion,
        });
        view.beginHud();
        const c = view.hud;
        c.textBaseline = 'top';
        c.font = '800 26px Inter, system-ui, sans-serif';
        c.textAlign = 'left';
        c.fillStyle = ctx.theme.text;
        c.fillText(String(game.state.score), 16, 14);
        if (best != null) {
          c.font = '500 13px Inter, system-ui, sans-serif';
          c.fillStyle = ctx.theme.textMuted;
          c.fillText(`Rekord ${best}`, 16, 46);
        }
        if (finished) {
          c.textAlign = 'center';
          c.font = '700 18px Inter, system-ui, sans-serif';
          c.fillStyle = ctx.theme.text;
          c.fillText('Mezerník = znovu', VIEW_WIDTH / 2, VIEW_HEIGHT / 2);
        }
        juice.drawOverlay(c, VIEW_WIDTH, VIEW_HEIGHT);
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
      view.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
