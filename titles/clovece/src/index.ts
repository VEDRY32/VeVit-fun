/** Člověče, nezlob se — hoď kostkou (klik / mezerník), pak klikni na zvýrazněnou figurku. */

import {
  mountCanvasGame, drawHeader, herniPaleta, paleta, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { absolute, createClovece, HOME_CELLS, TRACK_CELLS, YARD_CELLS, type ClovekGame } from '@vevit-games/rules/clovece';
import { manifest } from './manifest.js';

export { manifest };

const VW = 540;
const VH = 600;
const CELL = 44;
const BX = (VW - CELL * 11) / 2;
const BY = 62;
const COLORS = [herniPaleta.cervena, herniPaleta.modra, herniPaleta.zelena, herniPaleta.zluta];
const NAMES = ['Červený', 'Modrý', 'Zelený', 'Žlutý'];

export const keymap: Partial<Keymap> = { a: ['Space', 'Enter'] };
export const controlHints = [
  { action: 'a', label: 'Hodit kostkou', keys: 'mezerník / klik na kostku' },
  { action: 'pointer', label: 'Táhnout figurkou', keys: 'klik na figurku' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'a', label: 'Hodit', icon: '⚄', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na figurku, kterou chceš táhnout' },
];

const SEATS: Record<string, { colors: number[]; humans: number[] }> = {
  ai3: { colors: [0, 1, 2, 3], humans: [0] },
  ai1: { colors: [0, 2], humans: [0] },
  lide2: { colors: [0, 2], humans: [0, 2] },
  lide4: { colors: [0, 1, 2, 3], humans: [0, 1, 2, 3] },
};

const center = ([x, y]: [number, number]): [number, number] => [BX + (x + 0.5) * CELL, BY + (y + 0.5) * CELL];

export function piecePos(color: number, pos: number, k: number): [number, number] {
  if (pos === -1) return center(YARD_CELLS[color]![k]!);
  if (pos >= 40) return center(HOME_CELLS[color]![pos - 40]!);
  return center(TRACK_CELLS[absolute(color, pos)]!);
}

const DIE_X = VW / 2, DIE_Y = BY + 5.5 * CELL;

function drawDie(c: CanvasRenderingContext2D, value: number, x: number, y: number, size: number, color: string, glow: boolean): void {
  c.fillStyle = '#FAFAF9';
  c.strokeStyle = glow ? color : 'rgba(0,0,0,0.3)';
  c.lineWidth = glow ? 4 : 1;
  c.beginPath();
  c.roundRect(x - size / 2, y - size / 2, size, size, size * 0.18);
  c.fill();
  c.stroke();
  const pips: Record<number, [number, number][]> = {
    1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]], 6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  c.fillStyle = '#111827';
  for (const [dx, dy] of pips[value] ?? []) {
    c.beginPath();
    c.arc(x + dx * size * 0.26, y + dy * size * 0.26, size * 0.08, 0, Math.PI * 2);
    c.fill();
  }
}

function drawBoard(c: CanvasRenderingContext2D, g: ClovekGame, movable: number[], time: number): void {
  const s = g.state;
  c.fillStyle = '#F1E6C8';
  c.beginPath();
  c.roundRect(BX - 6, BY - 6, CELL * 11 + 12, CELL * 11 + 12, 16);
  c.fill();
  const ring = (xy: [number, number], fill: string, stroke = '#57534E'): void => {
    const [x, y] = center(xy);
    c.fillStyle = fill;
    c.strokeStyle = stroke;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, CELL * 0.38, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  };
  TRACK_CELLS.forEach((xy, i) => {
    const start = i % 10 === 0 ? i / 10 : -1;
    ring(xy, start >= 0 ? withAlpha(COLORS[start]!, 0.7) : '#FFFFFF');
  });
  HOME_CELLS.forEach((cells, col) => cells.forEach((xy) => ring(xy, withAlpha(COLORS[col]!, 0.35))));
  YARD_CELLS.forEach((cells, col) => cells.forEach((xy) => ring(xy, withAlpha(COLORS[col]!, 0.2))));
  for (const col of s.seats) {
    s.pieces[col]!.forEach((pos, k) => {
      const [x, y] = piecePos(col, pos, k);
      const isCurrent = col === s.seats[s.current];
      const canMove = isCurrent && movable.includes(k);
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath(); c.ellipse(x + 2, y + 5, CELL * 0.26, CELL * 0.14, 0, 0, Math.PI * 2); c.fill();
      c.fillStyle = COLORS[col]!;
      const bob = canMove ? Math.sin(time * 8) * 3 : 0;
      c.beginPath(); c.arc(x, y - 4 + bob, CELL * 0.27, 0, Math.PI * 2); c.fill();
      c.strokeStyle = canMove ? '#111827' : 'rgba(0,0,0,0.4)';
      c.lineWidth = canMove ? 3 : 1.5;
      c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.45)';
      c.beginPath(); c.arc(x - 4, y - 9 + bob, CELL * 0.08, 0, Math.PI * 2); c.fill();
    });
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const seats = SEATS[ctx.mode] ?? SEATS.ai3!;
    const game = createClovece(ctx.seed, seats.colors);
    const s = game.state;
    let wait = 40;
    let message = '';
    const color = (): number => s.seats[s.current]!;
    const human = (): boolean => seats.humans.includes(color());
    const afterMove = (): void => {
      if (s.winner >= 0) {
        const won = seats.humans.length > 1 ? true : s.winner === 0;
        const home = s.pieces[0]!.filter((q) => q >= 40).length;
        api.finish({ win: won, score: won ? 100 : home * 10, stats: { tahy: s.turns } });
      }
      wait = 35;
    };
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        if (!human()) {
          if (--wait > 0) return;
          if (!s.rolled) { game.roll(); ctx.audio.play('tick'); wait = 30; return; }
          const m = game.movable();
          if (m.length) { game.move(game.aiChoose()); ctx.audio.play('move'); } else game.pass();
          afterMove();
          return;
        }
        if (!s.rolled) {
          const onDie = p.released && Math.hypot(p.x - DIE_X, p.y - DIE_Y) < CELL;
          if (onDie || ctx.input.pressed('a')) {
            game.roll();
            ctx.audio.play('tick');
            message = '';
            if (game.movable().length === 0) { message = 'S tímhle hodem nejde táhnout.'; wait = 50; }
          }
          return;
        }
        const movable = game.movable();
        if (movable.length === 0) { if (--wait <= 0) { game.pass(); afterMove(); } return; }
        if (movable.length === 1 && ctx.input.pressed('a')) { game.move(movable[0]!); ctx.audio.play('move'); afterMove(); return; }
        if (!p.released) return;
        const k = movable.find((q) => { const [x, y] = piecePos(color(), s.pieces[color()]![q]!, q); return Math.hypot(x - p.x, y - p.y) < CELL * 0.45; });
        if (k == null) return;
        const before = s.seats.map((col) => s.pieces[col]!.filter((q) => q === -1).length);
        game.move(k);
        const kicked = s.seats.some((col, idx) => s.pieces[col]!.filter((q) => q === -1).length > before[idx]!);
        ctx.audio.play(kicked ? 'hit' : 'move');
        if (kicked) { api.juice.shake(4); message = 'Vyhozen! Nezlob se.'; }
        afterMove();
      },
      draw(c, time) {
        const col = color();
        const status = api.isFinished() ? `${NAMES[s.winner]} vyhrál!` : human() ? (s.rolled ? 'Vyber figurku' : 'Hoď kostkou') : `Hraje ${NAMES[col]!.toLowerCase()}…`;
        drawHeader(c, VW, `${NAMES[col]} na tahu`, status, ctx.theme);
        const movable = human() ? game.movable() : [];
        drawBoard(c, game, movable, time);
        drawDie(c, s.dice || 6, DIE_X, DIE_Y, CELL * 1.1, COLORS[col]!, human() && !s.rolled && !api.isFinished());
        if (message) {
          c.fillStyle = ctx.theme.text;
          c.font = '600 15px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(message, VW / 2, VH - 16);
        }
      },
    };
  });
}

let attract: ClovekGame | null = null;
let attractTick = 0;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.state.winner >= 0) attract = createClovece(`ukazka${Math.floor(t)}`, [0, 1, 2, 3]);
  if (Math.floor(t * 3) !== attractTick) {
    attractTick = Math.floor(t * 3);
    const g = attract;
    if (!g.state.rolled) g.roll();
    else if (g.movable().length) g.move(g.aiChoose());
    else g.pass();
  }
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (CELL * 11 + 16);
  c.save();
  c.translate((canvas.width - CELL * 11 * scale) / 2 - BX * scale, (canvas.height - CELL * 11 * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawBoard(c, attract, [], t);
  drawDie(c, attract.state.dice || 6, DIE_X, DIE_Y, CELL * 1.1, COLORS[attract.state.seats[attract.state.current]!]!, false);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
