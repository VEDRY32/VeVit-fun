/** Reversi — klik na zvýrazněné pole položí kámen. */

import {
  mountCanvasGame, drawHeader, paleta, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { aiMove, count, flips, gameOver, initial, legalMoves, play, type Level, type ReversiState } from '@vevit-games/rules/reversi';
import { manifest } from './manifest.js';

export { manifest };

const VW = 520;
const VH = 580;
const BOARD = 480;
const BX = 20;
const BY = 70;
const CELL = BOARD / 8;

export const controlHints = [{ action: 'pointer', label: 'Položit kámen', keys: 'klik / tap' }];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na zvýrazněné pole' },
];

function drawBoard(c: CanvasRenderingContext2D, s: ReversiState, hints: number[], last: number, flipping: Map<number, number>): void {
  c.fillStyle = '#166534';
  c.beginPath();
  c.roundRect(BX - 6, BY - 6, BOARD + 12, BOARD + 12, 12);
  c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.35)';
  c.lineWidth = 1.5;
  for (let k = 0; k <= 8; k++) {
    c.beginPath();
    c.moveTo(BX + k * CELL, BY); c.lineTo(BX + k * CELL, BY + BOARD);
    c.moveTo(BX, BY + k * CELL); c.lineTo(BX + BOARD, BY + k * CELL);
    c.stroke();
  }
  for (const [dx, dy] of [[2, 2], [6, 2], [2, 6], [6, 6]]) {
    c.fillStyle = 'rgba(0,0,0,0.4)';
    c.beginPath();
    c.arc(BX + dx! * CELL, BY + dy! * CELL, 4, 0, Math.PI * 2);
    c.fill();
  }
  s.board.forEach((v, i) => {
    const cx = BX + (i % 8 + 0.5) * CELL, cy = BY + (Math.floor(i / 8) + 0.5) * CELL;
    if (v === 0) {
      if (hints.includes(i)) {
        c.fillStyle = 'rgba(255,255,255,0.18)';
        c.beginPath();
        c.arc(cx, cy, CELL * 0.14, 0, Math.PI * 2);
        c.fill();
      }
      return;
    }
    // Otáčení: kámen se na chvíli zúží jako mince.
    const f = flipping.get(i) ?? 0;
    const sx = f > 0 ? Math.abs(Math.cos((1 - f) * Math.PI)) : 1;
    const shown = f > 0.5 ? (v === 1 ? 2 : 1) : v;
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath();
    c.ellipse(cx + 2, cy + 3, CELL * 0.4 * sx, CELL * 0.4, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = shown === 1 ? '#111827' : '#F3F4F6';
    c.beginPath();
    c.ellipse(cx, cy, CELL * 0.4 * sx, CELL * 0.4, 0, 0, Math.PI * 2);
    c.fill();
    if (i === last) {
      c.fillStyle = '#F43F5E';
      c.beginPath();
      c.arc(cx, cy, 4, 0, Math.PI * 2);
      c.fill();
    }
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const twoPlayers = ctx.mode === 'dva';
    const level = (['lehka', 'stredni', 'tezka'].includes(ctx.mode) ? ctx.mode : 'stredni') as Level;
    let s = initial();
    let last = -1;
    let wait = 0;
    const flipping = new Map<number, number>();
    const doMove = (i: number): void => {
      for (const f of flips(s, i)) flipping.set(f, 1);
      s = play(s, i);
      last = i;
      ctx.audio.play(i < 0 ? 'tick' : 'move');
      wait = 40;
      api.score(count(s, 1));
      if (gameOver(s)) {
        const b = count(s, 1), w = count(s, 2);
        api.finish({ win: twoPlayers ? true : b > w, score: b, stats: { cerne: b, bile: w } });
      }
    };
    return {
      update() {
        for (const [k, v] of flipping) { if (v <= 0.05) flipping.delete(k); else flipping.set(k, v - 0.06); }
        if (api.isFinished()) return;
        const moves = legalMoves(s);
        const humanTurn = twoPlayers || s.turn === 1;
        if (moves.length === 0) { if (--wait <= 0) doMove(-1); return; }
        if (!humanTurn) {
          if (--wait <= 0) doMove(aiMove(s, level, ctx.seed));
          return;
        }
        const p = ctx.input.pointer;
        if (!p.released) return;
        const x = Math.floor((p.x - BX) / CELL), y = Math.floor((p.y - BY) / CELL);
        if (x < 0 || y < 0 || x > 7 || y > 7) return;
        if (moves.includes(y * 8 + x)) doMove(y * 8 + x);
        else ctx.audio.play('error');
      },
      draw(c) {
        const b = count(s, 1), w = count(s, 2);
        const who = s.turn === 1 ? 'černý' : 'bílý';
        const status = api.isFinished() ? (b === w ? 'Remíza' : `${b > w ? 'Černý' : 'Bílý'} vyhrál`) : twoPlayers ? `Na tahu ${who}` : s.turn === 1 ? 'Jsi na tahu (černý)' : 'Počítač přemýšlí…';
        drawHeader(c, VW, `● ${b}  ○ ${w}`, status, ctx.theme);
        const humanTurn = twoPlayers || s.turn === 1;
        drawBoard(c, s, humanTurn && !api.isFinished() ? legalMoves(s) : [], last, flipping);
        if (!api.isFinished() && legalMoves(s).length === 0) {
          c.fillStyle = withAlpha(paleta.noc, 0.8);
          c.fillRect(BX, BY + BOARD / 2 - 24, BOARD, 48);
          c.fillStyle = ctx.theme.text;
          c.font = '700 18px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(`${s.turn === 1 ? 'Černý' : 'Bílý'} nemá tah a stojí`, VW / 2, BY + BOARD / 2);
        }
      },
    };
  });
}

let attract: ReversiState | null = null;
let attractTick = 0;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || gameOver(attract)) attract = initial();
  if (Math.floor(t * 2) !== attractTick) { attractTick = Math.floor(t * 2); attract = play(attract, aiMove(attract, 'lehka', `u${attractTick}`)); }
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 20);
  c.save();
  c.translate((canvas.width - BOARD * scale) / 2 - BX * scale, (canvas.height - BOARD * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawBoard(c, attract, [], -1, new Map());
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
