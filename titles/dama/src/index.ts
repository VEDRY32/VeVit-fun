/** Dáma — klik na kámen, pak na cílové pole. */

import {
  mountCanvasGame, drawHeader, herniPaleta, paleta, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { aiMove, initial, legalMoves, play, result, type DamaMove, type DamaState, type Level } from '@vevit-games/rules/dama';
import { manifest } from './manifest.js';

export { manifest };

const VW = 520;
const VH = 580;
const BOARD = 480;
const BX = 20;
const BY = 70;
const CELL = BOARD / 8;

export const controlHints = [
  { action: 'pointer', label: 'Vyber kámen a cílové pole', keys: 'klik / tap' },
  { action: 'pointer', label: 'Braní je povinné', keys: '' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na kámen a pak na cílové pole' },
];

function drawBoard(c: CanvasRenderingContext2D, s: DamaState, selected: number, targets: DamaMove[], movable: number[], last: DamaMove | null, accent: string): void {
  for (let i = 0; i < 64; i++) {
    const x = BX + (i % 8) * CELL, y = BY + Math.floor(i / 8) * CELL;
    c.fillStyle = ((i % 8) + Math.floor(i / 8)) % 2 ? '#7C5A3C' : '#E9D8B4';
    c.fillRect(x, y, CELL, CELL);
    if (last && last.path.includes(i)) { c.fillStyle = 'rgba(250,204,21,0.25)'; c.fillRect(x, y, CELL, CELL); }
  }
  for (const m of targets) {
    const to = m.path[m.path.length - 1]!;
    c.fillStyle = withAlpha(accent, 0.45);
    c.beginPath();
    c.arc(BX + (to % 8 + 0.5) * CELL, BY + (Math.floor(to / 8) + 0.5) * CELL, CELL * 0.18, 0, Math.PI * 2);
    c.fill();
  }
  s.board.forEach((p, i) => {
    if (!p) return;
    const cx = BX + (i % 8 + 0.5) * CELL, cy = BY + (Math.floor(i / 8) + 0.5) * CELL;
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath();
    c.arc(cx + 2, cy + 3, CELL * 0.38, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = p > 0 ? '#F5F5F4' : '#1C1917';
    c.beginPath();
    c.arc(cx, cy, CELL * 0.38, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = p > 0 ? '#A8A29E' : '#57534E';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(cx, cy, CELL * 0.27, 0, Math.PI * 2);
    c.stroke();
    if (Math.abs(p) === 2) {
      c.fillStyle = herniPaleta.zluta;
      c.font = `${Math.round(CELL * 0.4)}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText('♛', cx, cy + 1);
    }
    if (i === selected || movable.includes(i)) {
      c.strokeStyle = i === selected ? accent : withAlpha(accent, 0.6);
      c.lineWidth = i === selected ? 4 : 2;
      c.beginPath();
      c.arc(cx, cy, CELL * 0.42, 0, Math.PI * 2);
      c.stroke();
    }
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const twoPlayers = ctx.mode === 'dva';
    const level = (['lehka', 'stredni', 'tezka'].includes(ctx.mode) ? ctx.mode : 'stredni') as Level;
    let s = initial();
    let selected = -1;
    let last: DamaMove | null = null;
    let wait = 0;
    const doMove = (m: DamaMove): void => {
      s = play(s, m);
      last = m;
      selected = -1;
      ctx.audio.play(m.captured.length ? 'hit' : 'move');
      if (m.captured.length) api.juice.shake(2);
      wait = 35;
      const white = s.board.filter((p) => p > 0).length, black = s.board.filter((p) => p < 0).length;
      api.score(12 - black);
      const r = result(s);
      if (r != null) api.finish({ win: twoPlayers ? true : r === 1, score: (12 - black) * 10 + white * 5, stats: { bile: white, cerne: black } });
    };
    return {
      update() {
        if (api.isFinished()) return;
        const human = twoPlayers || s.turn === 1;
        if (!human) {
          if (--wait <= 0) { const m = aiMove(s, level, ctx.seed); if (m) doMove(m); }
          return;
        }
        const p = ctx.input.pointer;
        if (!p.released) return;
        const x = Math.floor((p.x - BX) / CELL), y = Math.floor((p.y - BY) / CELL);
        if (x < 0 || y < 0 || x > 7 || y > 7) return;
        const i = y * 8 + x;
        const moves = legalMoves(s);
        if (selected >= 0) {
          const m = moves.find((mv) => mv.path[0] === selected && mv.path[mv.path.length - 1] === i);
          if (m) { doMove(m); return; }
        }
        if (moves.some((mv) => mv.path[0] === i)) { selected = i; ctx.audio.play('click'); }
        else if (Math.sign(s.board[i]!) === s.turn) { ctx.audio.play('error'); }
      },
      draw(c) {
        const white = s.board.filter((p) => p > 0).length, black = s.board.filter((p) => p < 0).length;
        const r = result(s);
        const status = r != null ? (r === 0 ? 'Remíza' : `${r === 1 ? 'Bílý' : 'Černý'} vyhrál`) : twoPlayers ? `Na tahu ${s.turn === 1 ? 'bílý' : 'černý'}` : s.turn === 1 ? 'Jsi na tahu (bílý)' : 'Počítač přemýšlí…';
        drawHeader(c, VW, `○ ${white}  ● ${black}`, status, ctx.theme);
        const human = (twoPlayers || s.turn === 1) && !api.isFinished();
        const moves = human ? legalMoves(s) : [];
        const movable = selected < 0 ? [...new Set(moves.map((m) => m.path[0]!))] : [];
        drawBoard(c, s, selected, moves.filter((m) => m.path[0] === selected), movable, last, ctx.theme.accent);
      },
    };
  });
}

let attract: DamaState | null = null;
let attractTick = 0;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || result(attract) != null) attract = initial();
  if (Math.floor(t * 1.5) !== attractTick) { attractTick = Math.floor(t * 1.5); const m = aiMove(attract, 'lehka', `u${attractTick}`); if (m) attract = play(attract, m); }
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 20);
  c.save();
  c.translate((canvas.width - BOARD * scale) / 2 - BX * scale, (canvas.height - BOARD * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawBoard(c, attract, -1, [], [], null, '#818CF8');
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
