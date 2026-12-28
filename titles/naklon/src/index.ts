/** Náklon — 3D deska s bludištěm, vykreslení přes vlastní WebGL2 renderer. */

import {
  between, mat4, createLoop, createView3D, createJuice, starsFor, withAttractRenderer, herniPaleta, paleta,
  createGhostRecorder, createGhostStore, ghostAt, type GhostTrack,
  type GameContext, type GameInstance, type GameModule, type Keymap, type Renderer3D, type Vec3, type TouchControls,
} from '@vevit-games/engine';
import { createNaklon, LEVELS, type NaklonGame } from '@vevit-games/rules/naklon';
import { manifest } from './manifest.js';
import { cameraEye, createMeshes, drawScene, prepare, rollBall, type Meshes, type Spark } from './render.js';

export { manifest };

const W = 720;
const H = 480;

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
};

export const controlHints = [
  { action: 'left', label: 'Naklonit desku', keys: '← → ↑ ↓' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'], diagonals: true },
};

export const touchHints = [
  { action: 'pointer', keys: 'přejeď palcem', label: 'po kříži = naklonit desku' },
];

/** Stopa ducha je v setinách dlaždice — úložiště drží celá čísla. */
const GHOST_SCALE = 100;

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const view = createView3D(el, { logicalWidth: W, logicalHeight: H, letterbox: ctx.theme.background, lowQuality: ctx.theme.lowQuality });
  const r = view.renderer;
  prepare(r);
  const meshes = createMeshes(r);
  const juice = createJuice({ reducedMotion: ctx.theme.reducedMotion, lowQuality: ctx.theme.lowQuality });
  const { input } = ctx;

  const game = createNaklon(ctx.seed, ctx.startLevel ?? 0);
  let finished = false;
  let lastLevel = game.state.level;
  let lastScore = 0;
  let lastLives = game.state.lives;
  let lastGems = 0;
  let t = 0;
  /** Stav před posledním krokem, ať obraz plyne i na rychlém displeji. */
  let before = { x: game.state.ball.x, y: game.state.ball.y, z: 0, tiltX: 0, tiltY: 0 };
  let drawn = { x: before.x, y: before.y };
  const turn = mat4();
  let sparks: Spark[] = [];
  let eye = cameraEye(game);
  const burst = (x: number, y: number, color: string, count: number): void => {
    for (let i = 0; i < (ctx.theme.lowQuality ? count / 3 : count); i++) { const a = (i / count) * Math.PI * 2; sparks.push({ x, y, z: 0.4, vx: Math.cos(a) * (0.02 + (i % 3) * 0.012), vy: Math.sin(a) * (0.02 + (i % 3) * 0.012), vz: 0.05 + (i % 4) * 0.014, age: 0, color }); }
  };

  // Duch nejrychlejšího průjezdu úrovní; hodiny jsou `levelTicks`.
  const ghosts = createGhostStore(ctx.storage);
  const ghostRec = createGhostRecorder();
  let ghost: GhostTrack | null = ghosts.load(String(game.state.level));

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play(game.state.won ? 'win' : 'lose');
    const durationMs = Math.round((game.state.tick * 1000) / 60);
    void ctx.scores.submit({ runId: null, mode: ctx.mode, score: game.state.score, durationMs, stats: { uroven: game.state.level + 1 } });
    ctx.emit({ type: game.state.won ? 'win' : 'gameover', score: game.state.score, durationMs, stats: { uroven: game.state.level + 1 } });
  };

  const emitLevel = (index: number, ticks: number): void => {
    const seconds = ticks / 60;
    const par = LEVELS[index]?.par ?? 20;
    ctx.emit({ type: 'level', index, stars: starsFor(seconds, par, par * 2) });
  };

  const drawHud = (): void => {
    view.beginHud();
    const c = view.hud;
    const s = game.state;
    c.shadowColor = 'rgba(0,0,0,0.7)';
    c.shadowBlur = 5;
    c.font = '600 15px Inter, system-ui, sans-serif';
    c.textBaseline = 'top';
    c.fillStyle = '#FFFFFF';
    c.textAlign = 'left';
    c.fillText(`Úroveň ${s.level + 1}/${LEVELS.length} · ${LEVELS[s.level]?.name ?? ''}`, 16, 14);
    c.fillStyle = '#E8DCCB';
    c.fillText(`${(s.levelTicks / 60).toFixed(1)} s · ♦ ${s.gemsTaken}`, 16, 36);
    c.textAlign = 'right';
    c.fillStyle = '#FFFFFF';
    c.fillText(`${'●'.repeat(Math.max(0, s.lives))}`, W - 16, 14);
    c.fillText(`${s.score}`, W - 16, 36);
    if (s.levelDone > 0) {
      c.textAlign = 'center';
      c.font = '800 34px Inter, system-ui, sans-serif';
      c.fillStyle = paleta.zelena;
      c.fillText('Jamka!', W / 2, H / 2 - 20);
    }
    if (s.levelTicks < 120 && s.level === 0 && s.falling === 0) {
      c.textAlign = 'center';
      c.font = '500 14px Inter, system-ui, sans-serif';
      c.fillStyle = '#E8DCCB';
      c.fillText('Šipkami nakláníš desku', W / 2, H - 30);
    }
    c.shadowBlur = 0;
    juice.drawOverlay(c, W, H);
  };

  let levelTicksBefore = 0;
  const loop = createLoop(
    {
      update() {
        if (finished) return;
        input.sample();
        levelTicksBefore = game.state.levelTicks;
        const s = game.state;
        before = { x: s.ball.x, y: s.ball.y, z: s.ball.z, tiltX: s.tiltX, tiltY: s.tiltY };
        const wasFalling = s.falling;
        const speed = { x: s.ball.vx, y: s.ball.vy };
        game.step(input.snapshot());
        for (const q of sparks) { q.age += 0.026; q.vz -= 0.004; q.x += q.vx; q.y += q.vy; q.z = Math.max(0.03, q.z + q.vz); }
        sparks = sparks.filter((q) => q.age < 1);
        // Náraz do stěny zazní podle rychlosti.
        const jolt = Math.hypot(s.ball.vx - speed.x, s.ball.vy - speed.y);
        if (jolt > 0.03 && s.falling === 0 && s.levelDone === 0) ctx.audio.play('tick', 0.5 + Math.min(0.8, jolt * 4));
        if (s.falling > 0 && wasFalling === 0) ctx.audio.play('whoosh', 0.7);
        if (s.levelTicks > levelTicksBefore && s.levelDone === 0) {
          ghostRec.sample(s.ball.x * GHOST_SCALE, s.ball.y * GHOST_SCALE);
        }
        if (s.levelDone === 50) ghosts.offer(String(s.level), ghostRec.finish());
        if (s.level !== lastLevel) {
          ghost = ghosts.load(String(s.level));
          ghostRec.reset();
          lastLevel = s.level;
          ctx.audio.play('levelUp');
        }
        if (s.levelDone === 49) {
          emitLevel(s.level, levelTicksBefore);
          ctx.audio.play('clear');
          juice.flash(paleta.zelena);
          burst(s.ball.x, s.ball.y, '#4ADE80', 36);
          if (s.level + 1 >= LEVELS.length) { /* poslední úroveň: konec po animaci */ }
        }
        if (s.gemsTaken !== lastGems) {
          lastGems = s.gemsTaken;
          ctx.audio.play('pickup');
          juice.float(W / 2, H / 2 - 40, '+100', herniPaleta.zluta);
          burst(s.ball.x, s.ball.y, '#FFD75E', 18);
        }
        if (s.lives !== lastLives) {
          lastLives = s.lives;
          ctx.audio.play('hit');
          juice.shake(8);
        }
        if (s.score !== lastScore) {
          lastScore = s.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (s.over || s.won) finish();
      },
      render(alpha, dt) {
        t += dt;
        juice.update(dt);
        const s = game.state;
        const ball = { x: between(before.x, s.ball.x, alpha, 0.9), y: between(before.y, s.ball.y, alpha, 0.9), z: between(before.z, s.ball.z, alpha, 1) };
        if (Math.hypot(ball.x - drawn.x, ball.y - drawn.y) < 0.9) rollBall(turn, ball.x - drawn.x, ball.y - drawn.y);
        drawn = ball;
        const goal = cameraEye(game), k = ctx.theme.reducedMotion ? 1 : 1 - Math.exp(-4 * dt);
        eye = eye.map((v, i) => v + (goal[i]! - v) * k) as Vec3;
        const g = ghost && s.levelDone === 0 ? ghostAt(ghost, s.levelTicks) : null;
        drawScene(r, meshes, game, {
          ball, turn, tiltX: between(before.tiltX, s.tiltX, alpha), tiltY: between(before.tiltY, s.tiltY, alpha), time: ctx.theme.reducedMotion ? 0 : t,
          ghost: g && { x: g.x / GHOST_SCALE, y: g.y / GHOST_SCALE }, sparks, eye, aspect: view.aspect, lowQuality: ctx.theme.lowQuality,
        });
        drawHud();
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

let attractGame: NaklonGame | null = null;
let attractMeshes: Meshes | null = null;
let attractRendererRef: Renderer3D | null = null;

export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (attractRendererRef !== r) {
      attractRendererRef = r;
      attractMeshes = createMeshes(r);
    }
    attractGame ??= createNaklon('ukazka', 7);
    const g = attractGame;
    g.state.tiltX = Math.sin(time * 0.9) * 0.1;
    g.state.tiltY = Math.cos(time * 0.7) * 0.1;
    g.state.ball.x = 1.5 + (Math.sin(time * 0.5) * 0.5 + 0.5) * 2;
    g.state.ball.y = 1.5;
    prepare(r);
    const turn = mat4();
    rollBall(turn, g.state.ball.x, 0);
    drawScene(r, attractMeshes!, g, { ball: { x: g.state.ball.x, y: 1.5, z: 0 }, turn, tiltX: g.state.tiltX, tiltY: g.state.tiltY, time, ghost: null, sparks: [], eye: [Math.sin(time * 0.2) * 3, 11, 9.5], aspect, lowQuality: false });
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };

