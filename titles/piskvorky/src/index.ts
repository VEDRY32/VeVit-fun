/**
 * Piškvorky — čtverečkovaný papír, křížky a kolečka „kreslené" propiskou.
 *
 * Plocha je neomezená, takže se pohled posouvá za hrou. Ručně kreslený
 * dojem dělá jemné, ale deterministické rozkmitání tahů: stejná pozice
 * vypadá při každém vykreslení stejně.
 */

import {
  createLoop, createStage, createSurface,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createPiskvorky, type Difficulty, type Mark } from '@vevit-games/rules/piskvorky';
import { manifest } from './manifest.js';
import { CELL, drawGrid, drawHeading, drawMark, drawPaper, HEADER, highlight, INK, PAPER, strike, VIEW_H, VIEW_W } from './render.js';

/** Kroků, po které AI „přemýšlí" — bez pauzy by tah působil strojově. */
const AI_THINK_TICKS = 26;

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  a: ['Space', 'Enter'],
  b: ['KeyZ'],
};

export const controlHints = [
  { action: 'pointer', label: 'Napsat značku', keys: 'klik / mezerník' },
  { action: 'pointer', label: 'Posunout papír', keys: 'táhni / šipky' },
  { action: 'b', label: 'Krok zpět', keys: 'Z' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'b', label: 'Zpět', icon: '↶' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na pole = značka' },
  { action: 'pointer', keys: 'táhni', label: 'posune papír' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;

  drawPaper(c, width, height);
  const cell = Math.min(width / 9, height / 6);
  drawGrid(c, 0, 0, cell, 0, width, height);

  // Partie se postupně zapisuje a pak začíná znovu.
  const sequence: [number, number, Mark][] = [
    [2, 2, 'x'], [3, 1, 'o'], [3, 2, 'x'], [4, 1, 'o'],
    [4, 2, 'x'], [5, 1, 'o'], [5, 2, 'x'], [2, 1, 'o'], [6, 2, 'x'],
  ];
  const shown = (t * 1.4 + 3) % (sequence.length + 3);

  for (let i = 0; i < Math.min(Math.ceil(shown), sequence.length); i++) {
    const [gx, gy, mark] = sequence[i]!;
    drawMark(c, mark, (gx + 0.5) * cell, (gy + 0.5) * cell, cell, gx, gy, Math.min(1, (shown - i) * 2.4));
  }
  const done = Math.min(1, (shown - sequence.length) * 1.2);
  if (done > 0) {
    c.save(); c.scale(cell / CELL, cell / CELL);
    strike(c, 2.5 * CELL, 2.5 * CELL, 6.5 * CELL, 2.5 * CELL, 'x', done);
    c.restore();
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: PAPER,
  });
  const { input } = ctx;

  const versusComputer = ctx.mode !== 'dva-hraci';
  const difficulty = (versusComputer ? ctx.mode : 'stredni') as Difficulty;

  const game = createPiskvorky(ctx.seed);
  const stage = createStage(ctx, VIEW_W, VIEW_H);
  const { motion } = stage;
  /** Kam se pohled posouvá; `cameraX/Y` k tomu plynule dojíždí. */
  let goalX = 0;
  let goalY = 0;
  let endTimer = 0;
  let hover: { x: number; y: number } | null = null;
  let finished = false;
  /** Počet kroků smyčky — z něj se počítá délka partie pro server. */
  let playTicks = 0;
  let aiTimer = 0;
  // Střed pohledu v herních souřadnicích.
  let cameraX = 0;
  let cameraY = 0;
  let cursorX = 0;
  let cursorY = 0;
  let showCursor = false;

  const boardTop = HEADER;
  const boardH = VIEW_H - HEADER;

  const toScreen = (gx: number, gy: number): { x: number; y: number } => ({
    x: VIEW_W / 2 + (gx - cameraX) * CELL,
    y: boardTop + boardH / 2 + (gy - cameraY) * CELL,
  });

  const toGrid = (sx: number, sy: number): { x: number; y: number } => ({
    x: Math.round((sx - VIEW_W / 2) / CELL + cameraX),
    y: Math.round((sy - boardTop - boardH / 2) / CELL + cameraY),
  });

  const finish = (): void => {
    if (finished) return;
    finished = true;
    const playerWon = game.state.winner === 'x';
    const durationMs = Math.round((playTicks * 1000) / 60);
    const stats = { tahy: game.state.moves.length };
    void ctx.scores.submit({ runId: null, mode: ctx.mode, score: game.state.moves.length, durationMs, stats });
    ctx.emit({
      type: playerWon || game.state.draw ? 'win' : 'gameover',
      score: game.state.moves.length,
      durationMs,
      stats,
    });
  };

  const place = (gx: number, gy: number): void => {
    if (aiTimer > 0 || game.state.winner || game.state.draw) return;
    if (!game.place(gx, gy)) {
      ctx.audio.play('error');
      return;
    }
    // Čím víc je na papíře, tím drobnější rozdíl v tónu; jinak zní pero stejně.
    ctx.audio.play('slide', 1.5 + (game.state.moves.length % 3) * 0.08);
    motion.play(`tah${game.state.moves.length - 1}`, 0.26);
    showCursor = showCursor && !(versusComputer && game.state.current === 'x');

    // Pohled jde za posledním tahem, ale jen když se blíží k okraji.
    const margin = CELL * 2.5, halfW = VIEW_W / 2 - margin, halfH = boardH / 2 - margin;
    goalX = Math.max(gx - halfW / CELL, Math.min(gx + halfW / CELL, goalX));
    goalY = Math.max(gy - halfH / CELL, Math.min(gy + halfH / CELL, goalY));

    if (game.state.winner || game.state.draw) {
      endTimer = 110;
      motion.play('cara', 0.6, 0.45);
      const line = game.state.winningLine;
      if (line.length) {
        goalX += Math.max(-4, Math.min(4, (line[0]!.x + line[line.length - 1]!.x) / 2 - goalX));
        goalY += Math.max(-4, Math.min(4, (line[0]!.y + line[line.length - 1]!.y) / 2 - goalY));
      }
    } else if (versusComputer && game.state.current === 'o') aiTimer = AI_THINK_TICKS;
  };

  const draw = (c: CanvasRenderingContext2D): void => {
    const s = game.state;
    drawPaper(c, VIEW_W, VIEW_H);
    c.save();
    c.beginPath(); c.rect(0, boardTop, VIEW_W, boardH); c.clip();
    // `toScreen` vrací střed pole, čáry leží o půl čtverečku vedle.
    const zero = toScreen(0, 0);
    drawGrid(c, zero.x + CELL / 2, zero.y + CELL / 2, CELL, boardTop, VIEW_W, VIEW_H);

    const last = s.moves[s.moves.length - 1];
    if (last) { const { x, y } = toScreen(last.x, last.y); highlight(c, x, y, last.mark === 'x' ? '#A9C4FF' : '#FFC2A8', 0.6); }
    const winning = s.winner ? s.winningLine : [];
    winning.forEach((w, k) => {
      const { x, y } = toScreen(w.x, w.y);
      highlight(c, x, y, '#FFE45C', 0.75 * Math.max(0, Math.min(1, (106 - endTimer - k * 5) / 14)));
    });

    s.moves.forEach((move, k) => {
      const { x, y } = toScreen(move.x, move.y);
      if (x < -CELL || x > VIEW_W + CELL || y < boardTop - CELL || y > VIEW_H + CELL) return;
      drawMark(c, move.mark, x, y, CELL, move.x, move.y, motion.t(`tah${k}`));
    });

    if (winning.length >= 2) {
      const a = toScreen(winning[0]!.x, winning[0]!.y), b = toScreen(winning[winning.length - 1]!.x, winning[winning.length - 1]!.y);
      strike(c, a.x, a.y, b.x, b.y, s.winner!, motion.t('cara'));
    }

    if (human()) {
      const aim = showCursor ? { x: cursorX, y: cursorY } : hover;
      if (aim && !game.markAt(aim.x, aim.y)) {
        const { x, y } = toScreen(aim.x, aim.y);
        highlight(c, x, y, '#CBE8C2', 0.55);
        drawMark(c, s.current, x, y, CELL, aim.x, aim.y, 1, 0.28);
      }
      if (showCursor) {
        const { x, y } = toScreen(cursorX, cursorY);
        c.strokeStyle = INK[s.current]; c.lineWidth = 2; c.strokeRect(x - CELL / 2, y - CELL / 2, CELL, CELL);
      }
    }
    stage.particles.render(c);
    c.restore();

    let text: string, color: string = INK[s.winner ?? s.current];
    if (s.winner) text = versusComputer ? (s.winner === 'x' ? 'Vyhrál jsi' : 'Vyhrál počítač') : `Vyhrál ${s.winner === 'x' ? 'křížek' : 'kolečko'}`;
    else if (s.draw) { text = 'Remíza'; color = '#6B6452'; }
    else text = aiTimer > 0 ? 'Počítač přemýšlí…' : versusComputer ? 'Jsi na tahu (křížek)' : s.current === 'x' ? 'Křížek je na tahu' : 'Kolečko je na tahu';
    drawHeading(c, text, color, `tah ${s.moves.length}`);

    if (s.moves.length === 0) {
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '600 15px Inter, system-ui, sans-serif'; c.fillStyle = '#5B6E9C';
      c.fillText('Ťukni kamkoliv a začni. Vyhrává pět v řadě.', VIEW_W / 2, boardTop + boardH / 2 + CELL * 2.5);
    }
  };

  const human = (): boolean => !game.state.winner && !game.state.draw && aiTimer === 0 && (!versusComputer || game.state.current === 'x');

  /** Stisk na papíře: krátké ťuknutí píše, tažení posouvá. */
  let grab: { id: number; x: number; y: number; camX: number; camY: number; moved: boolean } | null = null;
  const local = (e: PointerEvent): { x: number; y: number } => surface.toLogical(e.clientX, e.clientY);
  const onPointerDown = (e: PointerEvent): void => {
    const p = local(e);
    if (grab || p.y < boardTop) return;
    grab = { id: e.pointerId, x: p.x, y: p.y, camX: goalX, camY: goalY, moved: false };
  };
  const onPointerMove = (e: PointerEvent): void => {
    const p = local(e);
    if (e.pointerType === 'mouse') hover = p.y > boardTop ? toGrid(p.x, p.y) : null;
    showCursor = false;
    if (!grab || grab.id !== e.pointerId) return;
    if (Math.hypot(p.x - grab.x, p.y - grab.y) > 14) grab.moved = true;
    if (!grab.moved) return;
    goalX = grab.camX - (p.x - grab.x) / CELL;
    goalY = grab.camY - (p.y - grab.y) / CELL;
    // Od rozehrané partie nejde odjet do prázdna.
    const xs = [0, ...game.state.moves.map((m) => m.x)], ys = [0, ...game.state.moves.map((m) => m.y)];
    goalX = Math.max(Math.min(...xs) - 8, Math.min(Math.max(...xs) + 8, goalX));
    goalY = Math.max(Math.min(...ys) - 7, Math.min(Math.max(...ys) + 7, goalY));
    cameraX = goalX; cameraY = goalY;
    hover = null;
  };
  const onPointerUp = (e: PointerEvent): void => {
    if (!grab || grab.id !== e.pointerId) return;
    const { moved } = grab;
    grab = null;
    if (moved || !human()) return;
    const p = local(e);
    const cell = toGrid(p.x, p.y);
    cursorX = cell.x;
    cursorY = cell.y;
    place(cell.x, cell.y);
  };
  const onPointerCancel = (): void => { grab = null; };
  surface.canvas.addEventListener('pointerdown', onPointerDown);
  surface.canvas.addEventListener('pointermove', onPointerMove);
  surface.canvas.addEventListener('pointerup', onPointerUp);
  surface.canvas.addEventListener('pointercancel', onPointerCancel);

  const loop = createLoop(
    {
      update() {
        input.sample();
        stage.step();
        if (!finished) playTicks++;
        const glide = ctx.theme.reducedMotion ? 1 : 0.16;
        cameraX += (goalX - cameraX) * glide;
        cameraY += (goalY - cameraY) * glide;

        if (aiTimer > 0) {
          if (--aiTimer === 0) {
            const move = game.aiMove(difficulty);
            if (move) place(move.x, move.y);
          }
          return;
        }
        if (game.state.winner || game.state.draw) {
          if (endTimer <= 0) return;
          const won = game.state.winner === 'x' || (!versusComputer && !game.state.draw);
          if (endTimer === 82) {
            ctx.audio.play(game.state.draw ? 'tick' : won ? 'win' : 'lose');
            if (won) stage.celebrate();
          }
          if (--endTimer === 0) finish();
          return;
        }

        if (input.repeated('left')) { cursorX--; showCursor = true; }
        if (input.repeated('right')) { cursorX++; showCursor = true; }
        if (input.repeated('up')) { cursorY--; showCursor = true; }
        if (input.repeated('down')) { cursorY++; showCursor = true; }
        if (input.pressed('a')) place(cursorX, cursorY);
        if (input.pressed('b')) {
          const times = versusComputer ? 2 : 1;
          if (game.state.moves.length >= times) {
            for (let k = 0; k < times; k++) game.undo();
            ctx.audio.play('tick');
          }
        }

        if (!showCursor) return;
        // Pohled dojíždí za kurzorem, aby kurzor nikdy neutekl z obrazu.
        const edgeX = (VIEW_W / 2) / CELL - 2, edgeY = (boardH / 2) / CELL - 2;
        goalX = Math.max(cursorX - edgeX, Math.min(cursorX + edgeX, goalX));
        goalY = Math.max(cursorY - edgeY, Math.min(cursorY + edgeY, goalY));
      },
      frozen: stage.juice.frozen,
      render(_alpha, dt) { stage.frame(surface, dt, draw); },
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
      surface.canvas.removeEventListener('pointerdown', onPointerDown);
      surface.canvas.removeEventListener('pointermove', onPointerMove);
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.canvas.removeEventListener('pointercancel', onPointerCancel);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
