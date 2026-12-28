/** Spojovačka — tažením od barevného bodu kreslíš čáru. */

import {
  clickedButton, createMotion, createParticles, drawButton, drawHeader, ease, formatTime, herniPaleta, mountCanvasGame,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { createSpojovacka, type SpojovackaGame } from '@vevit-games/rules/spojovacka';
import { manifest } from './manifest.js';
import { drawBoard, drawFill, drawRoom } from './render.js';

export { manifest };

const VW = 520;
const VH = 610;
const BOARD = 480;
const BX = 20;
const BY = 64;
export const COLORS = [
  herniPaleta.cervena, herniPaleta.modra, herniPaleta.zelena, herniPaleta.zluta, herniPaleta.oranzova, herniPaleta.fialova,
  herniPaleta.tyrkys, herniPaleta.ruzova, herniPaleta.limetka, herniPaleta.hneda, '#F4F4F5', herniPaleta.indigo,
];

export const keymap: Partial<Keymap> = { b: ['KeyZ', 'Backspace'] };

export const controlHints = [
  { action: 'pointer', label: 'Táhni od barevné tečky', keys: 'myš / prst' },
  { action: 'b', label: 'Krok zpět', keys: 'Z' },
];

export const touchHints = [
  { action: 'pointer', keys: 'táhni', label: 'od barevné tečky k druhé' },
];

const SIZES: Record<string, number> = { male: 5, stredni: 7, velke: 9, denni: 7 };

const undoButton: CanvasButton = { id: 'zpet', label: '↶ Zpět', x: BX, y: VH - 48, w: 104, h: 34 };

function banner(c: CanvasRenderingContext2D, text: string, y: number, k: number, color: string): void {
  c.save();
  c.translate(VW / 2, y);
  c.scale(k, k);
  c.font = '800 26px Inter, system-ui, sans-serif';
  const w = c.measureText(text).width + 56;
  c.fillStyle = 'rgba(10,16,26,0.82)';
  c.beginPath(); c.roundRect(-w / 2, -28, w, 56, 16); c.fill();
  c.strokeStyle = color; c.lineWidth = 2; c.stroke();
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 0, 1);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const size = SIZES[ctx.mode] ?? 7;
    const game = createSpojovacka(ctx.seed, size);
    const cell = BOARD / size;
    let dragging = false;
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 240);
    const linked = game.puzzle.pairs.map(() => false);
    let last = { x: 0, y: 0 };
    let active = -1;
    let doneAt = 0;
    /** Zahraje a rozsvítí spoje, které přibyly; vrátí jejich počet. */
    const refresh = (): number => {
      game.puzzle.pairs.forEach((pair, col) => {
        const now = game.connected(col);
        if (now && !linked[col]) {
          motion.play(`spoj${col}`, 0.5);
          ctx.audio.play('pickup', 0.9 + linked.filter(Boolean).length * 0.06);
          for (const i of pair) fx.emit({ x: BX + (i % size + 0.5) * cell, y: BY + (Math.floor(i / size) + 0.5) * cell, count: 10, color: COLORS[col]!, speed: 2.4, life: 26, size: 4, shape: 'jiskra', glow: true });
        }
        linked[col] = now;
      });
      return linked.filter(Boolean).length;
    };
    const cellAt = (x: number, y: number): number => {
      const cx = Math.floor((x - BX) / cell), cy = Math.floor((y - BY) / cell);
      return cx >= 0 && cy >= 0 && cx < size && cy < size ? cy * size + cx : -1;
    };
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        fx.update();
        if (!p.down && (ctx.input.pressed('b') || clickedButton(p, [undoButton]))) {
          ctx.audio.play(game.undo() ? 'click' : 'error');
          api.score(refresh());
          return;
        }
        if (p.pressed) {
          const c = cellAt(p.x, p.y);
          active = c >= 0 ? game.begin(c) : -1;
          dragging = active >= 0;
          last = { x: p.x, y: p.y };
          if (dragging) ctx.audio.play('click');
        }
        if (dragging && p.down) {
          // Rychlý tah přeskočí pole, proto se projde celá úsečka od minula.
          const steps = Math.max(1, Math.ceil(Math.hypot(p.x - last.x, p.y - last.y) / (cell * 0.3)));
          for (let k = 1; k <= steps; k++) {
            const c = cellAt(last.x + ((p.x - last.x) * k) / steps, last.y + ((p.y - last.y) * k) / steps);
            if (c >= 0 && game.extend(c)) ctx.audio.play('tick', 1.2 + Math.min(0.8, game.paths[active]!.length * 0.05));
          }
          last = { x: p.x, y: p.y };
          refresh();
        }
        if (p.released && dragging) {
          dragging = false;
          active = -1;
          game.end();
          api.score(refresh());
          if (game.solved()) {
            doneAt = 1;
            motion.play('konec', 0.4);
            api.finish({ win: true, score: api.elapsedMs(), stats: { tahy: game.moves } });
          }
        }
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        drawRoom(c, VW, VH);
        const filled = game.paths.reduce((n, p) => n + p.length, 0);
        const connected = game.puzzle.pairs.filter((_, col) => game.connected(col)).length;
        drawHeader(c, VW, `${connected}/${game.puzzle.pairs.length} spojeno · ${Math.round((filled / (size * size)) * 100)} %`, formatTime(api.elapsedMs()), ctx.theme);
        const p = ctx.input.pointer;
        drawBoard(c, game, { bx: BX, by: BY, board: BOARD, colors: COLORS, time: ctx.theme.reducedMotion ? 0 : time, motion, active, hover: api.isFinished() ? -1 : cellAt(p.x, p.y), letters: ctx.theme.colorblind, done: doneAt });
        fx.render(c);
        drawFill(c, BX + 120, VH - 37, BOARD - 120, motion.to('plno', filled / (size * size), 9), herniPaleta.zelena);
        if (!api.isFinished()) drawButton(c, undoButton, ctx.theme);
        if (!api.isFinished() && connected === game.puzzle.pairs.length && filled < size * size) {
          c.fillStyle = '#FFE9A8';
          c.font = '600 13px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('Všechno spojeno, ještě vyplň prázdná pole.', BX + 120 + (BOARD - 120) / 2, VH - 12);
        }
        if (doneAt) banner(c, 'Celá deska pod proudem!', VH / 2, ease.back(motion.t('konec')), '#8FF0B4');
      },
    };
  });
}

const still = createMotion(true);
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
  drawRoom(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 24);
  c.save();
  c.translate((canvas.width - BOARD * scale) / 2 - BX * scale, (canvas.height - BOARD * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawBoard(c, g, { bx: BX, by: BY, board: BOARD, colors: COLORS, time: t, motion: still, active: -1, hover: -1, letters: false, done: 0 });
  c.restore();
}

export const hintAnchor = 'vpravo-dole' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints, hintAnchor };
