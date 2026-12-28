/** Mahjong páskování — klik na dva stejné volné kameny je odebere. */

import {
  clickedButton, createMotion, createParticles, drawButton, drawHeader, ease, formatTime, mountCanvasGame,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { createMahjong, type MahjongGame, type Tile } from '@vevit-games/rules/mahjong-paskovani';
import { manifest } from './manifest.js';
import { drawPile, drawTable, OY, tileRect } from './render.js';

export { manifest };

const VW = 560;
const VH = 460;

export const keymap: Partial<Keymap> = { b: ['KeyZ', 'Backspace'], a: ['KeyH'], x: ['KeyM'] };

export const controlHints = [
  { action: 'pointer', label: 'Vyber dva stejné volné kameny', keys: 'klik / tap' },
  { action: 'b', label: 'Krok zpět', keys: 'Z' },
  { action: 'a', label: 'Nápověda', keys: 'H' },
  { action: 'x', label: 'Zamíchat (+30 s)', keys: 'M' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na dva stejné volné kameny' },
];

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
    const game = createMahjong(ctx.seed);
    let selected = -1;
    let hint: number[] = [];
    let shuffles = 0;
    let clock = 0;
    let gone: { tile: Tile; at: number }[] = [];
    let hinted = 0;
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 260);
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
        fx.update();
        if (hinted > 0 && --hinted === 0) hint = [];
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        const { input } = ctx;
        const b = clickedButton(p, buttons()) ?? (input.pressed('b') ? { id: 'zpet' } : input.pressed('a') ? { id: 'napoveda' } : input.pressed('x') ? { id: 'michat' } : null);
        if (b?.id === 'zpet') { ctx.audio.play(game.undo() ? 'click' : 'error'); selected = -1; hint = []; gone = []; return; }
        if (b?.id === 'napoveda') { hint = game.moves()[0] ?? []; hinted = 240; ctx.audio.play(hint.length ? 'tick' : 'error'); return; }
        if (b?.id === 'michat') { game.shuffle(`${ctx.seed}:${++shuffles}`); ctx.audio.play('rotate'); selected = -1; hint = []; gone = []; motion.play('michani', 0.7); return; }
        if (!p.released) return;
        const i = topAt(p.x, p.y);
        if (i < 0) return;
        if (!game.free(i)) { ctx.audio.play('error'); api.juice.shake(3); return; }
        if (selected < 0 || selected === i) { selected = selected === i ? -1 : i; ctx.audio.play('click'); return; }
        const pair = [selected, i].map((k) => ({ ...game.tiles[k]! }));
        if (game.match(selected, i)) {
          for (const tile of pair) {
            const [x, y, w, h] = tileRect(tile);
            gone.push({ tile, at: clock });
            fx.emit({ x: x + w / 2, y: y + h / 2, count: 9, color: '#FFE9A3', speed: 2.2, life: 28, size: 4, shape: 'jiskra', glow: true });
          }
          ctx.audio.play('pickup');
          hint = [];
          selected = -1;
          api.score(game.tiles.filter((t) => t.removed).length / 2);
          if (game.cleared()) {
            motion.play('konec', 0.4, 0.3);
            api.finish({ win: true, score: api.elapsedMs() + shuffles * 30_000, stats: { michani: shuffles } });
          }
        } else {
          selected = i;
          ctx.audio.play('click');
        }
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        clock = time;
        gone = gone.filter((q) => time - q.at < 0.5);
        drawTable(c, VW, VH);
        const left = game.tiles.filter((t) => !t.removed).length;
        const moves = game.moves().length;
        drawHeader(c, VW, `Zbývá ${left} · tahů k dispozici ${moves}`, formatTime(api.elapsedMs() + shuffles * 30_000), ctx.theme);
        const { x, y } = ctx.input.pointer;
        drawPile(c, game, { selected, hover: api.isFinished() ? -1 : topAt(x, y), hint, time: ctx.theme.reducedMotion ? 0 : time, motion, gone: ctx.theme.reducedMotion ? [] : gone });
        fx.render(c);
        if (api.isFinished()) {
          banner(c, 'Hromada je pryč!', VH / 2, ease.back(motion.t('konec')), '#FFE27A');
        } else {
          for (const btn of buttons()) drawButton(c, btn, ctx.theme);
          if (moves === 0) {
            c.fillStyle = '#FFD08A';
            c.font = '600 14px Inter, system-ui, sans-serif';
            c.textAlign = 'left';
            c.fillText('Žádná dvojice, zamíchej (+30 s)', 370, VH - 26);
          }
        }
      },
    };
  });
}

const show = createMotion(true);
let attract: MahjongGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  attract ??= createMahjong('ukazka');
  const g = attract;
  const want = Math.floor(t * 1.5) % 40;
  while (g.history.length > want) g.undo();
  while (g.history.length < want) { const m = g.moves()[0]; if (!m) break; g.match(m[0], m[1]); }
  drawTable(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / (VW - 40), canvas.height / (VH - 120));
  c.save();
  c.translate((canvas.width - (VW - 40) * scale) / 2 - 10 * scale, (canvas.height - (VH - 120) * scale) / 2 - (OY - 20) * scale);
  c.scale(scale, scale);
  drawPile(c, g, { selected: -1, hover: -1, hint: g.moves()[0] ?? [], time: t, motion: show, gone: [] });
  c.restore();
}

export const hintAnchor = 'vpravo-dole' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints, hintAnchor };
