/** Lovec území — zabírání plochy obkreslováním. */

import {
  paleta, herniPaleta,
  createLoop, createSurface, createStage, createLayer, between, createReplayRecorder, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createLovecUzemi, GRID_W, GRID_H, WIN_RATIO, BIG_CLAIM,
  type LovecGame, type Point,
} from '@vevit-games/rules/lovec-uzemi';
import { manifest } from './manifest.js';
import { CELL, drawEnemy, drawLand, drawRover, drawTrail, drawWater } from './render.js';

const HEADER = 56;
const VIEW_W = GRID_W * CELL;
const VIEW_H = GRID_H * CELL + HEADER;

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
};

export const controlHints = [
  { action: 'left', label: 'Pohyb', keys: '← ↑ → ↓' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'] },
};

export const touchHints = [
  { action: 'pointer', keys: 'přejeď palcem', label: 'po kříži = změna směru' },
];

const attractLand = createLayer(GRID_W * CELL, GRID_H * CELL + 10, 1);

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);

  const scale = Math.max(width / (GRID_W * CELL), height / (GRID_H * CELL));
  c.save();
  c.translate((width - GRID_W * CELL * scale) / 2, (height - GRID_H * CELL * scale) / 2);
  c.scale(scale, scale);
  // Vozítko objíždí zátoku a po uzavření přibude pevnina.
  const steps: Point[] = [];
  for (let x = 9; x < 23; x++) steps.push({ x, y: 7 });
  for (let y = 7; y < 16; y++) steps.push({ x: 23, y });
  for (let x = 23; x > 8; x--) steps.push({ x, y: 16 });
  const at = (t * 9) % (steps.length + 14);
  const done = at >= steps.length - 1;
  const n = Math.min(steps.length - 1, Math.floor(at));
  const now = steps[n]!;
  const next = steps[Math.min(steps.length - 1, n + 1)]!;
  const k = done ? 0 : at - n;
  const px = (now.x + (next.x - now.x) * k + 0.5) * CELL;
  const py = (now.y + (next.y - now.y) * k + 0.5) * CELL;
  drawWater(c, t);
  drawLand(attractLand, c, String(done), 0, (x, y) => (x < 9 || y < 2 || y >= GRID_H - 3 || x >= GRID_W - 3 || (done && x <= 23 && y >= 7 && y <= 16) ? 'zabrano' : 'volno'));
  if (!done) drawTrail(c, { x: 8, y: 7 }, steps.slice(0, n + 2), { x: px, y: py }, t);
  drawEnemy(c, { kind: 'volny', vx: Math.cos(t * 2), vy: 1 }, 520 + Math.sin(t * 2) * 45, 210 + Math.cos(t * 1.3) * 90, t, 0);
  drawRover(c, px, py, Math.atan2(next.y - now.y, next.x - now.x), t);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  const game: LovecGame = createLovecUzemi(ctx.seed);
  const recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let lastLives = game.state.lives;
  let lastLevel = game.state.level;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('lose');
    const durationMs = game.state.tick * (1000 / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      replay: recorder.finish(),
      stats: { uroven: game.state.level + 1 },
    });
    ctx.emit({
      type: 'gameover', score: game.state.score, durationMs,
      stats: { uroven: game.state.level + 1 },
    });
  };

  const stage = createStage(ctx, VIEW_W, VIEW_H);
  const land = createLayer(GRID_W * CELL, GRID_H * CELL + 10);
  let landVersion = 0;
  let previous = { x: game.state.player.x, y: game.state.player.y };
  let angle = Math.PI / 2;
  let trailStart: Point | undefined;
  let enemiesBefore = game.state.enemies.map((e) => ({ x: e.x, y: e.y }));
  let fresh: { x: number; y: number; delay: number }[] = [];
  const ANGLES: Record<string, number> = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const { state } = game;
    const time = stage.time;
    c.fillStyle = '#0B1120';
    c.fillRect(0, 0, VIEW_W, VIEW_H);

    c.font = '600 14px Inter, system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Úroveň ${state.level + 1}`, 14, HEADER / 2);
    c.textAlign = 'center';
    c.fillStyle = ctx.theme.text;
    c.font = '800 21px Inter, system-ui, sans-serif';
    c.fillText(String(Math.round(stage.motion.to('skore', state.score, 10))), VIEW_W / 2, HEADER / 2 - 8);
    c.textAlign = 'right';
    c.font = '600 18px Inter, system-ui, sans-serif';
    c.fillStyle = herniPaleta.cervena;
    c.fillText('♥'.repeat(Math.max(0, state.lives)), VIEW_W - 14, HEADER / 2);

    // Pruh postupu k cíli úrovně.
    const barW = 190;
    const barX = VIEW_W / 2 - barW / 2;
    const part = Math.min(1, stage.motion.to('postup', state.filled / WIN_RATIO, 6));
    c.fillStyle = withAlpha(ctx.theme.text, 0.14);
    c.beginPath(); c.roundRect(barX, HEADER - 17, barW, 8, 4); c.fill();
    c.fillStyle = ctx.theme.accent;
    c.beginPath(); c.roundRect(barX, HEADER - 17, Math.max(8, barW * part), 8, 4); c.fill();
    c.font = '600 11px Inter, system-ui, sans-serif';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`${Math.floor(state.filled * 100)} % z ${Math.round(WIN_RATIO * 100)} %`, barX + barW + 8, HEADER - 13);

    c.save();
    c.translate(0, HEADER);
    c.beginPath(); c.rect(0, 0, VIEW_W, GRID_H * CELL); c.clip();
    drawWater(c, ctx.theme.reducedMotion ? 0 : time);
    drawLand(land, c, `${state.level}:${landVersion}`, state.level, game.cellAt);
    // Nově zabraná pevnina se rozsvítí ve vlně od vozítka.
    if (stage.motion.running('zabor')) {
      const at = stage.motion.t('zabor') * 1.4;
      for (const f of fresh) {
        const k = at - f.delay * 0.9;
        if (k > 0.5) continue;
        c.fillStyle = k < 0 ? '#12365A' : withAlpha('#ffffff', 0.8 * (1 - k * 2));
        c.fillRect(f.x * CELL, f.y * CELL, CELL + 0.5, CELL + 0.5);
      }
    }
    const moving = state.direction != null && state.respawnTimer === 0 && !state.levelDone;
    const p = moving || state.moveTimer > 0 ? Math.min(1, (state.moveTimer + alpha) / 5) : 1;
    const far = Math.abs(state.player.x - previous.x) + Math.abs(state.player.y - previous.y) > 1;
    const px = (far ? state.player.x : previous.x + (state.player.x - previous.x) * p) * CELL + CELL / 2;
    const py = (far ? state.player.y : previous.y + (state.player.y - previous.y) * p) * CELL + CELL / 2;
    drawTrail(c, trailStart, state.trail, { x: px, y: py }, time);
    stage.particles.render(c, alpha);
    state.enemies.forEach((enemy, i) => {
      const was = enemiesBefore[i] ?? enemy;
      drawEnemy(c, enemy, between(was.x, enemy.x, alpha, 2) * CELL, between(was.y, enemy.y, alpha, 2) * CELL, time + i, stage.motion.running(`naraz${i}`) ? 1 - stage.motion.t(`naraz${i}`) : 0);
    });
    // Hráč bliká, dokud trvá nehybnost po ztrátě života.
    const blink = state.respawnTimer > 0 && Math.floor(state.respawnTimer / 6) % 2 === 0;
    if (state.direction) angle += Math.atan2(Math.sin(ANGLES[state.direction]! - angle), Math.cos(ANGLES[state.direction]! - angle)) * 0.35;
    if (!blink) drawRover(c, px, py, angle, time);
    c.restore();

    if (game.state.levelDone) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.8);
      c.fillRect(0, 0, VIEW_W, VIEW_H);
      centerText(c, `Úroveň ${game.state.level + 1} hotová`, VIEW_W / 2, VIEW_H / 2,
        '600 26px Inter, system-ui, sans-serif', ctx.theme.accent);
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
        const { state } = game;
        const cells = state.cells.slice();
        const was = { x: state.player.x, y: state.player.y, trail: state.trail.length, level: state.level, score: state.score };
        const dirs = state.enemies.map((e) => ({ vx: e.vx, vy: e.vy }));
        enemiesBefore = state.enemies.map((e) => ({ x: e.x, y: e.y }));
        const lost = state.trail.slice();
        game.step(mask);
        if (state.moveTimer === 0 || state.player.x !== was.x || state.player.y !== was.y) previous = { x: was.x, y: was.y };
        if (was.trail === 0 && state.trail.length > 0) trailStart = { x: was.x, y: was.y };
        if (state.trail.length > was.trail) ctx.audio.play('tick', 0.7 + Math.min(1, state.trail.length / 40));
        state.enemies.forEach((e, i) => {
          if (dirs[i] && (Math.sign(e.vx) !== Math.sign(dirs[i]!.vx) || Math.sign(e.vy) !== Math.sign(dirs[i]!.vy))) stage.motion.play(`naraz${i}`, 0.22);
        });
        if (was.trail > 0 && state.trail.length === 0) {
          if (state.lives === lastLives) {
            landVersion++;
            fresh = [];
            state.cells.forEach((cell, i) => {
              if (cell !== 'zabrano' || cells[i] === 'zabrano') return;
              const x = i % GRID_W;
              const y = Math.floor(i / GRID_W);
              fresh.push({ x, y, delay: Math.min(1, Math.hypot(x - state.player.x, y - state.player.y) / GRID_W) });
            });
            stage.motion.play('zabor', 0.55);
            const gained = state.score - was.score;
            if (gained > 0) {
              const big = fresh.length >= BIG_CLAIM;
              const mid = fresh[Math.floor(fresh.length / 2)]!;
              stage.juice.float((mid.x + 0.5) * CELL, (mid.y + 0.5) * CELL + HEADER, big ? `Velký zábor +${gained}` : `+${gained}`, big ? herniPaleta.zluta : '#ffffff', big ? 26 : 18);
              if (big) stage.juice.shake(4, 0.2);
            }
          } else {
            for (const p of lost) stage.particles.emit({ x: (p.x + 0.5) * CELL, y: (p.y + 0.5) * CELL, count: 3, color: herniPaleta.oranzova, speed: 2, life: 28, size: 5, gravity: 0.05, shape: 'jiskra', glow: true });
          }
        }
        if (state.level !== was.level) landVersion++;

        if (game.state.score !== lastScore) {
          if (game.state.score > lastScore) ctx.audio.play('pickup');
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.lives !== lastLives) {
          lastLives = game.state.lives;
          ctx.audio.play('explode');
          stage.juice.shake(8, 0.35);
          stage.juice.flash(herniPaleta.cervena, 0.2);
        }
        if (game.state.level !== lastLevel) {
          lastLevel = game.state.level;
          ctx.audio.play('levelUp');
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

export const module_: GameModule = {
  manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints,
};
