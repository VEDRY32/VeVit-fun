/** Malované křížovky — klik/tažení vybarvuje, přepínač dole mění na křížky. */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, formatTime, starsFor, herniPaleta, paleta, withAlpha,
  type CanvasButton, type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import {
  createKrizovka, generateNonogram, motifPuzzle, MOTIFS, type CellMark, type KrizovkaGame, type Nonogram,
} from '@vevit-games/rules/malovane-krizovky';
import { manifest } from './manifest.js';

export { manifest };

const VW = 560;
const VH = 620;
const TOP = 52;
const BOTTOM = 64;

export const controlHints = [
  { action: 'pointer', label: 'Vybarvit / tažením víc polí', keys: 'klik / tap' },
  { action: 'pointer', label: 'Přepínač dole: křížek = tady nic není', keys: '' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni nebo táhni', label: 'vybarvit pole' },
];

interface Layout { cell: number; ox: number; oy: number; clueW: number; clueH: number }

function layout(p: Nonogram): Layout {
  const maxRow = Math.max(1, ...p.rows.map((r) => r.length));
  const maxCol = Math.max(1, ...p.cols.map((c) => c.length));
  const cell = Math.floor(Math.min((VW - 24) / (p.width + maxRow * 0.62), (VH - TOP - BOTTOM) / (p.height + maxCol * 0.62)));
  const clueW = Math.ceil(maxRow * cell * 0.62);
  const clueH = Math.ceil(maxCol * cell * 0.62);
  const total = clueW + p.width * cell;
  return { cell, clueW, clueH, ox: Math.floor((VW - total) / 2) + clueW, oy: TOP + clueH };
}

function drawPuzzle(c: CanvasRenderingContext2D, g: KrizovkaGame, theme: { text: string; textMuted: string; accent: string }, reveal = false): void {
  const p = g.puzzle;
  const { cell, ox, oy } = layout(p);
  c.fillStyle = paleta.pult;
  c.fillRect(ox, oy, p.width * cell, p.height * cell);
  for (let i = 0; i < p.width * p.height; i++) {
    const x = ox + (i % p.width) * cell, y = oy + Math.floor(i / p.width) * cell;
    const m = reveal ? (p.solution[i] ? 1 : 0) : g.marks[i];
    if (m === 1) {
      c.fillStyle = reveal ? theme.accent : '#E5E7EB';
      c.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    } else if (m === 2) {
      c.strokeStyle = withAlpha(theme.textMuted, 0.7);
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x + cell * 0.3, y + cell * 0.3); c.lineTo(x + cell * 0.7, y + cell * 0.7);
      c.moveTo(x + cell * 0.7, y + cell * 0.3); c.lineTo(x + cell * 0.3, y + cell * 0.7);
      c.stroke();
    }
  }
  for (let k = 0; k <= Math.max(p.width, p.height); k++) {
    const strong = k % 5 === 0;
    c.strokeStyle = strong ? 'rgba(238,242,255,0.45)' : 'rgba(238,242,255,0.12)';
    c.lineWidth = strong ? 1.5 : 1;
    c.beginPath();
    if (k <= p.width) { c.moveTo(ox + k * cell, oy); c.lineTo(ox + k * cell, oy + p.height * cell); }
    if (k <= p.height) { c.moveTo(ox, oy + k * cell); c.lineTo(ox + p.width * cell, oy + k * cell); }
    c.stroke();
  }
  if (reveal) return;
  c.font = `600 ${Math.max(10, Math.round(cell * 0.46))}px Inter, system-ui, sans-serif`;
  c.textBaseline = 'middle';
  c.textAlign = 'center';
  p.rows.forEach((clues, y) => {
    c.fillStyle = g.rowDone(y) ? withAlpha(theme.textMuted, 0.45) : theme.text;
    const list = clues.length ? clues : [0];
    list.forEach((n, k) => c.fillText(String(n), ox - (list.length - k - 0.5) * cell * 0.62, oy + (y + 0.5) * cell));
  });
  p.cols.forEach((clues, x) => {
    c.fillStyle = g.colDone(x) ? withAlpha(theme.textMuted, 0.45) : theme.text;
    const list = clues.length ? clues : [0];
    list.forEach((n, k) => c.fillText(String(n), ox + (x + 0.5) * cell, oy - (list.length - k - 0.5) * cell * 0.62));
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const level = ctx.mode === 'motivy' ? (ctx.startLevel ?? 0) % MOTIFS.length : -1;
    const size = ctx.mode === 'male' ? 8 : ctx.mode === 'velke' ? 15 : 10;
    const puzzle = level >= 0 ? motifPuzzle(level) : generateNonogram(ctx.seed, size);
    const game = createKrizovka(puzzle);
    const L = layout(puzzle);
    let tool: CellMark = 1;
    let paint: CellMark | null = null;
    let done = 0;
    const buttons = (): CanvasButton[] => [
      { id: 'barva', label: '■ Vybarvovat', x: VW / 2 - 170, y: VH - 50, w: 160, h: 38, active: tool === 1 },
      { id: 'kriz', label: '✕ Křížkovat', x: VW / 2 + 10, y: VH - 50, w: 160, h: 38, active: tool === 2 },
    ];
    const cellAt = (x: number, y: number): number => {
      const cx = Math.floor((x - L.ox) / L.cell), cy = Math.floor((y - L.oy) / L.cell);
      return cx >= 0 && cy >= 0 && cx < puzzle.width && cy < puzzle.height ? cy * puzzle.width + cx : -1;
    };
    return {
      update() {
        if (api.isFinished()) { done++; return; }
        const p = ctx.input.pointer;
        const b = clickedButton(p, buttons());
        if (b) { tool = b.id === 'barva' ? 1 : 2; ctx.audio.play('click'); }
        if (p.pressed) {
          const i = cellAt(p.x, p.y);
          if (i >= 0) {
            paint = game.marks[i] === tool ? 0 : tool;
            game.set(i, paint);
            ctx.audio.play('tick', paint === 1 ? 1.2 : 0.9);
          }
        }
        if (p.down && paint != null) {
          const i = cellAt(p.x, p.y);
          if (i >= 0 && game.marks[i] !== paint) { game.set(i, paint); ctx.audio.play('tick', 1.3); }
        }
        if (p.released && paint != null) {
          paint = null;
          if (game.solved()) {
            api.juice.flash(herniPaleta.zelena, 0.2);
            if (level >= 0) {
              const s = api.elapsedMs() / 1000;
              const par = puzzle.width * puzzle.height * 0.9;
              ctx.emit({ type: 'level', index: level, stars: starsFor(s, par, par * 2) });
            }
            api.finish({ win: true, score: api.elapsedMs() });
          }
        }
      },
      draw(c) {
        drawHeader(c, VW, level >= 0 ? `${level + 1}. ${puzzle.name}` : `Křížovka ${puzzle.width}×${puzzle.height}`, formatTime(api.elapsedMs()), ctx.theme);
        drawPuzzle(c, game, ctx.theme, api.isFinished() && done > 30);
        if (api.isFinished()) {
          c.fillStyle = herniPaleta.zelena;
          c.font = '800 24px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(level >= 0 ? `Hotovo — ${puzzle.name}!` : 'Hotovo!', VW / 2, VH - 30);
        } else {
          for (const b of buttons()) drawButton(c, b, ctx.theme);
        }
      },
    };
  });
}

let attract: KrizovkaGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const idx = Math.floor(t / 6) % MOTIFS.length;
  if (!attract || attract.puzzle.name !== MOTIFS[idx]!.name) attract = createKrizovka(motifPuzzle(idx));
  const g = attract;
  const reveal = Math.floor(((t % 6) / 5) * g.puzzle.solution.length);
  g.puzzle.solution.forEach((v, i) => g.set(i, i < reveal ? (v ? 1 : 0) : 0));
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / VW, canvas.height / (VH - BOTTOM));
  c.save();
  c.translate((canvas.width - VW * scale) / 2, (canvas.height - (VH - BOTTOM) * scale) / 2);
  c.scale(scale, scale);
  drawPuzzle(c, g, { text: paleta.text, textMuted: '#9CA3AF', accent: herniPaleta.zelena });
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
