/** Cihlobijec — pádlo se ovládá myší, dotykem i klávesnicí. */

import {
  createJuice, createLoop, createSurface, createParticles, createRng, paleta, shade, starsFor,
  type GameContext, type GameInstance, type GameModule, type Keymap, type ThemeContext, type TouchControls,
} from '@vevit-games/engine';
import {
  createCihlobijec, FIELD_W, FIELD_H, BRICK_W, BRICK_H, BRICK_TOP,
  type CihlobijecGame, type CihlobijecState,
} from '@vevit-games/rules/cihlobijec';
import { manifest } from './manifest.js';
import {
  brickColor, brickKey, createPainter, snapshot, POWERUP_COLORS, SOLID_COLOR, type Painter,
} from './render.js';

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  a: ['Space'],
};

export const controlHints = [
  { action: 'pointer', label: 'Pohyb pádla', keys: 'myš / prst' },
  { action: 'left', label: 'Pohyb pádla', keys: '← →' },
  { action: 'a', label: 'Vystřelit / laser', keys: 'mezerník' },
];

export const touchControls: TouchControls = { slider: 'Posouvej prstem tady' };

export const touchHints = [
  { action: 'pointer', keys: 'táhni', label: 'pod hrou = pádlo' },
  { action: 'pointer', keys: 'ťukni', label: 'vystřelit' },
];

const originalLayers = (state: CihlobijecState): Map<number, number> =>
  new Map(state.bricks.map((b) => [brickKey(b.col, b.row), b.hits]));

