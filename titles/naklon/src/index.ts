/** Náklon — 3D deska s bludištěm, vykreslení přes vlastní WebGL2 renderer. */

import {
  box, sphere, cylinder, disc, compose, multiply, mat4, axisRotation,
  createLoop, createView3D, createJuice, starsFor, withAttractRenderer, herniPaleta, paleta,
  createGhostRecorder, createGhostStore, ghostAt, type GhostTrack,
  type GameContext, type GameInstance, type GameModule, type Keymap, type Renderer3D, type Mesh, type Mat4, type Vec3, type TouchControls,
} from '@vevit-games/engine';
import { createNaklon, LEVELS, BALL_R, type NaklonGame } from '@vevit-games/rules/naklon';
import { manifest } from './manifest.js';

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

interface Meshes {
  floor: Mesh;
  wall: Mesh;
  ball: Mesh;
  goal: Mesh;
  gem: Mesh;
  fan: Mesh;
  shadow: Mesh;
  base: Mesh;
}

function createMeshes(r: Renderer3D): Meshes {
  return {
    floor: r.createMesh(box(1, 0.2, 1)),
    wall: r.createMesh(box(1, 0.6, 1)),
    ball: r.createMesh(sphere(BALL_R, 2)),
    goal: r.createMesh(cylinder(0.36, 0.05, 20)),
    gem: r.createMesh(sphere(0.16, 0)),
    fan: r.createMesh(cylinder(0.12, 0.04, 3)),
    shadow: r.createMesh(disc(BALL_R * 1.05, 16)),
    base: r.createMesh(box(1, 0.4, 1)),
  };
}

/** Matice desky: náklon kolem středu bludiště. */
function boardMatrix(game: NaklonGame): Mat4 {
  const s = game.state;
  // Kladný tiltX = pravý okraj níž → rotace kolem osy z záporně.
  return compose(mat4(), [0, 0, 0], [s.tiltY, 0, -s.tiltX]);
}

/** Stopa ducha je v setinách dlaždice — úložiště drží celá čísla. */
const GHOST_SCALE = 100;

function drawBoard(
  r: Renderer3D, m: Meshes, game: NaklonGame, t: number, accent: string,
  ghost: { x: number; y: number } | null = null,
): void {
  const s = game.state;
  const board = boardMatrix(game);
  const ox = -s.width / 2;
  const oz = -s.height / 2;
  const tmp = mat4();
  const floors: number[] = [];
  const walls: number[] = [];
  const local = mat4();

  for (let y = 0; y < s.height; y++) {
    for (let x = 0; x < s.width; x++) {
      const c = s.rows[y]![x]!;
      if (c === ' ') continue;
      if (c === '#') {
        compose(local, [ox + x + 0.5, 0.2, oz + y + 0.5]);
        walls.push(...multiply(tmp, board, local));
      } else {
        compose(local, [ox + x + 0.5, -0.1, oz + y + 0.5]);
        floors.push(...multiply(tmp, board, local));
      }
    }
  }
  r.drawInstanced(m.floor, new Float32Array(floors), { color: herniPaleta.kamen });
  r.drawInstanced(m.wall, new Float32Array(walls), { color: accent });

  // Spodní deska, aby díry vypadaly jako díry, ne jako prázdno.
  compose(local, [0, -0.6, 0], [0, 0, 0], [s.width, 0.4, s.height]);
  r.draw(m.base, multiply(tmp, board, local), { color: paleta.pult });

  for (let y = 0; y < s.height; y++) {
    for (let x = 0; x < s.width; x++) {
      const c = s.rows[y]![x]!;
      if (c === 'o') {
        compose(local, [ox + x + 0.5, 0.03, oz + y + 0.5]);
        r.draw(m.goal, multiply(tmp, board, local), { color: paleta.zelena, emissive: true });
      } else if ('<>^v'.includes(c)) {
        const angle = { '>': -Math.PI / 2, '<': Math.PI / 2, '^': Math.PI, v: 0 }[c as '>' | '<' | '^' | 'v'];
        compose(local, [ox + x + 0.5, 0.02, oz + y + 0.5], [0, angle + Math.PI / 6, 0], [1, 1, 1.8]);
        r.draw(m.fan, multiply(tmp, board, local), { color: herniPaleta.tyrkys, emissive: true, alpha: 0.5 + 0.3 * Math.sin(t * 8 + x) });
      }
      if (s.gems.has(y * s.width + x)) {
        compose(local, [ox + x + 0.5, 0.35 + Math.sin(t * 3 + x) * 0.05, oz + y + 0.5], [0, t * 2, 0]);
        r.draw(m.gem, multiply(tmp, board, local), { color: herniPaleta.zluta });
      }
    }
  }

  // Kulička se valí: rotace podle ujeté dráhy kolem osy kolmé na pohyb.
  const b = s.ball;
  const roll = axisRotation(mat4(), [1, 0, 0], b.y / BALL_R);
  const roll2 = axisRotation(mat4(), [0, 0, 1], -b.x / BALL_R);
  compose(local, [ox + b.x, BALL_R + b.z, oz + b.y]);
  const ballM = multiply(mat4(), board, local);
  multiply(ballM, ballM, multiply(mat4(), roll2, roll));
  if (b.z > -0.05) {
    compose(local, [ox + b.x, 0.01, oz + b.y]);
    r.draw(m.shadow, multiply(tmp, board, local), { color: '#000000', alpha: 0.35 });
  }
  r.draw(m.ball, ballM, { color: '#e5e7eb' });

  if (ghost) {
    compose(local, [ox + ghost.x / GHOST_SCALE, BALL_R, oz + ghost.y / GHOST_SCALE]);
    r.draw(m.ball, multiply(tmp, board, local), { color: herniPaleta.tyrkys, alpha: 0.35, emissive: true });
  }
}

