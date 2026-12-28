/**
 * Běžec.
 *
 * Vykreslování je v samostatném modulu, protože ho sdílí i offline stránka
 * portálu — ta běží bez herního kontextu, bez API a bez zvuku.
 */

import {
  createLoop, createSurface, createReplayRecorder, createParticles, createJuice, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createBezec, GROUND_Y, WORLD_W, WORLD_H } from '@vevit-games/rules/bezec';
import { manifest } from './manifest.js';
import { drawBezec, renderAttract } from './render.js';

export { manifest, renderAttract };

export const keymap: Partial<Keymap> = {
  a: ['Space'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
};

export const controlHints = [
  { action: 'a', label: 'Skok', keys: 'mezerník / tap' },
  { action: 'down', label: 'Přikrčení', keys: '↓' },
];

/** Vlevo dole běží liška. */
export const hintAnchor = 'vlevo-nahore' as const;

export const touchControls: TouchControls = {
  left: [
    { action: 'down', label: 'Přikrčit', icon: '⤓' },
  ],
  right: [
    { action: 'a', label: 'Skok', icon: '⤒', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'do hry = skok' },
];

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: WORLD_W, logicalHeight: WORLD_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  let game = createBezec(ctx.seed);
  let recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  const best = ctx.scores.localBest(ctx.mode);

  // Prach a jiskry mají vlastní náhodu, aby nesahaly na seed hry.
  const particles = createParticles(ctx.rng.fork('efekty'), ctx.theme.lowQuality ? 60 : 200);
  const juice = createJuice({ reducedMotion: ctx.theme.reducedMotion, lowQuality: ctx.theme.lowQuality });
  let time = 0;
  let squash = 0;

  const dust = (count: number, speed: number): void => {
    if (ctx.theme.reducedMotion) return;
    particles.emit({ x: 78, y: GROUND_Y, count, color: '#E7CDB4', speed, speedVariance: speed * 0.6, life: 26, size: 6, gravity: -0.01, drag: 0.93, angle: Math.PI * 1.08, spread: 0.9, shape: 'kruh' });
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('lose');
    juice.shake(7, 0.35);
    juice.flash('#ffffff', 0.12);
    particles.emit({ x: 92, y: GROUND_Y - 24, count: 18, color: '#F08A34', speed: 3, speedVariance: 2, life: 34, size: 5, gravity: 0.16, shape: 'ulomek' });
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
        particles.update();
        // Skok po konci hry rovnou spustí nový běh — čekání na tlačítko
        // v rychlé hře jen zdržuje. O nový běh si musí říct portál:
        // jen ten umí sehnat nový seed a nové run_id.
        if (finished) {
          if (input.pressed('a') || input.pressed('up')) ctx.emit({ type: 'restart' });
          return;
        }

        const mask = input.snapshot();
        recorder.record(mask);
        const wasGrounded = game.state.onGround;
        const fall = game.state.velocity / 65536;
        game.step(mask);
        if (wasGrounded && !game.state.onGround) { ctx.audio.play('jump'); dust(6, 1.6); }
        if (!wasGrounded && game.state.onGround) { squash = Math.min(1, fall / 11); dust(9, 2.2); ctx.audio.play('land'); }
        if (game.state.started && game.state.onGround && game.state.tick % 9 === 0) dust(1, 1.2);

        if (game.state.score !== lastScore) {
          lastScore = game.state.score;
          // Pípnutí každých sto bodů, ne při každém kroku.
          if (lastScore > 0 && lastScore % 100 === 0) {
            ctx.audio.play('tick');
            juice.float(WORLD_W - 46, 62, String(lastScore), herniPaleta.zluta, 20);
          }
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.over) finish();
      },
      frozen: juice.frozen,
      render(alpha, dt) {
        time += dt;
        squash *= Math.exp(-11 * dt);
        juice.update(dt);
        surface.begin();
        const c = surface.ctx;
        c.save();
        juice.apply(c);
        drawBezec(c, game, { showHint: true, bestScore: best, alpha, time, squash, effects: (g) => particles.render(g, alpha) });
        c.restore();
        juice.drawOverlay(c, WORLD_W, WORLD_H);
      },
    },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );

  // Tap na horní polovinu skáče, na spodní krčí.
  const onPointerDown = (e: PointerEvent): void => {
    const local = surface.toLogical(e.clientX, e.clientY);
    input.setVirtual(local.y > WORLD_H * 0.6 ? 'down' : 'a', true);
  };
  const onPointerUp = (): void => {
    input.setVirtual('a', false);
    input.setVirtual('down', false);
  };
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

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, hintAnchor, touchControls, touchHints };
