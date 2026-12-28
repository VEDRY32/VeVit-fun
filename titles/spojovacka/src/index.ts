/** Spojovačka — tažením od barevného bodu kreslíš čáru. */

import {
  mountCanvasGame, drawHeader, formatTime, herniPaleta, paleta, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createSpojovacka, type SpojovackaGame } from '@vevit-games/rules/spojovacka';
import { manifest } from './manifest.js';

export { manifest };

const VW = 520;
const VH = 580;
const BOARD = 480;
const BX = 20;
const BY = 64;
export const COLORS = [
  herniPaleta.cervena, herniPaleta.modra, herniPaleta.zelena, herniPaleta.zluta, herniPaleta.oranzova, herniPaleta.fialova,
  herniPaleta.tyrkys, herniPaleta.ruzova, herniPaleta.limetka, herniPaleta.hneda, '#F4F4F5', herniPaleta.indigo,
];

export const controlHints = [{ action: 'pointer', label: 'Táhni od barevné tečky', keys: 'myš / prst' }];

export const touchHints = [
  { action: 'pointer', keys: 'táhni', label: 'od barevné tečky k druhé' },
];

const SIZES: Record<string, number> = { male: 5, stredni: 7, velke: 9, denni: 7 };

function drawBoard(c: CanvasRenderingContext2D, g: SpojovackaGame, showSolution = false): void {
  const size = g.puzzle.size;
  const cell = BOARD / size;
  c.fillStyle = paleta.pult;
  c.beginPath();
  c.roundRect(BX - 4, BY - 4, BOARD + 8, BOARD + 8, 12);
  c.fill();
  // Vyplněná pole slabě podbarvená barvou čáry.
  const paths = showSolution ? g.puzzle.solution : g.paths;
  paths.forEach((p, col) => {
    c.fillStyle = withAlpha(COLORS[col % COLORS.length]!, 0.16);
    for (const i of p) c.fillRect(BX + (i % size) * cell, BY + Math.floor(i / size) * cell, cell, cell);
  });
  c.strokeStyle = 'rgba(238,242,255,0.08)';
  c.lineWidth = 1;
  for (let k = 1; k < size; k++) {
    c.beginPath();
    c.moveTo(BX + k * cell, BY); c.lineTo(BX + k * cell, BY + BOARD);
    c.moveTo(BX, BY + k * cell); c.lineTo(BX + BOARD, BY + k * cell);
    c.stroke();
  }
  const ctr = (i: number): [number, number] => [BX + (i % size + 0.5) * cell, BY + (Math.floor(i / size) + 0.5) * cell];
  paths.forEach((p, col) => {
    if (p.length < 2) return;
    c.strokeStyle = COLORS[col % COLORS.length]!;
    c.lineWidth = cell * 0.32;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    p.forEach((i, k) => { const [x, y] = ctr(i); if (k === 0) c.moveTo(x, y); else c.lineTo(x, y); });
    c.stroke();
  });
  g.puzzle.pairs.forEach((pair, col) => {
    for (const i of pair) {
      const [x, y] = ctr(i);
      c.fillStyle = COLORS[col % COLORS.length]!;
      c.beginPath();
      c.arc(x, y, cell * 0.34, 0, Math.PI * 2);
      c.fill();
      if (!showSolution && g.connected(col)) {
        c.strokeStyle = '#FFFFFF';
        c.lineWidth = 2;
        c.stroke();
      }
    }
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const size = SIZES[ctx.mode] ?? 7;
    const game = createSpojovacka(ctx.seed, size);
    const cell = BOARD / size;
    let dragging = false;
    let lastConnected = 0;
    const cellAt = (x: number, y: number): number => {
      const cx = Math.floor((x - BX) / cell), cy = Math.floor((y - BY) / cell);
      return cx >= 0 && cy >= 0 && cx < size && cy < size ? cy * size + cx : -1;
    };
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        if (p.pressed) {
          const c = cellAt(p.x, p.y);
          dragging = c >= 0 && game.begin(c) >= 0;
          if (dragging) ctx.audio.play('click');
        }
        if (dragging && p.down) {
          const c = cellAt(p.x, p.y);
          if (c >= 0 && game.extend(c)) ctx.audio.play('tick', 1.5);
        }
        if (p.released && dragging) {
          dragging = false;
          game.end();
          const n = game.puzzle.pairs.filter((_, col) => game.connected(col)).length;
          if (n > lastConnected) ctx.audio.play('pickup');
          lastConnected = n;
          api.score(n);
          if (game.solved()) {
            api.juice.flash(herniPaleta.zelena, 0.2);
            api.finish({ win: true, score: api.elapsedMs(), stats: { tahy: game.moves } });
          }
        }
      },
      draw(c) {
        const filled = game.paths.reduce((n, p) => n + p.length, 0);
        const connected = game.puzzle.pairs.filter((_, col) => game.connected(col)).length;
        drawHeader(c, VW, `${connected}/${game.puzzle.pairs.length} spojeno · ${Math.round((filled / (size * size)) * 100)} %`, formatTime(api.elapsedMs()), ctx.theme);
        drawBoard(c, game);
        if (!api.isFinished() && connected === game.puzzle.pairs.length && filled < size * size) {
          c.fillStyle = ctx.theme.textMuted;
          c.font = '500 14px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Všechno spojeno — ještě vyplň prázdná pole.', VW / 2, VH - 18);
        }
      },
    };
  });
}

let attract: SpojovackaGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  attract ??= createSpojovacka('ukazka', 6);
  const g = attract;
  // Řešení se postupně kreslí a zase maže.
  const total = g.puzzle.solution.reduce((n, s) => n + s.length, 0);
  let budget = Math.floor(((Math.sin(t * 0.6 - Math.PI / 2) + 1) / 2) * total * 1.1);
  g.puzzle.solution.forEach((seg, col) => {
    const take = Math.max(0, Math.min(seg.length, budget));
    budget -= take;
    g.paths[col] = seg.slice(0, take);
  });
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 24);
  c.save();
  c.translate((canvas.width - BOARD * scale) / 2 - BX * scale, (canvas.height - BOARD * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawBoard(c, g);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