function camera(game: NaklonGame): { eye: Vec3; target: Vec3; fov: number } {
  const s = game.state;
  const size = Math.max(s.width, s.height * 1.4);
  return { eye: [0, size * 0.95, size * 0.62], target: [0, 0, 0.4], fov: 50 };
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const view = createView3D(el, { logicalWidth: W, logicalHeight: H, letterbox: ctx.theme.background, lowQuality: ctx.theme.lowQuality });
  const r = view.renderer;
  r.setBackground(ctx.theme.background);
  r.setLight([-0.35, -1, -0.45], 1);
  r.setFog(40, 90);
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
    c.font = '600 15px Inter, system-ui, sans-serif';
    c.textBaseline = 'top';
    c.fillStyle = ctx.theme.text;
    c.textAlign = 'left';
    c.fillText(`Úroveň ${s.level + 1}/${LEVELS.length} · ${LEVELS[s.level]?.name ?? ''}`, 16, 14);
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`${(s.levelTicks / 60).toFixed(1)} s · ♦ ${s.gemsTaken}`, 16, 36);
    c.textAlign = 'right';
    c.fillStyle = ctx.theme.text;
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
      c.fillStyle = ctx.theme.textMuted;
      c.fillText('Šipkami nakláníš desku', W / 2, H - 30);
    }
    juice.drawOverlay(c, W, H);
  };

  let levelTicksBefore = 0;
  const loop = createLoop(
    {
      update() {
        if (finished) return;
        input.sample();
        levelTicksBefore = game.state.levelTicks;
        game.step(input.snapshot());
        const s = game.state;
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
          if (s.level + 1 >= LEVELS.length) { /* poslední úroveň: konec po animaci */ }
        }
        if (s.gemsTaken !== lastGems) {
          lastGems = s.gemsTaken;
          ctx.audio.play('pickup');
          juice.float(W / 2, H / 2 - 40, '+100', herniPaleta.zluta);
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
      render(alpha) {
        void alpha;
        t += 1 / 60;
        juice.update(1 / 60);
        r.begin(camera(game), view.aspect);
        const g = ghost && game.state.levelDone === 0 ? ghostAt(ghost, game.state.levelTicks) : null;
        drawBoard(r, meshes, game, t, ctx.theme.accent, g);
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
    g.state.ball.x = 1.5 + (Math.sin(time * 0.5) * 0.5 + 0.5) * (g.state.width - 3);
    g.state.ball.y = 1.5;
    r.setBackground(paleta.noc);
    r.setLight([-0.35, -1, -0.45], 1);
    r.setFog(40, 90);
    r.begin({ ...camera(g), eye: [Math.sin(time * 0.2) * 4, 14, 11] }, aspect);
    drawBoard(r, attractMeshes!, g, time, '#818CF8');
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };

