/** Mlýn — klik na bod položí / vybere / přesune kámen; po mlýnu klik na soupeřův kámen. */

import {
  mountCanvasGame, drawHeader, herniPaleta, paleta, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { aiMove, initial, legalMoves, MILLS, onBoard, play, POINTS, result, type Level, type MlynMove, type MlynState } from '@vevit-games/rules/mlyn';
import { manifest } from './manifest.js';

export { manifest };

const VW = 520;
const VH = 600;
const BX = 40;
const BY = 100;
const STEP = 440 / 6;

export const controlHints = [
  { action: 'pointer', label: 'Položit / vybrat a posunout kámen', keys: 'klik / tap' },
  { action: 'pointer', label: 'Po mlýnu vyber soupeřův kámen', keys: '' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'položit nebo vybrat kámen' },
];

const pos = (i: number): [number, number] => [BX + POINTS[i]![0] * STEP, BY + POINTS[i]![1] * STEP];

function drawBoard(c: CanvasRenderingContext2D, s: MlynState, marks: { selected: number; targets: number[]; removable: number[] }, accent: string): void {
  c.fillStyle = '#C8A26B';
  c.beginPath();
  c.roundRect(BX - 30, BY - 30, 440 + 60, 440 + 60, 16);
  c.fill();
  c.strokeStyle = '#4A3420';
  c.lineWidth = 4;
  for (let r = 0; r < 3; r++) {
    c.beginPath();
    for (let k = 0; k <= 8; k++) { const [x, y] = pos(r * 8 + (k % 8)); if (k === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke();
  }
  for (const k of [1, 3, 5, 7]) {
    const [x0, y0] = pos(k), [x1, y1] = pos(16 + k);
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  }
  // Mlýny podsvícené.
  for (const m of MILLS) {
    const v = s.board[m[0]!];
    if (!v || !m.every((j) => s.board[j] === v)) continue;
    const [x0, y0] = pos(m[0]!), [x1, y1] = pos(m[2]!);
    c.strokeStyle = withAlpha(v === 1 ? '#FFFFFF' : herniPaleta.cervena, 0.5);
    c.lineWidth = 12;
    c.lineCap = 'round';
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  }
  POINTS.forEach((_, i) => {
    const [x, y] = pos(i);
    const v = s.board[i]!;
    if (v === 0) {
      c.fillStyle = marks.targets.includes(i) ? accent : '#4A3420';
      c.beginPath();
      c.arc(x, y, marks.targets.includes(i) ? 9 : 6, 0, Math.PI * 2);
      c.fill();
      return;
    }
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.arc(x + 2, y + 3, 20, 0, Math.PI * 2); c.fill();
    c.fillStyle = v === 1 ? '#F5F5F4' : '#1C1917';
    c.beginPath(); c.arc(x, y, 20, 0, Math.PI * 2); c.fill();
    if (i === marks.selected || marks.removable.includes(i)) {
      c.strokeStyle = marks.removable.includes(i) ? herniPaleta.cervena : accent;
      c.lineWidth = 4;
      c.beginPath(); c.arc(x, y, 24, 0, Math.PI * 2); c.stroke();
    }
  });
}

function drawHands(c: CanvasRenderingContext2D, s: MlynState): void {
  for (const who of [1, 2] as const) {
    const n = s.hand[who - 1]!;
    for (let k = 0; k < n; k++) {
      const x = who === 1 ? 30 + k * 22 : VW - 30 - k * 22;
      c.fillStyle = who === 1 ? '#F5F5F4' : '#1C1917';
      c.strokeStyle = '#78716C';
      c.lineWidth = 1;
      c.beginPath(); c.arc(x, VH - 26, 9, 0, Math.PI * 2); c.fill(); c.stroke();
    }
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const twoPlayers = ctx.mode === 'dva';
    const level = (['lehka', 'stredni', 'tezka'].includes(ctx.mode) ? ctx.mode : 'stredni') as Level;
    let s = initial();
    let selected = -1;
    let pending: { from: number; to: number } | null = null;
    let wait = 0;
    const doMove = (m: MlynMove): void => {
      s = play(s, m);
      selected = -1;
      pending = null;
      ctx.audio.play(m.remove >= 0 ? 'clear' : 'move');
      if (m.remove >= 0) api.juice.shake(3);
      wait = 35;
      api.score(9 - onBoard(s, 2) - s.hand[1]);
      const r = result(s);
      if (r != null) api.finish({ win: twoPlayers ? true : r === 1, score: (9 - onBoard(s, 2) - s.hand[1]) * 10 + onBoard(s, 1) });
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
        const i = POINTS.findIndex((_, k) => { const [x, y] = pos(k); return Math.hypot(x - p.x, y - p.y) < 26; });
        if (i < 0) return;
        const moves = legalMoves(s);
        if (pending) {
          const m = moves.find((mv) => mv.from === pending!.from && mv.to === pending!.to && mv.remove === i);
          if (m) doMove(m); else ctx.audio.play('error');
          return;
        }
        const placing = s.hand[s.turn - 1]! > 0;
        const from = placing ? -1 : selected;
        if (placing || selected >= 0) {
          const options = moves.filter((mv) => mv.from === from && mv.to === i);
          if (options.length === 1 && options[0]!.remove < 0) { doMove(options[0]!); return; }
          if (options.length > 0) { pending = { from, to: i }; ctx.audio.play('pickup'); return; }
        }
        if (!placing && s.board[i] === s.turn && moves.some((mv) => mv.from === i)) { selected = i; ctx.audio.play('click'); return; }
        ctx.audio.play('error');
      },
      draw(c) {
        const r = result(s);
        const who = s.turn === 1 ? 'bílý' : 'černý';
        const status = r != null ? (r === 0 ? 'Remíza' : `${r === 1 ? 'Bílý' : 'Černý'} vyhrál`)
          : pending ? 'Mlýn! Vyber kámen soupeře' : twoPlayers || s.turn === 1 ? `Na tahu ${who}${s.hand[s.turn - 1]! > 0 ? ' — pokládej' : onBoard(s, s.turn) === 3 ? ' — skáčeš' : ''}` : 'Počítač přemýšlí…';
        drawHeader(c, VW, `○ ${onBoard(s, 1) + s.hand[0]}  ● ${onBoard(s, 2) + s.hand[1]}`, status, ctx.theme);
        const human = (twoPlayers || s.turn === 1) && !api.isFinished();
        const moves = human ? legalMoves(s) : [];
        const placing = s.hand[s.turn - 1]! > 0;
        const targets = pending ? [] : [...new Set(moves.filter((m) => m.from === (placing ? -1 : selected)).map((m) => m.to))].filter(() => placing || selected >= 0);
        const removable = pending ? moves.filter((m) => m.from === pending!.from && m.to === pending!.to).map((m) => m.remove) : [];
        // Při výběru braní ukaž kámen už na novém místě.
        const view = pending ? { ...s, board: s.board.map((v, k) => (k === pending!.to ? s.turn : k === pending!.from ? 0 : v)) } : s;
        drawBoard(c, view, { selected, targets, removable }, ctx.theme.accent);
        drawHands(c, s);
      },
    };
  });
}

let attract: MlynState | null = null;
let attractTick = 0;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || result(attract) != null) attract = initial();
  if (Math.floor(t * 1.5) !== attractTick) { attractTick = Math.floor(t * 1.5); const m = aiMove(attract, 'lehka', `u${attractTick}`); if (m) attract = play(attract, m); }
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / 520;
  c.save();
  c.translate((canvas.width - 500 * scale) / 2 - (BX - 30) * scale, (canvas.height - 500 * scale) / 2 - (BY - 30) * scale);
  c.scale(scale, scale);
  drawBoard(c, attract, { selected: -1, targets: [], removable: [] }, '#818CF8');
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
