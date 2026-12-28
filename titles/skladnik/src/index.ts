/** Skladník — šipkami chodíš, do bedny se tlačí. Z = zpět, R = znovu. */

import {
  createMotion, createParticles, createSwipe, ease, mountCanvasGame, drawHeader, drawButton, clickedButton, starsFor,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createSkladnik, LEVELS, type SkladnikGame } from '@vevit-games/rules/skladnik';
import { manifest } from './manifest.js';
import { drawLevel, drawRoom, type Hall } from './render.js';

export { manifest };

const VW = 560;
const VH = 560;
const TOP = 50;

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  b: ['KeyZ', 'Backspace'], x: ['KeyR'],
};

export const controlHints = [
  { action: 'left', label: 'Chůze a tlačení', keys: '← ↑ → ↓ / ťuknutí' },
  { action: 'pointer', label: 'Dojít na pole', keys: 'klik' },
  { action: 'b', label: 'Krok zpět', keys: 'Z' },
  { action: 'x', label: 'Znovu od začátku', keys: 'R' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'] },
  right: [
    { action: 'b', label: 'Zpět', icon: '↶' },
    { action: 'x', label: 'Znovu', icon: '⟲' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na pole = dojít, na bednu vedle = zatlačit' },
  { action: 'pointer', keys: 'švihni', label: 'krok tím směrem' },
];

function geometry(g: SkladnikGame): Hall {
  const { width, height } = g.state.map;
  const cell = Math.floor(Math.min((VW - 30) / width, (VH - TOP - 70) / height));
  return { cell, ox: Math.floor((VW - cell * width) / 2), oy: TOP + Math.floor((VH - TOP - 60 - cell * height) / 2) };
}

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
    const level = (ctx.startLevel ?? 0) % LEVELS.length;
    const game = createSkladnik(level);
    const { input } = ctx;
    const swipe = createSwipe(el, (dir) => {
      input.setVirtual(dir, true);
      input.setVirtual(dir, false);
    });
    const buttons: CanvasButton[] = [
      { id: 'zpet', label: '↶ Zpět', x: VW / 2 - 130, y: VH - 50, w: 120, h: 36 },
      { id: 'znovu', label: '⟲ Znovu', x: VW / 2 + 10, y: VH - 50, w: 120, h: 36 },
    ];
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 200);
    /** Pole, která zbývá dojít po klepnutí, a odpočet do dalšího kroku. */
    let walk: number[] = [];
    let wait = 0;
    let pushing = 0;
    let stuck = new Set<number>();
    const back = (): void => { walk = []; if (game.undo()) { ctx.audio.play('slide', 1.4); stuck = new Set(game.stuck()); } else ctx.audio.play('error'); };
    const again = (): void => { walk = []; game.restart(); stuck = new Set(); ctx.audio.play('rotate'); };
    const step = (dx: number, dy: number): void => {
      const { cell, ox, oy } = geometry(game);
      const { map } = game.state;
      const r = game.move(dx, dy);
      const px = ox + (game.state.player % map.width + 0.5) * cell, py = oy + (Math.floor(game.state.player / map.width) + 0.5) * cell;
      pushing = r === 'push' ? 14 : r ? 0 : pushing;
      if (r) fx.emit({ x: px - dx * cell * 0.5, y: py - dy * cell * 0.5 + cell * 0.2, count: r === 'push' ? 5 : 2, color: '#C9C2B4', speed: 0.7, life: 20, size: 4, shape: 'kruh' });
      else { motion.play('naraz', 0.15); }
      if (r === 'push') {
        const box = game.state.boxes.findIndex((b) => b === game.state.player + dy * map.width + dx);
        const before = stuck.size;
        stuck = new Set(game.stuck());
        if (box >= 0 && game.isGoal(game.state.boxes[box]!)) {
          motion.play(`cil${box}`, 0.35);
          ctx.audio.play('pickup');
          fx.emit({ x: px + dx * cell, y: py + dy * cell, count: 16, color: '#FFE08A', speed: 2.4, life: 30, size: 4, shape: 'jiskra', glow: true });
        } else if (stuck.size > before) ctx.audio.play('error', 0.7);
      }
      if (r === 'push') ctx.audio.play('slide', 0.8);
      else if (r === 'move') ctx.audio.play('tick', 1.6);
      api.score(game.state.moves);
      if (r === 'push' && game.solved()) {
        const par = LEVELS[level]!.par;
        ctx.emit({ type: 'level', index: level, stars: starsFor(game.state.pushes, par, Math.ceil(par * 1.5)) });
        motion.play('konec', 0.4);
        api.finish({ win: true, score: game.state.moves, stats: { posuny: game.state.pushes } });
      }
    };
    return {
      destroy: () => swipe.destroy(),
      update() {
        fx.update();
        if (pushing > 0) pushing--;
        if (api.isFinished()) return;
        if (['left', 'right', 'up', 'down'].some((k) => input.held(k as 'left'))) walk = [];
        if (walk.length > 0 && --wait <= 0) {
          const d = walk.shift()! - game.state.player, w = game.state.map.width;
          wait = 6;
          step(Math.abs(d) === 1 ? d : 0, Math.abs(d) === w ? Math.sign(d) : 0);
        }
        if (input.repeated('left')) step(-1, 0);
        else if (input.repeated('right')) step(1, 0);
        else if (input.repeated('up')) step(0, -1);
        else if (input.repeated('down')) step(0, 1);
        if (input.repeated('b')) back();
        if (input.pressed('x')) again();
        const p = input.pointer;
        const b = clickedButton(p, buttons);
        if (b?.id === 'zpet') back();
        else if (b?.id === 'znovu') again();
        else if (p.released && p.y < VH - 60 && !swipe.swiped()) {
          // Klepnutí na volné pole dojde pěšky, na sousední bednu zatlačí.
          const { cell, ox, oy } = geometry(game);
          const { map, player, boxes } = game.state;
          const x = Math.floor((p.x - ox) / cell), y = Math.floor((p.y - oy) / cell);
          if (x < 0 || y < 0 || x >= map.width || y >= map.height) return;
          const to = y * map.width + x, d = to - player;
          if (boxes.includes(to)) {
            if (Math.abs(d) === 1 || Math.abs(d) === map.width) step(Math.abs(d) === 1 ? d : 0, Math.abs(d) === map.width ? Math.sign(d) : 0);
            else ctx.audio.play('error');
          } else {
            walk = game.route(to) ?? [];
            wait = 0;
            if (walk.length === 0 && to !== player) ctx.audio.play('error');
          }
        }
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        drawRoom(c, VW, VH);
        const s = game.state;
        drawHeader(c, VW, `${level + 1}. ${LEVELS[level]!.name}`, `tahy ${s.moves} · posuny ${s.pushes} (par ${LEVELS[level]!.par})`, ctx.theme);
        drawLevel(c, game, { ...geometry(game), time: ctx.theme.reducedMotion ? 0 : time, motion, accent: ctx.theme.accent, walk: wait, path: walk, stuck, push: pushing > 0 });
        fx.render(c);
        if (stuck.size > 0 && !api.isFinished()) {
          c.fillStyle = '#FFB4B4';
          c.font = '600 13px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('Označená bedna už se nehne, zkus krok zpět.', VW / 2, VH - 64);
        }
        if (api.isFinished()) {
          banner(c, 'Naskladněno!', VH / 2, ease.back(motion.t('konec')), '#8FF0B4');
        } else {
          for (const b of buttons) drawButton(c, b, ctx.theme);
        }
      },
    };
  });
}

const show = createMotion(false);
let shown = 0;
let attract: SkladnikGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const idx = Math.floor(t / 4) % 6;
  if (!attract || attract.state.level !== idx) { attract = createSkladnik(idx); show.clear(); }
  const g = attract;
  // Skladník se jen tak prochází — směr podle času.
  if (Math.floor(t * 3) !== Math.floor((t - 1 / 60) * 3)) {
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
    const [dx, dy] = dirs[Math.floor(t * 3 + Math.sin(t) * 2) & 3]!;
    g.move(dx, dy);
  }
  show.tick(Math.max(0, Math.min(0.05, t - shown)));
  shown = t;
  drawRoom(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / VW, canvas.height / (VH - 110)) * 1.1;
  c.save();
  c.translate((canvas.width - VW * scale) / 2, (canvas.height - (VH - 60) * scale) / 2 - TOP * scale * 0.4);
  c.scale(scale, scale);
  drawLevel(c, g, { ...geometry(g), time: t, motion: show, accent: '#4F7BE8', walk: 0, path: [], stuck: new Set(), push: false });
  c.restore();
}

export const hintAnchor = 'vpravo-nahore' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
