/** Osmisměrka — tažením přes písmena označ slovo. */

import {
  mountCanvasGame, drawHeader, formatTime, herniPaleta, paleta, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createOsmismerka, lineCells, type OsmismerkaGame } from '@vevit-games/rules/osmismerka';
import { manifest } from './manifest.js';

export { manifest };

const VW = 640;
const VH = 500;
const CELL = 42;
const GX = 18;
const GY = 60;
const COLORS = [herniPaleta.modra, herniPaleta.zelena, herniPaleta.ruzova, herniPaleta.oranzova, herniPaleta.fialova, herniPaleta.tyrkys, herniPaleta.zluta, herniPaleta.limetka];

export const controlHints = [{ action: 'pointer', label: 'Táhni přes slovo', keys: 'myš / prst' }];

export const touchHints = [
  { action: 'pointer', keys: 'táhni', label: 'přes celé slovo' },
];

const center = (size: number, i: number): [number, number] => [GX + (i % size + 0.5) * CELL, GY + (Math.floor(i / size) + 0.5) * CELL];

function strokeCells(c: CanvasRenderingContext2D, size: number, cells: number[], color: string): void {
  const [x0, y0] = center(size, cells[0]!);
  const [x1, y1] = center(size, cells[cells.length - 1]!);
  c.strokeStyle = color;
  c.lineWidth = CELL * 0.78;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(x0, y0);
  c.lineTo(x1, y1);
  c.stroke();
}

function drawGrid(c: CanvasRenderingContext2D, g: OsmismerkaGame, selection: number[] | null, text: string, solved: boolean): void {
  const p = g.puzzle;
  c.fillStyle = paleta.pult;
  c.beginPath();
  c.roundRect(GX - 6, GY - 6, p.size * CELL + 12, p.size * CELL + 12, 12);
  c.fill();
  g.found.forEach((idx) => strokeCells(c, p.size, p.words[idx]!.cells, withAlpha(COLORS[idx % COLORS.length]!, 0.45)));
  if (selection) strokeCells(c, p.size, selection, withAlpha(herniPaleta.indigo, 0.55));
  const used = new Set<number>();
  if (solved) p.words.forEach((w) => w.cells.forEach((i) => used.add(i)));
  c.font = '700 22px Inter, system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  p.grid.forEach((ch, i) => {
    const [x, y] = center(p.size, i);
    c.fillStyle = solved && !used.has(i) ? herniPaleta.zluta : text;
    c.fillText(ch, x, y + 1);
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const game = createOsmismerka(ctx.seed);
    const size = game.puzzle.size;
    let start = -1;
    let current = -1;
    let flash = 0;
    const cellAt = (x: number, y: number): number => {
      const cx = Math.floor((x - GX) / CELL), cy = Math.floor((y - GY) / CELL);
      return cx >= 0 && cy >= 0 && cx < size && cy < size ? cy * size + cx : -1;
    };
    return {
      update() {
        if (flash > 0) flash--;
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        if (p.pressed) { start = cellAt(p.x, p.y); current = start; }
        if (p.down && start >= 0) {
          const c = cellAt(p.x, p.y);
          if (c >= 0 && lineCells(size, start, c)) current = c;
        }
        if (p.released && start >= 0) {
          const idx = game.select(start, current);
          if (idx >= 0) {
            ctx.audio.play('pickup');
            api.score(game.found.size);
            if (game.solved()) {
              api.finish({ win: true, score: api.elapsedMs(), stats: { slova: game.found.size } });
              api.juice.flash(herniPaleta.zluta, 0.25);
            }
          } else if (start !== current) {
            ctx.audio.play('error');
            flash = 12;
          }
          start = -1;
          current = -1;
        }
      },
      draw(c) {
        const p = game.puzzle;
        drawHeader(c, VW, `Téma: ${p.theme}`, formatTime(api.elapsedMs()), ctx.theme);
        const sel = start >= 0 && current >= 0 ? lineCells(size, start, current) : null;
        drawGrid(c, game, sel, flash > 0 ? herniPaleta.cervena : ctx.theme.text, api.isFinished());
        // Seznam slov vpravo.
        const lx = GX + size * CELL + 26;
        c.textAlign = 'left';
        c.textBaseline = 'top';
        const lineH = Math.min(24, (VH - GY - 70) / p.words.length);
        p.words.forEach((w, i) => {
          const y = GY + i * lineH;
          const done = game.found.has(i);
          c.font = `600 ${Math.min(17, lineH - 4)}px Inter, system-ui, sans-serif`;
          c.fillStyle = done ? withAlpha(ctx.theme.textMuted, 0.6) : ctx.theme.text;
          c.fillText(w.word, lx, y);
          if (done) {
            const wdt = c.measureText(w.word).width;
            c.fillStyle = COLORS[i % COLORS.length]!;
            c.fillRect(lx, y + lineH / 2 - 2, wdt, 2);
          }
        });
        c.font = '600 15px Inter, system-ui, sans-serif';
        c.fillStyle = ctx.theme.textMuted;
        c.fillText(`${game.found.size}/${p.words.length}`, lx, VH - 60);
        if (api.isFinished()) {
          c.fillStyle = herniPaleta.zluta;
          c.font = '800 20px Inter, system-ui, sans-serif';
          c.fillText(`Tajenka: ${p.secret}`, lx - 4, VH - 36);
        }
      },
    };
  });
}

let attract: OsmismerkaGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  attract ??= createOsmismerka('ukazka');
  const g = attract;
  const want = Math.floor(t / 1.2) % (g.puzzle.words.length + 3);
  g.found.clear();
  for (let i = 0; i < Math.min(want, g.puzzle.words.length); i++) g.found.add(i);
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (g.puzzle.size * CELL + 20);
  c.save();
  c.translate((canvas.width - g.puzzle.size * CELL * scale) / 2 - GX * scale, (canvas.height - g.puzzle.size * CELL * scale) / 2 - GY * scale);
  c.scale(scale, scale);
  drawGrid(c, g, null, paleta.text, false);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
