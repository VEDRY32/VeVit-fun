/** Mahjong páskování — klik na dva stejné volné kameny je odebere. */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, formatTime, herniPaleta, paleta, withAlpha,
  type CanvasButton, type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createMahjong, type MahjongGame, type Tile } from '@vevit-games/rules/mahjong-paskovani';
import { manifest } from './manifest.js';

export { manifest };

const VW = 560;
const VH = 460;
const HW = 20;
const HH = 26;
const OX = 40;
const OY = 72;
const DEPTH = 5;
const SYMBOLS = ['☀', '☾', '★', '♣', '♦', '♥', '♠'];

export const controlHints = [{ action: 'pointer', label: 'Vyber dva stejné volné kameny', keys: 'klik / tap' }];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na dva stejné volné kameny' },
];

function tileRect(t: Tile): [number, number, number, number] {
  return [OX + t.x * HW - t.z * DEPTH, OY + t.y * HH - t.z * DEPTH, HW * 2 - 2, HH * 2 - 2];
}

function drawFace(c: CanvasRenderingContext2D, type: number, x: number, y: number, w: number, h: number): void {
  const cx = x + w / 2, cy = y + h / 2;
  if (type < 9) {
    const n = type + 1;
    c.fillStyle = herniPaleta.cervena;
    const cols = n <= 3 ? 1 : n <= 6 ? 2 : 3;
    const rows = Math.ceil(n / cols);
    for (let k = 0; k < n; k++) {
      const col = k % cols, row = Math.floor(k / cols);
      c.beginPath();
      c.arc(cx + (col - (cols - 1) / 2) * w * 0.26, cy + (row - (rows - 1) / 2) * h * 0.24, w * 0.09, 0, Math.PI * 2);
      c.fill();
    }
  } else if (type < 18) {
    const n = type - 8;
    c.fillStyle = '#16A34A';
    const cols = n <= 3 ? n : Math.ceil(n / 2);
    const rows = n <= 3 ? 1 : 2;
    for (let k = 0; k < n; k++) {
      const col = k % cols, row = Math.floor(k / cols);
      c.fillRect(cx + (col - (cols - 1) / 2) * w * 0.17 - w * 0.05, cy + (row - (rows - 1) / 2) * h * 0.4 - h * 0.17, w * 0.1, h * 0.34);
    }
  } else if (type < 27) {
    c.fillStyle = '#2563EB';
    c.font = `800 ${Math.round(h * 0.55)}px Inter, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(type - 17), cx, cy + 1);
  } else {
    c.fillStyle = ['#D97706', '#7C3AED', '#CA8A04', '#15803D', '#DC2626', '#DB2777', '#111827'][type - 27]!;
    c.font = `${Math.round(h * 0.55)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(SYMBOLS[type - 27]!, cx, cy + 1);
  }
}

function drawPile(c: CanvasRenderingContext2D, g: MahjongGame, selected: number, hint: number[], accent: string): void {
  const order = g.tiles.map((_, i) => i).filter((i) => !g.tiles[i]!.removed)
    .sort((a, b) => g.tiles[a]!.z - g.tiles[b]!.z || g.tiles[a]!.y - g.tiles[b]!.y || g.tiles[b]!.x - g.tiles[a]!.x);
  for (const i of order) {
    const t = g.tiles[i]!;
    const [x, y, w, h] = tileRect(t);
    c.fillStyle = '#A8A29E';
    c.beginPath();
    c.roundRect(x + DEPTH, y + DEPTH, w, h, 5);
    c.fill();
    const free = g.free(i);
    c.fillStyle = i === selected ? '#FEF3C7' : free ? '#FAFAF9' : '#D6D3D1';
    c.beginPath();
    c.roundRect(x, y, w, h, 5);
    c.fill();
    c.strokeStyle = i === selected ? accent : hint.includes(i) ? herniPaleta.zelena : 'rgba(0,0,0,0.25)';
    c.lineWidth = i === selected || hint.includes(i) ? 3 : 1;
    c.stroke();
    drawFace(c, t.type, x, y, w, h);
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const game = createMahjong(ctx.seed);
    let selected = -1;
    let hint: number[] = [];
    let shuffles = 0;
    const buttons = (): CanvasButton[] => {
      const stuck = game.moves().length === 0 && !game.cleared();
      return [
        { id: 'zpet', label: '↶ Zpět', x: 16, y: VH - 48, w: 100, h: 34 },
        { id: 'napoveda', label: 'Nápověda', x: 126, y: VH - 48, w: 110, h: 34 },
        { id: 'michat', label: stuck ? 'Zamíchat!' : 'Zamíchat', x: 246, y: VH - 48, w: 110, h: 34, active: stuck },
      ];
    };
    const topAt = (px: number, py: number): number => {
      let best = -1;
      game.tiles.forEach((t, i) => {
        if (t.removed) return;
        const [x, y, w, h] = tileRect(t);
        if (px >= x && py >= y && px < x + w && py < y + h && (best < 0 || t.z > game.tiles[best]!.z)) best = i;
      });
      return best;
    };
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        const b = clickedButton(p, buttons());
        if (b?.id === 'zpet') { if (game.undo()) ctx.audio.play('click'); selected = -1; return; }
        if (b?.id === 'napoveda') { hint = game.moves()[0] ?? []; ctx.audio.play(hint.length ? 'tick' : 'error'); return; }
        if (b?.id === 'michat') { game.shuffle(`${ctx.seed}:${++shuffles}`); ctx.audio.play('rotate'); selected = -1; hint = []; return; }
        if (!p.released) return;
        const i = topAt(p.x, p.y);
        if (i < 0) return;
        if (!game.free(i)) { ctx.audio.play('error'); api.juice.shake(3); return; }
        if (selected < 0 || selected === i) { selected = selected === i ? -1 : i; ctx.audio.play('click'); return; }
        if (game.match(selected, i)) {
          ctx.audio.play('pickup');
          hint = [];
          selected = -1;
          api.score(game.tiles.filter((t) => t.removed).length / 2);
          if (game.cleared()) {
            api.juice.flash(herniPaleta.zluta, 0.2);
            api.finish({ win: true, score: api.elapsedMs() + shuffles * 30_000, stats: { michani: shuffles } });
          }
        } else {
          selected = i;
          ctx.audio.play('click');
        }
      },
      draw(c) {
        const left = game.tiles.filter((t) => !t.removed).length;
        const moves = game.moves().length;
        drawHeader(c, VW, `Zbývá ${left} · tahů k dispozici ${moves}`, formatTime(api.elapsedMs() + shuffles * 30_000), ctx.theme);
        drawPile(c, game, selected, hint, ctx.theme.accent);
        if (api.isFinished()) {
          c.fillStyle = herniPaleta.zluta;
          c.font = '800 26px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Hromada je pryč!', VW / 2, VH / 2);
        } else {
          for (const btn of buttons()) drawButton(c, btn, ctx.theme);
          if (moves === 0) {
            c.fillStyle = withAlpha(herniPaleta.oranzova, 0.9);
            c.font = '600 14px Inter, system-ui, sans-serif';
            c.textAlign = 'left';
            c.fillText('Žádná dvojice — zamíchej (+30 s)', 370, VH - 26);
          }
        }
      },
    };
  });
}

let attract: MahjongGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  attract ??= createMahjong('ukazka');
  const g = attract;
  const want = Math.floor(t * 1.5) % 40;
  while (g.history.length > want) g.undo();
  while (g.history.length < want) { const m = g.moves()[0]; if (!m) break; g.match(m[0], m[1]); }
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / (VW - 40), canvas.height / (VH - 120));
  c.save();
  c.translate((canvas.width - (VW - 40) * scale) / 2 - 10 * scale, (canvas.height - (VH - 120) * scale) / 2 - (OY - 20) * scale);
  c.scale(scale, scale);
  drawPile(c, g, -1, [], '#818CF8');
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
