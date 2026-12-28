/** Odpal — čistá geometrie, barva podle strany. */

import {
  paleta, herniPaleta,
  createLoop, createSurface, createStage, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createOdpal, FIELD_W, FIELD_H, WIN_SCORE,
  type Side, type OdpalMode, type Difficulty,
} from '@vevit-games/rules/odpal';
import { manifest } from './manifest.js';
import { drawBall, drawCourt, drawPaddle } from './render.js';

/** Každá strana má vlastní barvu — ve čtyřech je to jediné rozlišení. */
const SIDE_COLORS: Record<Side, string> = {
  vlevo: paleta.zelena,
  vpravo: herniPaleta.cervena,
  nahore: herniPaleta.indigo,
  dole: herniPaleta.zluta,
};

export { manifest };

export const keymap: Partial<Keymap> = {
  // Hráč 1 (vlevo)
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  // Hráč 2 (vpravo)
  y: ['KeyW'],
  b: ['KeyS'],
  // Hráči 3 a 4 (nahoře a dole) ve čtyřhře
  l: ['KeyA'],
  r: ['KeyD'],
  x: ['KeyJ'],
  a: ['KeyL'],
};

export const controlHints = [
  { action: 'up', label: 'Levá pálka', keys: '↑ ↓' },
  { action: 'y', label: 'Pravá pálka', keys: 'W S' },
];

/** Pravou pálku drží druhý hráč jen v režimu pro dva; jinde ji hraje počítač. */
export const touchControls = (mode: string): TouchControls => (mode === 'dva-hraci'
  ? { left: { dirs: ['up', 'down'] }, right: { dirs: ['up', 'down'], actions: { up: 'y', down: 'b' } } }
  : { right: { dirs: ['up', 'down'] } });

export const touchHints = [
  { action: 'pointer', keys: 'táhni po ploše', label: 'pálka jede za prstem' },
];

