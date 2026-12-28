/** Mosty — táhni z ostrova směrem k sousedovi, každé táhnutí přidá most. */

import {
  mountCanvasGame, drawHeader, formatTime, herniPaleta, paleta,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createMosty, type MostyGame } from '@vevit-games/rules/mosty';
import { manifest } from './manifest.js';

export { manifest };

const VW = 540;
const VH = 600;
const BOARD = 500;
const BX = 20;
const BY = 70;

export const controlHints = [
  { action: 'pointer', label: 'Táhni z ostrova k sousedovi = most', keys: 'myš / prst' },
  { action: 'pointer', label: 'Třetí táhnutí most zase zruší', keys: '' },
];

export const touchHints = [
  { action: 'pointer', keys: 'táhni', label: 'z ostrova k sousedovi = most' },
];

const MODES: Record<string, [number, number]> = { male: [7, 9], stredni: [9, 14], velke: [11, 20], denni: [9, 14] };

function geometry(g: MostyGame): { cell: number; pos: (i: number) => [number, number] } {
  const cell = BOARD / g.puzzle.width;
  return { cell, pos: (i) => [BX + (g.puzzle.islands[i]!.x + 0.5) * cell, BY + (g.puzzle.islands[i]!.y + 0.5) * cell] };
}

function drawBoard(c: CanvasRenderingContext2D, g: MostyGame, accent: string, selected: number): void {
  const { cell, pos } = geometry(g);
  c.fillStyle = '#0E2233';
  c.beginPath();
  c.roundRect(BX - 4, BY - 4, BOARD + 8, BOARD + 8, 14);
  c.fill();
  // Vlnky na vodě.
  c.strokeStyle = 'rgba(96,165,250,0.08)';
  c.lineWidth = 1;
  for (let y = 0; y < g.puzzle.height; y++) for (let x = 0; x < g.puzzle.width; x++) {
    if ((x + y) % 3) continue;
    c.beginPath();
    c.arc(BX + (x + 0.5) * cell, BY + (y + 0.6) * cell, cell * 0.15, Math.PI * 1.1, Math.PI * 1.9);
    c.stroke();
  }
  g.puzzle.edges.forEach((e, k) => {
    const n = g.counts[k]!;
    if (n === 0) return;
    const [ax, ay] = pos(e.a);
    const [bx, by] = pos(e.b);
    c.strokeStyle = herniPaleta.hneda;
    c.lineWidth = n === 2 ? 4 : 5;
    const off = n === 2 ? cell * 0.1 : 0;
    for (const sgn of n === 2 ? [-1, 1] : [0]) {
      const ox = e.horizontal ? 0 : off * sgn, oy = e.horizontal ? off * sgn : 0;
      c.beginPath();
      c.moveTo(ax + ox, ay + oy);
      c.lineTo(bx + ox, by + oy);
      c.stroke();
    }
  });
  g.puzzle.islands.forEach((p, i) => {
    const [x, y] = pos(i);
    const have = g.bridgesAt(i);
    c.fillStyle = have === p.need ? herniPaleta.zelena : have > p.need ? herniPaleta.cervena : '#E7D7B0';
    c.beginPath();
    c.arc(x, y, cell * 0.38, 0, Math.PI * 2);
    c.fill();
    if (i === selected) {
      c.strokeStyle = accent;
      c.lineWidth = 3;
      c.stroke();
    }
    c.fillStyle = '#1B1408';
    c.font = `800 ${Math.round(cell * 0.42)}px Inter, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(p.need), x, y + 1);
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const [size, count] = MODES[ctx.mode] ?? MODES.stredni!;
    const game = createMosty(ctx.seed, size, size, count);
    const { cell, pos } = geometry(game);
    let from = -1;
    let sx = 0, sy = 0;
    const islandAt = (x: number, y: number): number =>
      game.puzzle.islands.findIndex((_, i) => { const [px, py] = pos(i); return Math.hypot(px - x, py - y) < cell * 0.5; });
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        if (p.pressed) { from = islandAt(p.x, p.y); sx = p.x; sy = p.y; }
        if (p.released && from >= 0) {
          const target = islandAt(p.x, p.y);
          let to = -1;
          if (target >= 0 && target !== from) to = target;
          else {
            const dx = p.x - sx, dy = p.y - sy;
            if (Math.hypot(dx, dy) > cell * 0.3) {
              to = Math.abs(dx) > Math.abs(dy) ? game.neighbor(from, Math.sign(dx), 0) : game.neighbor(from, 0, Math.sign(dy));
            }
          }
          if (to >= 0) {
            if (game.cycle(from, to)) ctx.audio.play('click');
            else ctx.audio.play('error');
            const done = game.puzzle.islands.filter((q, i) => game.bridgesAt(i) === q.need).length;
            api.score(done);
            if (game.solved()) {
              api.juice.flash(herniPaleta.zelena, 0.2);
              api.finish({ win: true, score: api.elapsedMs(), stats: { tahy: game.moves } });
            }
          }
          from = -1;
        }
      },
      draw(c) {
        const done = game.puzzle.islands.filter((q, i) => game.bridgesAt(i) === q.need).length;
        drawHeader(c, VW, `Ostrovy ${done}/${game.puzzle.islands.length}`, formatTime(api.elapsedMs()), ctx.theme);
        drawBoard(c, game, ctx.theme.accent, from);
        if (from >= 0 && ctx.input.pointer.down) {
          const [x, y] = pos(from);
          c.strokeStyle = 'rgba(238,242,255,0.4)';
          c.setLineDash([6, 6]);
          c.lineWidth = 2;
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(ctx.input.pointer.x, ctx.input.pointer.y);
          c.stroke();
          c.setLineDash([]);
        }
        if (api.isFinished()) {
          c.fillStyle = herniPaleta.zelena;
          c.font = '800 22px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Všechny ostrovy propojené!', VW / 2, VH - 4);
        }
      },
    };
  });
}

let attract: MostyGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  attract ??= createMosty('ukazka', 7, 7, 9);
  const g = attract;
  const step = Math.floor(t * 1.5) % (g.puzzle.edges.length + 4);
  g.puzzle.edges.forEach((_, k) => { g.counts[k] = k < step ? g.puzzle.solution[k]! : 0; });
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 16);
  c.save();
  c.translate((canvas.width - BOARD * scale) / 2 - BX * scale, (canvas.height - BOARD * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawBoard(c, g, '#818CF8', -1);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
