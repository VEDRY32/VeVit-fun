/** Paprsek — klik na zrcadlo ho otočí. */

import {
  mountCanvasGame, drawHeader, starsFor, herniPaleta, paleta, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createPaprsek, trace, PAPRSEK_LEVELS, DX, DY, type PaprsekGame } from '@vevit-games/rules/paprsek';
import { manifest } from './manifest.js';

export { manifest };

const VW = 540;
const VH = 600;
const BOARD = 500;
const BX = 20;
const BY = 60;
const BEAM = [herniPaleta.cervena, herniPaleta.zelena, herniPaleta.modra];

export const controlHints = [{ action: 'pointer', label: 'Otočit zrcadlo / sklo', keys: 'klik / tap' }];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na zrcadlo = otočit' },
];

function drawLevel(c: CanvasRenderingContext2D, g: PaprsekGame, time: number): void {
  const { size, cells } = g.level;
  const cell = BOARD / size;
  c.fillStyle = '#101218';
  c.beginPath();
  c.roundRect(BX - 4, BY - 4, BOARD + 8, BOARD + 8, 12);
  c.fill();
  c.strokeStyle = 'rgba(238,242,255,0.06)';
  c.lineWidth = 1;
  for (let k = 1; k < size; k++) {
    c.beginPath();
    c.moveTo(BX + k * cell, BY); c.lineTo(BX + k * cell, BY + BOARD);
    c.moveTo(BX, BY + k * cell); c.lineTo(BX + BOARD, BY + k * cell);
    c.stroke();
  }
  const { segments, lit } = trace(g.level);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (const s of segments) {
    const col = BEAM[s.color]!;
    for (const [w, a] of [[cell * 0.28, 0.18], [cell * 0.08, 0.9]] as const) {
      c.strokeStyle = withAlpha(col, a);
      c.lineWidth = w;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(BX + (s.x0 + 0.5) * cell, BY + (s.y0 + 0.5) * cell);
      c.lineTo(BX + (s.x1 + 0.5) * cell, BY + (s.y1 + 0.5) * cell);
      c.stroke();
    }
  }
  c.restore();
  cells.forEach((p, i) => {
    const x = BX + (i % size) * cell, y = BY + Math.floor(i / size) * cell;
    const cx = x + cell / 2, cy = y + cell / 2;
    switch (p.kind) {
      case 'wall':
        c.fillStyle = '#3A3F4A';
        c.fillRect(x + 4, y + 4, cell - 8, cell - 8);
        break;
      case 'emitter': {
        c.fillStyle = '#1F2229';
        c.fillRect(x + 6, y + 6, cell - 12, cell - 12);
        c.fillStyle = BEAM[p.color]!;
        c.beginPath();
        const ax = DX[p.dir]!, ay = DY[p.dir]!;
        c.moveTo(cx + ax * cell * 0.3, cy + ay * cell * 0.3);
        c.lineTo(cx - ay * cell * 0.2 - ax * cell * 0.15, cy + ax * cell * 0.2 - ay * cell * 0.15);
        c.lineTo(cx + ay * cell * 0.2 - ax * cell * 0.15, cy - ax * cell * 0.2 - ay * cell * 0.15);
        c.fill();
        break;
      }
      case 'target': {
        const on = lit.get(i)?.has(p.color) && lit.get(i)!.size === 1;
        c.strokeStyle = BEAM[p.color]!;
        c.lineWidth = 4;
        c.beginPath();
        c.arc(cx, cy, cell * 0.3, 0, Math.PI * 2);
        c.stroke();
        if (on) {
          c.fillStyle = withAlpha(BEAM[p.color]!, 0.6 + Math.sin(time * 6) * 0.2);
          c.fill();
        }
        break;
      }
      case 'mirror':
      case 'splitter': {
        c.strokeStyle = p.kind === 'splitter' ? withAlpha('#BAE6FD', 0.7) : '#E5E7EB';
        c.lineWidth = p.kind === 'splitter' ? 4 : 6;
        c.lineCap = 'round';
        c.beginPath();
        const r = cell * 0.34;
        if (p.slash) { c.moveTo(cx - r, cy + r); c.lineTo(cx + r, cy - r); }
        else { c.moveTo(cx - r, cy - r); c.lineTo(cx + r, cy + r); }
        c.stroke();
        break;
      }
      case 'filter':
        c.fillStyle = withAlpha(BEAM[p.color]!, 0.3);
        c.strokeStyle = BEAM[p.color]!;
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(x + cell * 0.2, y + cell * 0.2, cell * 0.6, cell * 0.6, 6);
        c.fill();
        c.stroke();
        break;
      default:
        break;
    }
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const index = (ctx.startLevel ?? 0) % PAPRSEK_LEVELS;
    const game = createPaprsek('kampan', index);
    const cell = BOARD / game.level.size;
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        if (!p.released) return;
        const x = Math.floor((p.x - BX) / cell), y = Math.floor((p.y - BY) / cell);
        if (x < 0 || y < 0 || x >= game.level.size || y >= game.level.size) return;
        if (!game.toggle(y * game.level.size + x)) return;
        ctx.audio.play('rotate');
        api.score(game.clicks);
        if (game.solved()) {
          const min = game.minClicks();
          ctx.emit({ type: 'level', index, stars: starsFor(game.clicks, min, min + 3) });
          api.juice.flash('#FFFFFF', 0.15);
          api.finish({ win: true, score: game.clicks });
        }
      },
      draw(c, time) {
        drawHeader(c, VW, `Úroveň ${index + 1}/${PAPRSEK_LEVELS}`, `otočení ${game.clicks}`, ctx.theme);
        drawLevel(c, game, time);
        if (api.isFinished()) {
          c.fillStyle = herniPaleta.zluta;
          c.font = '800 22px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('Všechny cíle svítí!', VW / 2, VH - 18);
        }
      },
    };
  });
}

let attract: PaprsekGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  attract ??= createPaprsek('kampan', 8);
  const g = attract;
  const k = Math.floor(t * 0.8);
  g.level.cells.forEach((p, i) => { if (p.kind === 'mirror') p.slash = ((i * 7 + k) % 5 < 2) !== g.level.solution[i] ? !g.level.solution[i] : g.level.solution[i]!; });
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 16);
  c.save();
  c.translate((canvas.width - BOARD * scale) / 2 - BX * scale, (canvas.height - BOARD * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawLevel(c, g, t);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
