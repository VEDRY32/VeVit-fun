/** Vodovod — otáčení trubek proti času. */

import {
  mountCanvasGame, drawHeader, herniPaleta, paleta, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createVodovod, N, E, S, W, type VodovodGame } from '@vevit-games/rules/vodovod';
import { manifest } from './manifest.js';

export { manifest };

const VW = 640;
const VH = 520;
const TOP = 56;

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  a: ['Space', 'Enter'], b: ['KeyF'],
};

export const controlHints = [
  { action: 'pointer', label: 'Otočit trubku', keys: 'klik / tap' },
  { action: 'left', label: 'Kurzor', keys: '← ↑ → ↓' },
  { action: 'a', label: 'Otočit', keys: 'mezerník' },
  { action: 'b', label: 'Pustit vodu hned (bonus)', keys: 'F' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'b', label: 'Pustit vodu', icon: '💧' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na trubku = otočit' },
];

interface Layout { cell: number; ox: number; oy: number }

function layout(game: VodovodGame): Layout {
  const s = game.state;
  const cell = Math.floor(Math.min((VW - 80) / s.width, (VH - TOP - 56) / s.height));
  return { cell, ox: Math.floor((VW - cell * s.width) / 2), oy: TOP + Math.floor((VH - TOP - 50 - cell * s.height) / 2) };
}

const WATER = herniPaleta.tyrkys;

function drawPipe(c: CanvasRenderingContext2D, mask: number, x: number, y: number, size: number, color: string, width: number): void {
  const cx = x + size / 2, cy = y + size / 2;
  c.save();
  c.beginPath();
  c.rect(x, y, size, size);
  c.clip();
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = 'round';
  c.beginPath();
  if (mask & N) { c.moveTo(cx, cy); c.lineTo(cx, y); }
  if (mask & E) { c.moveTo(cx, cy); c.lineTo(x + size, cy); }
  if (mask & S) { c.moveTo(cx, cy); c.lineTo(cx, y + size); }
  if (mask & W) { c.moveTo(cx, cy); c.lineTo(x, cy); }
  c.stroke();
  c.restore();
}

function drawBoard(c: CanvasRenderingContext2D, game: VodovodGame, cursor: number, accent: string, time: number): void {
  const s = game.state;
  const { cell, ox, oy } = layout(game);
  // Přítok a odtok.
  c.fillStyle = WATER;
  c.fillRect(ox - 22, oy + s.sourceRow * cell + cell * 0.38, 22, cell * 0.24);
  c.fillStyle = withAlpha(WATER, 0.35);
  c.fillRect(ox + s.width * cell, oy + s.drainRow * cell + cell * 0.38, 22, cell * 0.24);
  for (let i = 0; i < s.tiles.length; i++) {
    const x = ox + (i % s.width) * cell;
    const y = oy + Math.floor(i / s.width) * cell;
    c.fillStyle = s.leak === i ? withAlpha(herniPaleta.cervena, 0.5) : (i + Math.floor(i / s.width)) % 2 ? herniPaleta.kamenTmavy : '#22252B';
    c.fillRect(x + 1, y + 1, cell - 2, cell - 2);
    const mask = s.tiles[i]!;
    drawPipe(c, mask, x, y, cell, '#5B6170', cell * 0.3);
    drawPipe(c, mask, x, y, cell, '#2A2E36', cell * 0.18);
    if (s.fill[i]! > 0) drawPipe(c, mask, x, y, cell, WATER, cell * 0.18);
    else if (i === s.head) {
      // Částečně naplněný dílek: voda postupuje od vstupu ke středu a dál.
      c.save();
      c.beginPath();
      const p = s.headProgress;
      const from = s.headFrom;
      const fx = from === W ? x : from === E ? x + cell * (1 - p) : x;
      const fy = from === N ? y : from === S ? y + cell * (1 - p) : y;
      const fw = from === W || from === E ? cell * p : cell;
      const fh = from === N || from === S ? cell * p : cell;
      c.rect(fx, fy, fw, fh);
      c.clip();
      drawPipe(c, mask, x, y, cell, WATER, cell * 0.18);
      c.restore();
    }
    if (i === cursor) {
      c.strokeStyle = accent;
      c.lineWidth = 3;
      c.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
    }
  }
  if (s.levelDone > 0) {
    c.fillStyle = withAlpha(paleta.noc, 0.6);
    c.fillRect(0, VH / 2 - 40, VW, 80);
    c.fillStyle = paleta.zelena;
    c.font = '800 30px Inter, system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(`Úroveň ${s.level + 1} hotová!`, VW / 2, VH / 2 + Math.sin(time * 6) * 2);
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const game = createVodovod(ctx.seed);
    const { input } = ctx;
    let cursor = -1;
    let lastFilled = 0;
    let lastLevel = 0;
    return {
      update() {
        if (api.isFinished()) return;
        const s = game.state;
        const p = input.pointer;
        const { cell, ox, oy } = layout(game);
        if (p.released) {
          const cx = Math.floor((p.x - ox) / cell), cy = Math.floor((p.y - oy) / cell);
          if (cx >= 0 && cy >= 0 && cx < s.width && cy < s.height) {
            cursor = cy * s.width + cx;
            ctx.audio.play(game.rotate(cursor) ? 'rotate' : 'error');
          } else if (p.y > VH - 44 && s.countdown > 0) {
            game.hurry();
            ctx.audio.play('click');
          }
        }
        const move = (dx: number, dy: number): void => {
          if (cursor < 0) { cursor = s.sourceRow * s.width; return; }
          const x = Math.max(0, Math.min(s.width - 1, (cursor % s.width) + dx));
          const y = Math.max(0, Math.min(s.height - 1, Math.floor(cursor / s.width) + dy));
          cursor = y * s.width + x;
          ctx.audio.play('tick', 1.4);
        };
        if (input.repeated('left')) move(-1, 0);
        if (input.repeated('right')) move(1, 0);
        if (input.repeated('up')) move(0, -1);
        if (input.repeated('down')) move(0, 1);
        if (input.pressed('a') && cursor >= 0) ctx.audio.play(game.rotate(cursor) ? 'rotate' : 'error');
        if (input.pressed('b')) game.hurry();

        game.step();
        if (s.filled !== lastFilled) {
          lastFilled = s.filled;
          ctx.audio.play('tick', 0.7 + Math.min(1, s.filled / 30));
        }
        if (s.levelDone === 89) { ctx.audio.play('clear'); api.juice.flash(WATER, 0.25); }
        if (s.level !== lastLevel) { lastLevel = s.level; lastFilled = 0; cursor = -1; ctx.audio.play('levelUp'); }
        api.score(s.score);
        if (s.over) {
          api.juice.shake(8);
          api.finish({ win: false, score: s.score, stats: { uroven: s.level + 1 } });
        }
      },
      draw(c, time) {
        const s = game.state;
        const right = s.countdown > 0 ? `voda za ${Math.ceil(s.countdown / 60)} s` : s.fast ? 'zrychleno ×' : 'teče…';
        drawHeader(c, VW, `Úroveň ${s.level + 1} · ${s.score}`, right, ctx.theme);
        drawBoard(c, game, cursor, ctx.theme.accent, time);
        if (s.countdown > 0 && !api.isFinished()) {
          c.fillStyle = ctx.theme.textMuted;
          c.font = '500 14px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Ťukni sem nebo F = pustit vodu hned (bonus za ušetřený čas)', VW / 2, VH - 18);
        }
        if (api.isFinished()) {
          c.fillStyle = herniPaleta.cervena;
          c.font = '800 28px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Vytéká to!', VW / 2, VH - 22);
        }
      },
    };
  });
}

let attract: VodovodGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  attract ??= createVodovod('ukazka');
  const g = attract;
  if (g.state.over || g.state.level > 0) attract = createVodovod(`ukazka${Math.floor(t)}`);
  g.hurry();
  if (Math.floor(t * 60) % 2 === 0) g.step();
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.save();
  const scale = Math.min(canvas.width / VW, canvas.height / VH) * 1.15;
  c.translate((canvas.width - VW * scale) / 2, (canvas.height - VH * scale) / 2 - TOP * scale * 0.5);
  c.scale(scale, scale);
  drawBoard(c, g, -1, '#818CF8', t);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
