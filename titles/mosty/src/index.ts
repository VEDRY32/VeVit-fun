/** Mosty — táhni z ostrova směrem k sousedovi, každé táhnutí přidá most. */

import {
  clickedButton, createMotion, createParticles, drawButton, drawHeader, ease, formatTime, mountCanvasGame,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { createMosty, type MostyGame } from '@vevit-games/rules/mosty';
import { manifest } from './manifest.js';
import { drawBoard, drawRoom, geometry } from './render.js';

export { manifest };

const VW = 540;
const VH = 632;
const BOARD = 500;
const BX = 20;
const BY = 64;

export const keymap: Partial<Keymap> = { b: ['KeyZ', 'Backspace'] };

export const controlHints = [
  { action: 'pointer', label: 'Táhni z ostrova k sousedovi = most', keys: 'myš / prst' },
  { action: 'pointer', label: 'Třetí táhnutí most zase zruší', keys: '' },
  { action: 'b', label: 'Krok zpět', keys: 'Z' },
];

export const touchHints = [
  { action: 'pointer', keys: 'táhni', label: 'z ostrova k sousedovi = most' },
];

const MODES: Record<string, [number, number]> = { male: [7, 9], stredni: [9, 14], velke: [11, 20], denni: [9, 14] };

const PLACE = { bx: BX, by: BY, board: BOARD };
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
    const [size, count] = MODES[ctx.mode] ?? MODES.stredni!;
    const game = createMosty(ctx.seed, size, size, count);
    const { cell, pos } = geometry(game, PLACE);
    let from = -1;
    let sx = 0, sy = 0;
    let blocked = -1;
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 240);
    const full = (i: number): boolean => game.bridgesAt(i) === game.puzzle.islands[i]!.need;
    /** Kam míří tah: přímo na ostrov, nebo k sousedovi ve směru tažení. */
    const aim = (): number => {
      const p = ctx.input.pointer;
      const target = islandAt(p.x, p.y);
      if (target >= 0 && target !== from) return game.puzzle.edges.some((e) => (e.a === from && e.b === target) || (e.b === from && e.a === target)) ? target : -1;
      const dx = p.x - sx, dy = p.y - sy;
      if (Math.hypot(dx, dy) <= cell * 0.3) return -1;
      return Math.abs(dx) > Math.abs(dy) ? game.neighbor(from, Math.sign(dx), 0) : game.neighbor(from, 0, Math.sign(dy));
    };
    const islandAt = (x: number, y: number): number =>
      game.puzzle.islands.findIndex((_, i) => { const [px, py] = pos(i); return Math.hypot(px - x, py - y) < cell * 0.5; });
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        fx.update();
        if (!p.down && (ctx.input.pressed('b') || clickedButton(p, [undoButton]))) {
          ctx.audio.play(game.undo() ? 'click' : 'error');
          api.score(game.puzzle.islands.filter((_, i) => full(i)).length);
          return;
        }
        if (p.pressed) { from = islandAt(p.x, p.y); sx = p.x; sy = p.y; }
        if (p.released && from >= 0) {
          const to = aim();
          if (to >= 0) {
            const wasFull = [full(from), full(to)];
            const block = game.blocker(from, to);
            const k = game.puzzle.edges.findIndex((e) => (e.a === from && e.b === to) || (e.b === from && e.a === to));
            if (game.cycle(from, to)) {
              const n = game.counts[k]!;
              ctx.audio.play(n ? 'place' : 'splash', n ? 0.9 + n * 0.1 : 1);
              motion.play(`most${k}`, 0.35);
              const [ax, ay] = pos(from), [bx, by] = pos(to);
              fx.emit({ x: (ax + bx) / 2, y: (ay + by) / 2, count: n ? 8 : 18, color: n ? '#E8C48A' : '#CFF3FF', speed: 2, life: 26, size: 4, gravity: 0.06, shape: n ? 'ulomek' : 'kruh' });
              [from, to].forEach((i, q) => { if (full(i) && !wasFull[q]) { motion.play(`hotovo${i}`, 0.45); ctx.audio.play('pickup', 1.1); } });
            } else {
              ctx.audio.play('error');
              blocked = block;
              motion.play(`most${block}`, 0.5);
            }
            const done = game.puzzle.islands.filter((q, i) => game.bridgesAt(i) === q.need).length;
            api.score(done);
            if (game.solved()) {
              motion.play('konec', 0.4);
              api.finish({ win: true, score: api.elapsedMs(), stats: { tahy: game.moves } });
            }
          }
          from = -1;
        }
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        drawRoom(c, VW, VH);
        const done = game.puzzle.islands.filter((q, i) => game.bridgesAt(i) === q.need).length;
        drawHeader(c, VW, `Ostrovy ${done}/${game.puzzle.islands.length}`, formatTime(api.elapsedMs()), ctx.theme);
        const p = ctx.input.pointer;
        const to = from >= 0 && p.down ? aim() : -1;
        if (blocked >= 0 && motion.t(`most${blocked}`) >= 1) blocked = -1;
        drawBoard(c, game, { ...PLACE, time: ctx.theme.reducedMotion ? 0 : time, motion, from: p.down ? from : -1, to, blocked, hover: api.isFinished() ? -1 : islandAt(p.x, p.y), accent: ctx.theme.accent });
        fx.render(c);
        if (api.isFinished()) banner(c, 'Všechny ostrovy propojené!', VH / 2, ease.back(motion.t('konec')), '#8FF0B4');
        else {
          drawButton(c, undoButton, ctx.theme);
          const over = game.puzzle.islands.some((q, i) => game.bridgesAt(i) > q.need);
          c.fillStyle = over ? '#FFB4B4' : '#CFE9F5';
          c.font = '500 14px Inter, system-ui, sans-serif';
          c.textAlign = 'left';
          c.textBaseline = 'middle';
          c.fillText(over ? 'Na některém ostrově je mostů moc.' : done === game.puzzle.islands.length ? 'Čísla sedí, ale ostrovy ještě nejsou všechny spojené.' : 'Mosty se nesmí křížit a vše musí být spojené.', BX + 122, VH - 30);
        }
      },
    };
  });
}

const still = createMotion(true);
let attract: MostyGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  attract ??= createMosty('ukazka', 7, 7, 9);
  const g = attract;
  const step = Math.floor(t * 1.5) % (g.puzzle.edges.length + 4);
  g.puzzle.edges.forEach((_, k) => { g.counts[k] = k < step ? g.puzzle.solution[k]! : 0; });
  drawRoom(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 16);
  c.save();
  c.translate((canvas.width - BOARD * scale) / 2 - BX * scale, (canvas.height - BOARD * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawBoard(c, g, { ...PLACE, time: t, motion: still, from: -1, to: -1, blocked: -1, hover: -1, accent: '#818CF8' });
  c.restore();
}

export const hintAnchor = 'vpravo-dole' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints, hintAnchor };
