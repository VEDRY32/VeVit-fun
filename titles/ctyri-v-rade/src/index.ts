/**
 * Čtyři v řadě — žeton padá s odrazem za deskou, počítač přemýšlí po kouskách.
 *
 * Tah platí v pravidlech hned; pád je jen obraz, takže nikdy nezdrží další
 * vhození.
 */

import {
  banner, createLoop, createStage, createSurface, ease, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createCtyriVRade, CTYRI_COLS, CTYRI_ROWS, type Difficulty } from '@vevit-games/rules/ctyri-v-rade';
import { manifest } from './manifest.js';
import { BX, BY, CELL, cellX, cellY, drawBack, drawDisc, drawFront, drawTable, glow, lane, START, VIEW } from './render.js';

const PLAYER_COLORS = [herniPaleta.zluta, herniPaleta.cervena] as const;
/** Symbol navíc k barvě pro colorblind režim. */
const PLAYER_GLYPHS = ['●', '◆'] as const;

/** Kroků logiky, které AI „přemýšlí", aby tah nepůsobil bezmyšlenkovitě. */
const AI_THINK_TICKS = 34;

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  a: ['Space', 'ArrowDown', 'Enter'],
  b: ['KeyZ'],
};

export const controlHints = [
  { action: 'pointer', label: 'Vhodit žeton', keys: 'klik / mezerník' },
  { action: 'left', label: 'Výběr sloupce', keys: '← →' },
  { action: 'b', label: 'Krok zpět', keys: 'Z' },
];

export const hintAnchor = 'vlevo-nahore' as const;

