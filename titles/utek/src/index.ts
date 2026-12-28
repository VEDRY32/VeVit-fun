/** Útěk — běh třemi pruhy se stínem v zádech. */

import {
  herniPaleta,
  createLoop, createSurface, createStage, between, createReplayRecorder, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createUtek, streakFactor, WORLD_W, WORLD_H, LANE_Y, RUNNER_X, RUNNER_H,
  type UtekGame,
} from '@vevit-games/rules/utek';
import { manifest } from './manifest.js';
import { drawChaser, drawObstacle, drawPickup, drawRunner, drawStreet } from './render.js';

export { manifest };

export const keymap: Partial<Keymap> = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  a: ['Space'],
};

export const controlHints = [
  { action: 'up', label: 'Změna pruhu', keys: '↑ ↓' },
  { action: 'a', label: 'Přeskok', keys: 'mezerník' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['up', 'down'] },
  right: [
    { action: 'a', label: 'Přeskok', icon: '⤒', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'šipky', label: 'změna pruhu' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const scale = Math.max(canvas.width / WORLD_W, canvas.height / WORLD_H);
  c.save();
  c.scale(scale, scale);
  const distance = t * 300;
  drawStreet(c, distance, t);
  // Vlny překážek jedou dokola a běžec volí volný pruh.
  const gap = 460;
  const wave = Math.floor((distance + 260) / gap);
  const free = (n: number): number => [1, 0, 2, 1, 2, 0][((n % 6) + 6) % 6]!;
  const part = ((distance + 260) % gap) / gap;
  const turn = Math.min(1, part / 0.22);
  const y = LANE_Y[free(wave - 1)]! + (LANE_Y[free(wave)]! - LANE_Y[free(wave - 1)]!) * turn;
  for (let lane = 0; lane < 3; lane++) {
    for (let n = wave - 1; n <= wave + 2; n++) {
      const x = 150 + n * gap - distance + 150;
      if (lane !== free(n)) drawObstacle(c, { kind: (['bedna', 'zavora', 'dira'] as const)[(n + lane) % 3 < 0 ? 0 : (n + lane) % 3]!, x, w: [36, 24, 70][(((n + lane) % 3) + 3) % 3]! }, LANE_Y[lane]!, t);
    }
    if (Math.abs(y - LANE_Y[lane]!) < 40 && (lane === 2 || y <= LANE_Y[lane]! + 1)) { drawRunner(c, RUNNER_X, y - RUNNER_H / 2, 0, t * 60, herniPaleta.oranzova, false); break; }
  }
  drawChaser(c, 0.42 + Math.sin(t) * 0.06, t);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: WORLD_W, logicalHeight: WORLD_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  const game: UtekGame = createUtek(ctx.seed);
  const recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let lastHit = 0;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('lose');
    const durationMs = game.state.tick * (1000 / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      replay: recorder.finish(),
      stats: { vzdalenost: Math.round(game.state.distance / 10) },
    });
    ctx.emit({
      type: 'gameover', score: game.state.score, durationMs,
      stats: { metry: Math.round(game.state.distance / 10) },
    });
  };

  const stage = createStage(ctx, WORLD_W, WORLD_H);
  let before = { y: game.state.y, hop: 0, chase: game.state.chase };

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    // Svět mezi kroky dojíždí o zlomek své rychlosti.
    const back = game.state.over ? 0 : s.speed * (1 - alpha);
    const time = stage.time;
    drawStreet(c, s.distance - back, ctx.theme.reducedMotion ? 0 : time);

    const y = between(before.y, s.y, alpha);
    const hop = between(before.hop, s.hop, alpha);
    const runnerLane = LANE_Y.reduce((best, ly, i) => (Math.abs(ly - y) < Math.abs(LANE_Y[best]! - y) ? i : best), 0);
    // Odzadu dopředu, aby bližší pruh překrýval vzdálenější.
    for (let lane = 0; lane < LANE_Y.length; lane++) {
      for (const o of s.obstacles) if (o.lane === lane && !(o.hit && o.kind !== 'dira')) drawObstacle(c, { kind: o.kind, x: o.x + back, w: o.w }, LANE_Y[lane]!, time);
      for (const p of s.pickups) if (p.lane === lane && !p.taken) drawPickup(c, p.x + back, LANE_Y[lane]!, time);
      if (lane === runnerLane) drawRunner(c, RUNNER_X, y - RUNNER_H / 2, hop, s.tick * (0.7 + s.speed * 0.06), ctx.theme.accent, s.hitTicks > 0);
    }
    stage.particles.render(c, alpha);
    drawChaser(c, stage.motion.to('honba', s.chase, 6), time);

    c.textBaseline = 'top';
    c.textAlign = 'right';
    c.font = '800 24px Inter, system-ui, sans-serif';
    c.fillStyle = '#ffffff';
    c.fillText(String(s.score), WORLD_W - 16, 12);
    const factor = streakFactor(s.streak);
    c.font = '700 13px Inter, system-ui, sans-serif';
    c.fillStyle = factor > 1 ? herniPaleta.zluta : withAlpha('#ffffff', 0.7);
    c.fillText(factor > 1 ? `Série ${s.streak} · body ×${factor}` : `Série ${s.streak}`, WORLD_W - 16, 40);

    const danger = s.chase > 0.7;
    c.fillStyle = 'rgba(0,0,0,0.45)';
    c.beginPath(); c.roundRect(14, 14, 188, 12, 6); c.fill();
    c.fillStyle = danger && Math.sin(time * 12) > 0 ? '#ffffff' : danger ? herniPaleta.cervena : herniPaleta.fialova;
    c.beginPath(); c.roundRect(16, 16, Math.max(8, 184 * Math.min(1, stage.motion.to('honba', s.chase, 6))), 8, 4); c.fill();
    c.font = '600 12px Inter, system-ui, sans-serif';
    c.textAlign = 'left';
    c.fillStyle = withAlpha('#ffffff', 0.8);
    c.fillText(danger ? 'Stín tě dohání!' : 'Stín za tebou', 16, 31);
  };

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        const mask = input.snapshot();
        recorder.record(mask);
        const { state } = game;
        before = { y: state.y, hop: state.hop, chase: state.chase };
        const factor = streakFactor(state.streak);
        const taken = state.pickups.filter((p) => !p.taken);
        game.step(mask);

        const foot = state.y + RUNNER_H / 2;
        if (before.hop === 0 && state.hop > 0) ctx.audio.play('jump');
        if (before.hop > 0 && state.hop === 0) {
          ctx.audio.play('land');
          stage.particles.emit({ x: RUNNER_X + 13, y: foot, count: 9, color: '#B8B2D6', speed: 1.6, life: 20, size: 6, gravity: -0.01, shape: 'kruh' });
        } else if (state.hop === 0 && state.tick % 7 === 0) {
          stage.particles.emit({ x: RUNNER_X + 2, y: foot, count: 1, color: '#8E88B0', speed: 0.8, life: 18, size: 5, gravity: -0.02, shape: 'kruh' });
        }
        for (const p of taken) if (p.taken) {
          ctx.audio.play('coin');
          stage.juice.float(RUNNER_X + 14, foot - 60, '+150', herniPaleta.zluta, 20);
          stage.particles.emit({ x: p.x, y: LANE_Y[p.lane]! - 8, count: 14, color: herniPaleta.zluta, speed: 2.6, life: 26, size: 5, gravity: 0, shape: 'jiskra', glow: true });
        }
        if (streakFactor(state.streak) > factor) { ctx.audio.play('levelUp'); stage.juice.float(RUNNER_X + 60, foot - 80, `Série ×${streakFactor(state.streak)}`, herniPaleta.zelena, 24); }
        if (state.hitTicks > lastHit) {
          ctx.audio.play('explode');
          stage.juice.shake(9, 0.35);
          stage.juice.freeze(0.06);
          for (const o of state.obstacles) if (o.hit && Math.abs(o.x - RUNNER_X) < 60 && o.kind !== 'dira') {
            stage.particles.emit({ x: o.x + o.w / 2, y: LANE_Y[o.lane]! - 8, count: 22, color: o.kind === 'bedna' ? '#B97A41' : herniPaleta.cervena, speed: 4, life: 40, size: 9, gravity: 0.2, shape: 'ulomek' });
          }
        }
        lastHit = game.state.hitTicks;

        if (game.state.score !== lastScore) {
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.over) finish();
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
      surface.destroy();
    },
  };
}

export const hintAnchor = 'vpravo-dole' as const;

export const module_: GameModule = {
  manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