function modeConfig(mode: string): { odpal: OdpalMode; difficulty: Difficulty } {
  if (mode === 'dva-hraci') return { odpal: 'dva-hraci', difficulty: 'stredni' };
  if (mode === 'ctyri') return { odpal: 'ctyri', difficulty: 'stredni' };
  return { odpal: 'proti-pocitaci', difficulty: mode as Difficulty };
}

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);

  const scale = Math.max(width / FIELD_W, height / FIELD_H);
  c.save();
  c.translate((width - FIELD_W * scale) / 2, (height - FIELD_H * scale) / 2);
  c.scale(scale, scale);
  drawCourt(c, SIDE_COLORS.vlevo, SIDE_COLORS.vpravo, false);
  const at = (time: number): { x: number; y: number } => {
    const cycle = (((time * 0.9) % 2) + 2) % 2;
    return { x: 80 + (cycle < 1 ? cycle : 2 - cycle) * (FIELD_W - 160), y: FIELD_H / 2 + Math.sin(time * 0.9 * Math.PI * 0.5) * 105 };
  };
  const ball = at(t);
  const cycle = (((t * 0.9) % 2) + 2) % 2;
  const meet = (turn: number): number => at(turn / 0.9).y;
  const round = Math.floor(t * 0.9);
  const next = round + 1;
  const k = t * 0.9 - round;
  const slide = k * k * (3 - 2 * k);
  // Pálka, od které míček letí, se přesouvá k místu dalšího dopadu.
  const left = round % 2 === 0 ? meet(round) + (meet(round + 2) - meet(round)) * slide * 0.5 : meet(next - 2) + (meet(next) - meet(next - 2)) * (0.5 + slide * 0.5);
  const rightY = round % 2 === 0 ? meet(next - 2) + (meet(next) - meet(next - 2)) * (0.5 + slide * 0.5) : meet(round) + (meet(round + 2) - meet(round)) * slide * 0.5;
  const flash = Math.max(0, 1 - k * 6);
  drawPaddle(c, 60, left - 38, 12, 76, SIDE_COLORS.vlevo, cycle < 1 ? flash : 0, { x: -1, y: 0 });
  drawPaddle(c, FIELD_W - 72, rightY - 38, 12, 76, SIDE_COLORS.vpravo, cycle >= 1 ? flash : 0, { x: 1, y: 0 });
  drawBall(c, ball.x, ball.y, 0, 6, 0, t * 8, Array.from({ length: 9 }, (_, i) => at(t - (9 - i) * 0.018)), SIDE_COLORS[cycle < 1 ? 'vlevo' : 'vpravo']);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: FIELD_W, logicalHeight: FIELD_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;
  const config = modeConfig(ctx.mode);

  let game = createOdpal(ctx.seed, config.odpal, config.difficulty);
  let finished = false;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    const playerWon = game.state.winner === 'vlevo';
    ctx.audio.play(playerWon ? 'win' : 'lose');
    if (playerWon || config.odpal !== 'proti-pocitaci') stage.celebrate();
    const score = game.state.paddles.find((p) => p.side === 'vlevo')?.score ?? 0;
    const durationMs = Math.round((game.state.tick * 1000) / 60);
    void ctx.scores.submit({ runId: null, mode: ctx.mode, score, durationMs });
    ctx.emit({
      type: playerWon ? 'win' : 'gameover',
      score,
      durationMs,
    });
  };

  const stage = createStage(ctx, FIELD_W, FIELD_H);
  const trail: { x: number; y: number }[] = [];
  let ballColor: string = SIDE_COLORS.vlevo;
  let turn = 0;
  const PUSH: Record<Side, { x: number; y: number }> = { vlevo: { x: -1, y: 0 }, vpravo: { x: 1, y: 0 }, nahore: { x: 0, y: -1 }, dole: { x: 0, y: 1 } };

  const draw = (c: CanvasRenderingContext2D, alpha: number, dt: number): void => {
    const { state } = game;
    drawCourt(c, SIDE_COLORS.vlevo, SIDE_COLORS.vpravo, config.odpal === 'ctyri');
    c.textBaseline = 'middle';
    c.textAlign = 'center';
    for (const paddle of state.paddles) {
      const pop = stage.motion.running(`bod${paddle.side}`) ? 1 + 0.45 * Math.sin(Math.PI * stage.motion.t(`bod${paddle.side}`)) : 1;
      const spots: Record<Side, [number, number]> = config.odpal === 'ctyri'
        ? { vlevo: [80, FIELD_H / 2], vpravo: [FIELD_W - 80, FIELD_H / 2], nahore: [FIELD_W / 2, 74], dole: [FIELD_W / 2, FIELD_H - 74] }
        : { vlevo: [FIELD_W / 2 - 56, 48], vpravo: [FIELD_W / 2 + 56, 48], nahore: [0, 0], dole: [0, 0] };
      const [x, y] = spots[paddle.side];
      c.font = `800 ${Math.round((config.odpal === 'ctyri' ? 30 : 46) * pop)}px Inter, system-ui, sans-serif`;
      c.fillStyle = withAlpha(SIDE_COLORS[paddle.side], 0.8);
      c.fillText(String(paddle.score), x, y);
    }

    const back = 1 - alpha;
    for (const paddle of state.paddles) {
      const rect = game.paddleRect(paddle);
      const vertical = paddle.side === 'vlevo' || paddle.side === 'vpravo';
      const shift = paddle.velocity * back;
      const hit = stage.motion.running(`uder${paddle.side}`) ? 1 - stage.motion.t(`uder${paddle.side}`) : 0;
      drawPaddle(c, rect.x - (vertical ? 0 : shift), rect.y - (vertical ? shift : 0), rect.w, rect.h, SIDE_COLORS[paddle.side], hit, PUSH[paddle.side]);
    }

    stage.particles.render(c, alpha);
    const waiting = state.serveTimer > 0;
    turn += (state.spin * 900 + 4) * dt;
    if (!waiting) {
      drawBall(c, state.ballX - state.vx * back, state.ballY - state.vy * back, Math.atan2(state.vy, state.vx), Math.hypot(state.vx, state.vy), state.spin, turn, trail, ballColor);
    } else if (!state.over) {
      // Míček před podáním naskočí a prstenec odměřuje čekání.
      const k = Math.min(1, state.serveTimer / 50);
      c.strokeStyle = withAlpha('#ffffff', 0.7);
      c.lineWidth = 3;
      c.beginPath();
      c.arc(FIELD_W / 2, FIELD_H / 2, 20, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - k));
      c.stroke();
      drawBall(c, FIELD_W / 2, FIELD_H / 2, 0, 0, 0, 0, [], '#ffffff');
    }
    if (state.rallies >= 5 && !waiting) {
      centerText(c, `${state.rallies} úderů`, FIELD_W / 2, FIELD_H - 26, '700 14px Inter, system-ui, sans-serif', withAlpha('#ffffff', 0.6));
    }

    if (game.state.over) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.84);
      c.fillRect(0, 0, FIELD_W, FIELD_H);
      const winner = game.state.winner!;
      const label = config.odpal === 'proti-pocitaci'
        ? (winner === 'vlevo' ? 'Vyhrál jsi' : 'Vyhrál počítač')
        : `Vyhrála strana ${winner}`;
      centerText(c, label, FIELD_W / 2, FIELD_H / 2 - 14,
        '600 30px Inter, system-ui, sans-serif', SIDE_COLORS[winner]);
      centerText(c, `Hraje se do ${WIN_SCORE} bodů`, FIELD_W / 2, FIELD_H / 2 + 22,
        '500 14px Inter, system-ui, sans-serif', ctx.theme.textMuted);
    }
  };

  const gap = (paddle: (typeof game.state.paddles)[number]): number => {
    const r = game.paddleRect(paddle);
    return Math.hypot(r.x + r.w / 2 - game.state.ballX, r.y + r.h / 2 - game.state.ballY);
  };

  /** Kam má levá pálka dojet za myší nebo prstem; pohyb počítají pravidla. */
  let pointerTarget: number | null = null;
  /** Totéž pro pravou pálku, když ji drží druhý hráč. */
  let pointerTarget2: number | null = null;

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();

        const inputs: Partial<Record<Side, number>> = {
          vlevo: (input.held('down') ? 1 : 0) - (input.held('up') ? 1 : 0),
          vpravo: (input.held('b') ? 1 : 0) - (input.held('y') ? 1 : 0),
        };
        if (config.odpal === 'ctyri') {
          inputs.nahore = (input.held('r') ? 1 : 0) - (input.held('l') ? 1 : 0);
          inputs.dole = (input.held('a') ? 1 : 0) - (input.held('x') ? 1 : 0);
        }

        const beforeScores = game.state.paddles.map((p) => p.score).join(',');
        const beforeRallies = game.state.rallies;
        const beforePoints = game.state.paddles.map((p) => p.score);
        const beforeVy = game.state.vy;
        const ballAt = { x: game.state.ballX, y: game.state.ballY };
        // Klávesnice má přednost; po jejím použití se čeká na nový pohyb ukazatele.
        if (inputs.vlevo) pointerTarget = null;
        if (inputs.vpravo) pointerTarget2 = null;
        game.step(inputs, {
          ...(pointerTarget == null ? {} : { vlevo: pointerTarget }),
          ...(pointerTarget2 == null ? {} : { vpravo: pointerTarget2 }),
        });

        const { state } = game;
        if (state.serveTimer > 0) trail.length = 0;
        else {
          trail.push(ballAt);
          if (trail.length > 12) trail.shift();
        }
        if (state.rallies > beforeRallies) {
          const fast = Math.hypot(state.vx, state.vy) / 12;
          ctx.audio.play('bounce', 0.8 + fast * 0.6);
          const near = state.paddles.reduce((a, b) => (gap(a) < gap(b) ? a : b));
          ballColor = SIDE_COLORS[near.side];
          stage.motion.play(`uder${near.side}`, 0.2);
          stage.particles.emit({ x: state.ballX, y: state.ballY, count: 8 + Math.round(fast * 12), color: ballColor, speed: 2 + fast * 3, speedVariance: 1.5, life: 20, size: 5, gravity: 0, shape: 'jiskra', glow: true, angle: Math.atan2(state.vy, state.vx), spread: 1.6 });
          if (fast > 0.8) stage.juice.shake(2.5, 0.12);
        } else if (config.odpal !== 'ctyri' && state.serveTimer === 0 && Math.sign(state.vy) !== Math.sign(beforeVy) && (state.ballY < 20 || state.ballY > FIELD_H - 20)) {
          ctx.audio.play('tick', 0.6);
          stage.particles.emit({ x: state.ballX, y: state.ballY, count: 5, color: '#ffffff', speed: 1.6, life: 16, size: 4, gravity: 0, shape: 'jiskra' });
        }
        state.paddles.forEach((p, i) => { if (p.score > beforePoints[i]!) stage.motion.play(`bod${p.side}`, 0.5); });
        if (game.state.paddles.map((p) => p.score).join(',') !== beforeScores) {
          ctx.audio.play('error');
          stage.juice.shake(6, 0.28);
          stage.particles.emit({ x: Math.max(6, Math.min(FIELD_W - 6, ballAt.x)), y: Math.max(6, Math.min(FIELD_H - 6, ballAt.y)), count: 30, color: ballColor, speed: 4, speedVariance: 2.5, life: 34, size: 6, gravity: 0, shape: 'jiskra', glow: true });
          ctx.emit({
            type: 'score',
            value: game.state.paddles.find((p) => p.side === 'vlevo')?.score ?? 0,
          });
        }
        if (game.state.over) finish();
      },
      frozen: stage.juice.frozen,
      render(alpha, dt) { stage.frame(surface, dt, (c) => draw(c, finished ? 1 : alpha, dt)); },
    },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );

  // Ve dvou má každý svou půlku plochy. Kdo hraje sám, může prstem táhnout
  // kdekoli, aby si pálku nezakrýval; myš řídí pálku jen na levé půlce.
  const onPointerMove = (e: PointerEvent): void => {
    const local = surface.toLogical(e.clientX, e.clientY);
    const right = local.x > FIELD_W / 2;
    if (right && config.odpal === 'dva-hraci') { pointerTarget2 = local.y; return; }
    if (right && e.pointerType !== 'touch') return;
    pointerTarget = local.y;
  };
  surface.canvas.addEventListener('pointermove', onPointerMove);
  surface.canvas.addEventListener('pointerdown', onPointerMove);

  loop.start();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
    destroy() {
      loop.stop();
      surface.canvas.removeEventListener('pointermove', onPointerMove);
      surface.canvas.removeEventListener('pointerdown', onPointerMove);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
