/**
 * Hladovec.
 *
 * Hráč je zelený slizoun s očima, Prachoši jsou chlupaté kuličky prachu —
 * žádná žlutá koule s ústy a žádná jména z originálu (zadání sekce 2).
 */

import {
  createSwipe, paleta, herniPaleta,
  createLoop, createSurface, createStage, createLayer, between, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createHladovec, MAZE_W, MAZE_H, type Dir, 
} from '@vevit-games/rules/hladovec';
import { manifest } from './manifest.js';
import { CHASER_COLORS, PLAYER_COLOR, drawChaser, drawCherry, drawDot, drawMaze, drawPlayer } from './render.js';

const CELL = 24;
const HEADER = 48;
const VIEW_W = MAZE_W * CELL;
const VIEW_H = MAZE_H * CELL + HEADER;

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
};

export const controlHints = [
  { action: 'left', label: 'Pohyb bludištěm', keys: '← ↑ → ↓' },
];

export const touchControls: TouchControls = {
  right: { dirs: ['left', 'right', 'up', 'down'] },
};

export const touchHints = [
  { action: 'pointer', keys: 'švihni', label: 'po bludišti = změna směru' },
];

const attractMaze = createLayer(VIEW_W, MAZE_H * CELL);
let attractGame: ReturnType<typeof createHladovec> | null = null;

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  // Výřez skutečného bludiště; kamera jede chodbou za slizounem.
  attractGame ??= createHladovec('ukazka');
  const game = attractGame;
  let y = 1;
  let from = 1;
  let to = 2;
  for (let row = 1; row < MAZE_H - 1; row++) {
    for (let x = 1, start = 1; x < MAZE_W; x++) {
      if (game.passable(x, row)) continue;
      if (x - start > to - from + 1) { y = row; from = start; to = x - 1; }
      start = x + 1;
    }
  }
  const scale = height / (CELL * 9);
  const view = width / scale;
  const span = to - from;
  const cycle = ((t * 3.2) % (span * 2)) / span;
  const right = cycle < 1;
  const px = from + (right ? cycle : 2 - cycle) * span;
  const sx = (px + 0.5) * CELL;
  const sy = (y + 0.5) * CELL;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);
  c.save();
  c.scale(scale, scale);
  c.translate(-Math.max(0, Math.min(MAZE_W * CELL - view, sx - view / 2)), -Math.max(0, Math.min((MAZE_H - 9) * CELL, sy - CELL * 4.5)));
  drawMaze(attractMaze, c, 0, CELL, game.passable);
  for (let gy = 0; gy < MAZE_H; gy++) for (let gx = 0; gx < MAZE_W; gx++) {
    if (gy === y && (right ? gx < px + 0.3 : gx > px - 0.3)) continue;
    if (game.state.dots[gy]![gx] || game.state.powerDots[gy]![gx]) drawDot(c, (gx + 0.5) * CELL, (gy + 0.5) * CELL, game.state.powerDots[gy]![gx]!, t, gx + gy);
  }
  const dir: Dir = right ? 'right' : 'left';
  (['lovec', 'plachy'] as const).forEach((kind, i) => {
    const behind = px - (right ? 1 : -1) * (2 + i * 1.4);
    if (behind >= from && behind <= to) drawChaser(c, { kind, mode: 'pronasledovani', direction: dir }, (behind + 0.5) * CELL, sy, CELL * 0.48, false, t + i);
  });
  drawPlayer(c, sx, sy, CELL * 0.48, dir, t, Math.abs(Math.sin(t * 10)));
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  let game = createHladovec(ctx.seed);
  let finished = false;
  let lastScore = 0;

  const toScreen = (x: number, y: number): { sx: number; sy: number } => ({
    sx: (x + 0.5) * CELL,
    sy: HEADER + (y + 0.5) * CELL,
  });

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play(game.state.won ? 'win' : 'lose');
    if (game.state.won) stage.celebrate();
    const durationMs = Math.round((game.state.tick * 1000) / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      stats: { uroven: game.state.level + 1 },
    });
    ctx.emit({
      type: game.state.won ? 'win' : 'gameover',
      score: game.state.score, durationMs, stats: { uroven: game.state.level + 1 },
    });
  };

  const stage = createStage(ctx, VIEW_W, VIEW_H);
  const maze = createLayer(VIEW_W, MAZE_H * CELL);
  let previous = { px: game.state.playerX, py: game.state.playerY, chasers: game.state.chasers.map((ch) => ({ x: ch.x, y: ch.y })) };

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const { state } = game;
    const time = stage.time;
    c.fillStyle = '#0A0D1A';
    c.fillRect(0, 0, VIEW_W, VIEW_H);

    c.font = '600 14px Inter, system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Úroveň ${state.level + 1}`, 12, HEADER / 2);
    c.textAlign = 'center';
    c.fillStyle = ctx.theme.text;
    c.font = '800 21px Inter, system-ui, sans-serif';
    c.fillText(String(Math.round(stage.motion.to('skore', state.score, 14))), VIEW_W / 2, HEADER / 2);
    for (let i = 0; i < state.lives; i++) drawPlayer(c, VIEW_W - 18 - i * 22, HEADER / 2, 8, 'left', 0, 0);

    drawMaze(maze, c, state.level, CELL, game.passable, 0, HEADER);
    const frightened = state.chasers.some((ch) => ch.mode === 'vystraseny');
    if (frightened) { c.fillStyle = withAlpha('#4F56D8', 0.1 + 0.05 * Math.sin(time * 5)); c.fillRect(0, HEADER, VIEW_W, VIEW_H - HEADER); }

    for (let y = 0; y < MAZE_H; y++) {
      for (let x = 0; x < MAZE_W; x++) {
        const big = state.powerDots[y]?.[x] ?? false;
        if (!big && !state.dots[y]?.[x]) continue;
        const { sx, sy } = toScreen(x, y);
        drawDot(c, sx, sy, big, ctx.theme.reducedMotion ? 0 : time, x + y * 3);
      }
    }
    if (state.fruit) {
      const { sx, sy } = toScreen(state.fruit.x, state.fruit.y);
      drawCherry(c, sx, sy, time);
    }
    stage.particles.render(c, alpha);

    state.chasers.forEach((chaser, i) => {
      const was = previous.chasers[i] ?? chaser;
      const { sx, sy } = toScreen(between(was.x, chaser.x, alpha, 1), between(was.y, chaser.y, alpha, 1));
      // Poslední sekundy vystrašení blikají, aby hráč věděl, že končí.
      const scared = chaser.mode === 'vystraseny';
      const blinking = scared && chaser.frightenedTicks < 120 && Math.floor(chaser.frightenedTicks / 12) % 2 === 0;
      drawChaser(c, chaser, sx, sy, CELL * 0.48, scared && !blinking, time + i);
    });
    const at = toScreen(between(previous.px, state.playerX, alpha, 1), between(previous.py, state.playerY, alpha, 1));
    const born = state.respawnTimer > 0 ? 0.6 + 0.4 * Math.abs(Math.sin(time * 6)) : 1;
    drawPlayer(c, at.sx, at.sy, CELL * 0.5, state.direction, time, stage.motion.running('sousto') ? Math.sin(Math.PI * stage.motion.t('sousto')) : 0, born);
    if (state.respawnTimer > 0 && !state.over) centerText(c, 'Připrav se', VIEW_W / 2, VIEW_H / 2, '800 26px Inter, system-ui, sans-serif', '#ffffff', 'rgba(0,0,0,0.7)');

    if (game.state.over || game.state.won) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.84);
      c.fillRect(0, 0, VIEW_W, VIEW_H);
      centerText(c, game.state.won ? 'Bludiště vysbíráno' : 'Prachoši tě dostali',
        VIEW_W / 2, VIEW_H / 2, '600 26px Inter, system-ui, sans-serif',
        game.state.won ? PLAYER_COLOR : herniPaleta.cervena);
    }
  };

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();

        let dir: Dir | null = null;
        if (input.pressed('left')) dir = 'left';
        else if (input.pressed('right')) dir = 'right';
        else if (input.pressed('up')) dir = 'up';
        else if (input.pressed('down')) dir = 'down';

        const before = game.state.score;
        const { state } = game;
        previous = { px: state.playerX, py: state.playerY, chasers: state.chasers.map((ch) => ({ x: ch.x, y: ch.y })) };
        const modes = state.chasers.map((ch) => ch.mode);
        const was = { lives: state.lives, level: state.level, fruit: state.fruit, power: state.powerDots.flat().filter(Boolean).length };
        const spot = toScreen(state.playerX, state.playerY);
        game.step(dir);
        if (state.score !== before) stage.motion.play('sousto', 0.16);
        state.chasers.forEach((chaser, i) => {
          if (modes[i] === 'navrat' || chaser.mode !== 'navrat') return;
          const at = toScreen(chaser.x, chaser.y);
          stage.juice.freeze(0.08);
          stage.juice.float(at.sx, at.sy - 12, `+${200 * 2 ** (state.eatenStreak - 1)}`, '#ffffff', 20);
          stage.particles.emit({ x: at.sx, y: at.sy, count: 26, color: CHASER_COLORS[chaser.kind], speed: 3, speedVariance: 2, life: 34, size: 7, gravity: 0, shape: 'kruh' });
        });
        if (was.fruit && !state.fruit && state.score - before >= 200) {
          stage.juice.float(spot.sx, spot.sy - 12, '+200', herniPaleta.ruzova, 20);
          stage.particles.emit({ x: spot.sx, y: spot.sy, count: 18, color: herniPaleta.ruzova, speed: 2.4, life: 30, size: 5, shape: 'ulomek' });
        }
        if (state.level === was.level && state.powerDots.flat().filter(Boolean).length < was.power) {
          stage.juice.flash('#818CF8', 0.25);
          stage.particles.emit({ x: spot.sx, y: spot.sy, count: 24, color: herniPaleta.zluta, speed: 4, life: 24, size: 5, gravity: 0, shape: 'jiskra', glow: true });
        }
        if (state.lives < was.lives) {
          ctx.audio.play('explode');
          stage.juice.shake(8, 0.4);
          stage.particles.emit({ x: spot.sx, y: spot.sy, count: 34, color: PLAYER_COLOR, speed: 3.4, speedVariance: 2, life: 46, size: 8, gravity: 0.12, shape: 'kruh' });
        }
        if (state.level > was.level) { ctx.audio.play('win'); stage.juice.flash('#ffffff', 0.4); }
        if (game.state.score !== before) {
          if (game.state.score - before >= 200) ctx.audio.play('levelUp');
          else if (game.state.score - before >= 50) ctx.audio.play('pickup');
          else ctx.audio.play('tick');
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.over || game.state.won) finish();
      },
      frozen: stage.juice.frozen,
      render(alpha, dt) { stage.frame(surface, dt, (c) => draw(c, alpha)); },
    },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );

  // Švih prstem je na mobilu rychlejší než kříž.
  const swipe = createSwipe(surface.canvas, (dir) => {
    // Stisk a hned puštění: vstup ho podrží právě jeden krok = jedna předvolba směru.
    input.setVirtual(dir, true);
    input.setVirtual(dir, false);
  }, { repeat: true });

  loop.start();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
    destroy() {
      loop.stop();
      swipe.destroy();
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