/** Ukázka je skutečná hra, kterou hraje jednoduchý automat. */
interface Attract { game: CihlobijecGame; painter: Painter; layers: Map<number, number>; t: number; ticks: number }
let attract: Attract | null = null;
const ATTRACT_THEME: ThemeContext = {
  accent: paleta.oranzova, background: paleta.noc, surface: paleta.pult, text: paleta.text, textMuted: paleta.textTlumeny,
  reducedMotion: false, colorblind: false, lowQuality: false,
};

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || t < attract.t || attract.game.state.over || attract.game.state.level !== 1) {
    const game = createCihlobijec('ukazka', 1);
    attract = { game, painter: attract?.painter ?? createPainter(), layers: originalLayers(game.state), t, ticks: 0 };
  }
  const a = attract;
  const steps = Math.min(5, Math.round((t - a.t) * 60));
  a.t = t;
  for (let i = 0; i < steps; i++) {
    const s = a.game.state;
    if (s.level !== 1 || s.over) break;
    const low = s.balls.reduce((x, y) => (y.y > x.y ? y : x));
    a.game.step(low.x + Math.sin(a.ticks++ * 0.02) * 28, true, true);
  }
  const { width, height } = canvas;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);
  const scale = Math.min(width / FIELD_W, height / FIELD_H);
  c.save();
  c.translate((width - FIELD_W * scale) / 2, (height - FIELD_H * scale) / 2);
  c.scale(scale, scale);
  c.beginPath();
  c.rect(0, 0, FIELD_W, FIELD_H);
  c.clip();
  a.painter.draw(c, a.game.state, ATTRACT_THEME, {
    previous: snapshot(a.game.state), alpha: 1, time: t, particles: null,
    original: a.layers, flashes: new Map(), trail: [], press: 0,
  });
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: FIELD_W, logicalHeight: FIELD_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  const game = createCihlobijec(ctx.seed, ctx.mode === 'kampan' ? ctx.startLevel ?? 0 : 0);
  let lastLevel = game.state.level;
  const particles = ctx.theme.lowQuality
    ? null
    : createParticles(createRng(`${ctx.seed}:castice`), 400);

  let finished = false;
  let lastScore = 0;
  const painter = createPainter();
  const juice = createJuice({ reducedMotion: ctx.theme.reducedMotion, lowQuality: ctx.theme.lowQuality });
  let previous = snapshot(game.state);
  let original = originalLayers(game.state);
  const flashes = new Map<number, number>();
  const trail: Array<{ x: number; y: number }> = [];
  let press = 0;
  let time = 0;
  // Cíl pádla drží ukazatel; klávesnice ho posouvá po krocích.
  let paddleTarget = FIELD_W / 2;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    if (game.state.won && ctx.mode === 'kampan') {
      ctx.emit({ type: 'level', index: game.state.level, stars: starsFor(3 - game.state.lives, 0, 1) });
    }
    ctx.audio.play(game.state.won ? 'win' : 'lose');
    const durationMs = Math.round((game.state.tick * 1000) / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      stats: { uroven: game.state.level + 1 },
    });
    ctx.emit({
      type: game.state.won ? 'win' : 'gameover',
      score: game.state.score,
      durationMs,
      stats: { uroven: game.state.level + 1 },
    });
  };

  /** Převede události z pravidel na zvuk, částice a otřes. */
  const react = (): void => {
    for (const e of game.state.events) {
      if (e.type === 'cihla') {
        const color = e.solid ? SOLID_COLOR : brickColor(e.layer, false);
        if (e.broken) {
          flashes.delete(brickKey(e.col, e.row));
          const x = (e.col + 0.5) * BRICK_W;
          const y = BRICK_TOP + (e.row + 0.5) * BRICK_H;
          particles?.emit({ x, y, count: 12, color, speed: 2.4, speedVariance: 1.4, life: 46, size: 9, gravity: 0.16, shape: 'ulomek' });
          particles?.emit({ x, y, count: 5, color: shade(color, -0.35), speed: 1.6, life: 38, size: 7, gravity: 0.16, shape: 'ulomek' });
          juice.float(x, y, '+50', '#FFFFFF', 13);
          juice.freeze(0.02);
          ctx.audio.play('hit');
        } else {
          flashes.set(brickKey(e.col, e.row), 1);
          ctx.audio.play('tick');
        }
        particles?.emit({ x: e.x, y: e.y, count: e.solid ? 7 : 5, color: e.solid ? '#FFE3B0' : shade(color, 0.4), speed: 3, life: 14, size: 4, gravity: 0.05, shape: 'jiskra', glow: true });
      } else if (e.type === 'padlo') {
        press = 1;
        ctx.audio.play('click');
        particles?.emit({ x: e.x, y: e.y, count: 5, color: ctx.theme.accent, speed: 2.2, life: 14, size: 4, angle: -Math.PI / 2, spread: 2, shape: 'jiskra', glow: true });
      } else if (e.type === 'stena') {
        particles?.emit({ x: e.x, y: e.y, count: 3, color: '#9FB2E8', speed: 1.6, life: 10, size: 3, gravity: 0, shape: 'jiskra', glow: true });
      } else if (e.type === 'vylepseni') {
        ctx.audio.play('pickup');
        particles?.emit({ x: e.x, y: e.y, count: 18, color: POWERUP_COLORS[e.kind], speed: 3, life: 26, size: 5, gravity: 0.02, shape: 'kruh', glow: true });
      } else {
        ctx.audio.play('error');
        juice.shake(8, 0.3);
        juice.freeze(0.08);
      }
    }
  };

  const onPointerMove = (e: PointerEvent): void => {
    paddleTarget = surface.toLogical(e.clientX, e.clientY).x;
  };
  const onPointerDown = (e: PointerEvent): void => {
    paddleTarget = surface.toLogical(e.clientX, e.clientY).x;
    input.setVirtual('a', true);
  };
  const onPointerUp = (): void => input.setVirtual('a', false);

  surface.canvas.addEventListener('pointermove', onPointerMove);
  surface.canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointerup', onPointerUp);

  const loop = createLoop(
    {
      update() {
        if (finished) return;
        input.sample();

        if (input.held('left')) paddleTarget -= 9;
        if (input.held('right')) paddleTarget += 9;

        const action = input.pressed('a');
        previous = snapshot(game.state);
        const levelBefore = game.state.level;
        game.step(paddleTarget, action, input.held('a'));
        react();
        particles?.update();
        press = Math.max(0, press - 0.12);
        for (const [key, value] of flashes) {
          if (value <= 0.12) flashes.delete(key);
          else flashes.set(key, value - 0.12);
        }
        if (game.state.level !== levelBefore) {
          original = originalLayers(game.state);
          flashes.clear();
        }
        const lead = game.state.balls[0];
        if (!lead || lead.stuck) trail.length = 0;
        else trail.push({ x: lead.x, y: lead.y });
        if (trail.length > 9) trail.shift();
        if (ctx.mode === 'kampan' && game.state.level !== lastLevel) {
          ctx.emit({ type: 'level', index: lastLevel, stars: starsFor(3 - game.state.lives, 0, 1) });
          lastLevel = game.state.level;
        }

        if (game.state.score !== lastScore) {
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.over || game.state.won) finish();
      },
      frozen: juice.frozen,
      render(alpha, dt) {
        time += dt;
        juice.update(dt);
        surface.begin();
        const c = surface.ctx;
        c.save();
        juice.apply(c);
        painter.draw(c, game.state, ctx.theme, {
          previous, alpha: finished ? 1 : alpha, time, particles, original, flashes, trail, press,
        });
        c.restore();
        juice.drawOverlay(c, FIELD_W, FIELD_H);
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
      surface.canvas.removeEventListener('pointermove', onPointerMove);
      surface.canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