export const touchControls: TouchControls = {
  right: [
    { action: 'b', label: 'Zpět', icon: '↶' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na sloupec = vhodit žeton' },
];

/** Padající žeton: výška a rychlost v pixelech za krok. */
interface Fall { x: number; y: number; v: number; to: number; color: string; glyph: string; key: string }

const GRAVITY = 1.15;
const BOUNCE = 0.34;

/** Jeden krok pádu; vrátí sílu nárazu, nebo -1, když žeton už leží. */
function fallStep(f: Fall): number {
  f.v += GRAVITY;
  f.y += f.v;
  if (f.y < f.to) return 0;
  const hit = f.v;
  f.y = f.to;
  f.v = -f.v * BOUNCE;
  return hit < 4 ? -1 : hit;
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, { logicalWidth: VIEW, logicalHeight: VIEW, letterbox: ctx.theme.background });
  const { input } = ctx;
  const stage = createStage(ctx, VIEW, VIEW);
  const { motion } = stage;

  const versusComputer = ctx.mode !== 'dva-hraci';
  const difficulty = (versusComputer ? ctx.mode : 'stredni') as Difficulty;

  const game = createCtyriVRade(ctx.seed);
  let finished = false;
  /** Počet kroků smyčky — z něj se počítá délka partie pro server. */
  let playTicks = 0;
  let cursor = Math.floor(CTYRI_COLS / 2);
  let aiTimer = 0;
  let mind: Generator<void, number> | null = null;
  let endTimer = 0;
  let falls: Fall[] = [];

  const glyph = (player: number): string => (ctx.theme.colorblind ? PLAYER_GLYPHS[player - 1]! : '');
  const over = (): boolean => game.state.winner != null || game.state.draw;
  const myTurn = (): boolean => !over() && (!versusComputer || game.state.current === 1);

  const finish = (): void => {
    if (finished) return;
    finished = true;
    const humanWon = game.state.winner === 1;
    const durationMs = Math.round((playTicks * 1000) / 60);
    const score = game.state.winner === 1 ? 1 : 0;
    const stats = { tahy: game.state.moves };
    void ctx.scores.submit({ runId: null, mode: ctx.mode, score, durationMs, stats });
    ctx.emit({ type: humanWon || game.state.draw ? 'win' : 'gameover', score, durationMs, stats });
  };

  const dropAt = (col: number): void => {
    if (over()) return;
    const player = game.state.current;
    const row = game.drop(col);
    if (row < 0) {
      ctx.audio.play('error');
      motion.play('plny', 0.4);
      return;
    }
    ctx.audio.play('whoosh', 1.4);
    const key = `${col},${row}`;
    if (!ctx.theme.reducedMotion) falls.push({ x: cellX(col), y: START, v: 1, to: cellY(row), color: PLAYER_COLORS[player - 1]!, glyph: glyph(player), key });
    else ctx.audio.play('place');
    if (over()) endTimer = 105;
    else if (versusComputer && game.state.current === 2) { aiTimer = AI_THINK_TICKS; mind = game.aiThink(difficulty); }
  };

  const undo = (): void => {
    const times = versusComputer ? 2 : 1;
    if (game.state.moves < times) return;
    for (let k = 0; k < times; k++) {
      const last = game.state.lastMove!;
      const player = game.state.board[last.col]![last.row]!;
      game.undo();
      falls = falls.filter((f) => f.key !== `${last.col},${last.row}`);
      // Vrácený žeton vyletí ze sloupce ven.
      stage.particles.emit({ x: cellX(last.col), y: START, count: 8, color: PLAYER_COLORS[player - 1]!, speed: 2.2, life: 22, size: 4, shape: 'kruh' });
    }
    ctx.audio.play('slide');
  };

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    drawTable(c);
    const settled = falls.length === 0;
    let label: string, color: string = PLAYER_COLORS[s.current - 1]!;
    if (s.winner) {
      color = PLAYER_COLORS[s.winner - 1]!;
      label = versusComputer ? (s.winner === 1 ? 'Vyhrál jsi' : 'Vyhrál počítač') : `Vyhrál hráč ${s.winner}`;
    } else if (s.draw) { label = 'Remíza'; color = '#C9D3EC'; }
    else label = versusComputer ? (s.current === 1 ? 'Jsi na tahu' : 'Počítač přemýšlí…') : `Na tahu hráč ${s.current}`;
    c.font = '700 19px Inter, system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = color;
    c.fillText(label, VIEW / 2, 26);

    drawBack(c);
    const flying = new Set(falls.map((f) => f.key));
    const won = s.winner != null && settled;
    s.board.forEach((column, col) => column.forEach((v, row) => {
      if (!v || flying.has(`${col},${row}`)) return;
      const part = s.winningCells.some((w) => w.col === col && w.row === row);
      drawDisc(c, cellX(col), cellY(row), PLAYER_COLORS[v - 1]!, glyph(v), won && !part ? 0.45 : 1);
    }));
    for (const f of falls) drawDisc(c, f.x, Math.min(f.to, f.y + f.v * alpha), f.color, f.glyph);
    drawFront(c);

    if (myTurn()) {
      const x = motion.to('ukazatel', cellX(cursor), 22);
      const full = s.board[cursor]![CTYRI_ROWS - 1] !== 0;
      lane(c, x, color, full);
      const shake = motion.running('plny') ? Math.sin(motion.t('plny') * Math.PI * 6) * 7 : 0;
      drawDisc(c, x + shake, START - 4 + (ctx.theme.reducedMotion ? 0 : Math.sin(stage.time * 3) * 3), PLAYER_COLORS[s.current - 1]!, glyph(s.current), full ? 0.35 : 1);
    }
    if (won) {
      s.winningCells.forEach((w, k) => {
        const t = Math.max(0, Math.min(1, (105 - endTimer - k * 7) / 16));
        glow(c, w.col, w.row, '#FFFFFF', t * (0.75 + 0.25 * Math.sin(stage.time * 6 - k * 0.7)));
      });
    } else if (s.lastMove && settled) glow(c, s.lastMove.col, s.lastMove.row, PLAYER_COLORS[s.board[s.lastMove.col]![s.lastMove.row]! - 1]!, 0.35);
    stage.particles.render(c);
    if (over() && settled) banner(c, VIEW / 2, 74, label, '', ease.back(Math.max(0, Math.min(1, (65 - endTimer) / 18))), color);
  };

  const columnAt = (e: PointerEvent): number => {
    const col = Math.floor((surface.toLogical(e.clientX, e.clientY).x - BX) / CELL);
    return col >= 0 && col < CTYRI_COLS ? col : -1;
  };
  const onPointerMove = (e: PointerEvent): void => { const col = columnAt(e); if (col >= 0) cursor = col; };
  const onPointerUp = (e: PointerEvent): void => {
    const col = columnAt(e);
    if (col < 0) return;
    cursor = col;
    if (myTurn()) dropAt(col);
  };
  surface.canvas.addEventListener('pointermove', onPointerMove);
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const loop = createLoop(
    {
      update() {
        input.sample();
        stage.step();
        if (!finished) playTicks++;

        falls = falls.filter((f) => {
          const hit = fallStep(f);
          if (hit > 4) {
            ctx.audio.play('place', 0.8 + Math.min(0.5, hit / 40));
            if (hit > 16) stage.juice.shake(2.5, 0.14);
            stage.particles.emit({ x: f.x, y: f.to + CELL * 0.36, count: Math.min(9, Math.round(hit / 2)), color: f.color, speed: 1.2 + hit * 0.06, life: 18, size: 3, gravity: 0.15, angle: -Math.PI / 2, spread: 2.4 });
          }
          return hit >= 0;
        });

        if (over()) {
          if (falls.length || endTimer <= 0) return;
          if (endTimer === 104) {
            ctx.audio.play(game.state.draw ? 'tick' : !versusComputer || game.state.winner === 1 ? 'win' : 'lose');
            if (game.state.winner && (!versusComputer || game.state.winner === 1)) stage.celebrate();
          }
          if (--endTimer === 0) finish();
          return;
        }
        if (mind) {
          const r = mind.next();
          aiTimer--;
          if (r.done) {
            const col = r.value;
            if (aiTimer > 0) mind = (function* () { return col; })();
            else { mind = null; dropAt(col); }
          }
          return;
        }

        if (input.repeated('left')) cursor = Math.max(0, cursor - 1);
        if (input.repeated('right')) cursor = Math.min(CTYRI_COLS - 1, cursor + 1);
        if (input.pressed('a')) dropAt(cursor);
        if (input.pressed('b')) undo();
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
      surface.canvas.removeEventListener('pointermove', onPointerMove);
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

/** Ukázková partie: tahy jsou dané, obraz závisí jen na čase. */
const SHOW = [3, 3, 2, 4, 4, 2, 3, 5, 1, 0, 5, 3, 2, 2, 4, 5, 5, 1, 4];
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  drawTable(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / (CELL * CTYRI_COLS + 90), canvas.height / (CELL * CTYRI_ROWS + 110));
  c.save();
  c.translate(canvas.width / 2 - (VIEW / 2) * scale, canvas.height / 2 - (BY + CELL * CTYRI_ROWS / 2 - 12) * scale);
  c.scale(scale, scale);
  drawBack(c);
  const at = (t * 1.1 + 8) % (SHOW.length + 3);
  const heights = Array<number>(CTYRI_COLS).fill(0);
  SHOW.forEach((col, k) => {
    const row = heights[col]!++;
    if (k >= at) return;
    const to = cellY(row), p = Math.min(1, (at - k) / 0.75);
    drawDisc(c, cellX(col), START + (to - START) * ease.bounce(p), PLAYER_COLORS[k % 2]!, '');
  });
  drawFront(c);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
