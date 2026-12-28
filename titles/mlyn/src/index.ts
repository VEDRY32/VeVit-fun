/** Mlýn — klik na bod položí / vybere / přesune kámen; po mlýnu klik na soupeřův kámen. */

import {
  banner, createMotion, createParticles, drawHeader, ease, mountCanvasGame,
  type GameContext, type GameInstance, type GameModule, type Motion,
} from '@vevit-games/engine';
import { aiMove, aiThink, DRAW_AFTER, initial, legalMoves, MILLS, onBoard, play, POINTS, result, type Level, type MlynMove, type MlynState } from '@vevit-games/rules/mlyn';
import { manifest } from './manifest.js';
import { drawBoard, drawMills, drawStone, drawTable, drawTrays, MID, pos, R, ring, target, trayPos, VH, VW } from './render.js';

export { manifest };

export const controlHints = [
  { action: 'pointer', label: 'Položit nebo posunout kámen', keys: 'klik / tap' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'položit nebo vybrat kámen' },
];

const FLY = 0.34;
const TAKE = 0.5;
/** Kolik kousků rozmýšlení se vejde do jednoho kroku. */
const THINK = 6;
const RED = '#F2685F';

/** Tah a sebrání jsou dvě animace za sebou; vrátí délku v sekundách. */
function schedule(motion: Motion, m: MlynMove, placed: boolean): number {
  if (!placed) motion.play('tah', FLY);
  const start = placed ? 0 : FLY;
  if (m.remove >= 0) motion.play('odchod', TAKE, start + (placed ? 0 : 0.35));
  return start + (m.remove >= 0 ? TAKE + (placed ? 0 : 0.35) : 0);
}

const millsAt = (board: number[], i: number): number[][] => MILLS.filter((m) => m.includes(i) && m.every((j) => board[j] === board[i] && board[j] !== 0));

interface View { board: number[]; hand: [number, number]; move: MlynMove | null; who: number }

/** Kameny na desce; letící kámen přichází ze žlábku nebo ze starého místa. */
function drawStones(c: CanvasRenderingContext2D, v: View, motion: Motion, lifted: number): void {
  const m = v.move, moving = m && motion.running('tah');
  v.board.forEach((who, i) => {
    if (!who || (moving && i === m.to)) return;
    const [x, y] = pos(i);
    drawStone(c, who, x, y, motion.to(`zved${i}`, i === lifted ? 0.6 : 0, 16));
  });
  if (!m) return;
  if (m.remove >= 0 && motion.running('odchod')) {
    const [x, y] = pos(m.remove), t = motion.t('odchod');
    const other = v.who === 1 ? 2 : 1;
    // Sebraný kámen odletí ke hráči, který mlýn uzavřel.
    const [tx, ty] = trayPos(v.who, 4);
    const k = ease.inOut(t);
    drawStone(c, other, x + (tx - x) * k, y + (ty - y) * k, Math.sin(Math.PI * Math.min(1, t * 1.2)) * 1.2, 1 - k * 0.45, 1 - Math.max(0, t - 0.7) / 0.3);
  }
  if (moving) {
    const t = ease.inOut(motion.t('tah'));
    const [x0, y0] = m.from >= 0 ? pos(m.from) : trayPos(v.who, v.hand[v.who - 1]!), [x1, y1] = pos(m.to);
    const far = m.from < 0 || Math.hypot(x1 - x0, y1 - y0) > 170;
    drawStone(c, v.who, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, Math.sin(Math.PI * t) * (far ? 1.1 : 0.25), m.from < 0 ? 0.5 + t * 0.5 : 1);
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const twoPlayers = ctx.mode === 'dva';
    const level = (['lehka', 'stredni', 'tezka'].includes(ctx.mode) ? ctx.mode : 'stredni') as Level;
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 160);
    let s = initial();
    let moves = legalMoves(s);
    let selected = -1;
    /** Mlýn je uzavřený, čeká se na výběr kamene; `move` už je vidět na desce. */
    let pending: { from: number; to: number } | null = null;
    let shown: MlynMove | null = null;
    let mover = 1;
    let fresh: number[][] = [];
    let wait = 0;
    let after: { at: number; run: () => void }[] = [];
    let tick = 0;
    let mind: ReturnType<typeof aiThink> | null = null;
    let over = false;
    const later = (seconds: number, run: () => void): void => { after.push({ at: tick + Math.round((ctx.theme.reducedMotion ? 0 : seconds) * 60), run }); };

    const settle = (board: number[], to: number): void => {
      ctx.audio.play('place');
      fresh = millsAt(board, to);
      if (!fresh.length) return;
      motion.play('mlyn', 0.9);
      ctx.audio.play('clear');
      for (const m of fresh) for (const j of m) { const [x, y] = pos(j); fx.emit({ x, y, count: 7, color: '#FFD98A', speed: 2.4, life: 30, size: 3, shape: 'jiskra', glow: true }); }
    };
    const doMove = (m: MlynMove, placed: boolean): void => {
      mover = s.turn;
      s = play(s, m);
      moves = legalMoves(s);
      shown = m;
      selected = -1;
      pending = null;
      mind = null;
      const end = schedule(motion, m, placed);
      const withStone = s.board.slice();
      if (!placed) later(FLY, () => settle(withStone, m.to));
      if (m.remove >= 0) {
        later(end - TAKE, () => {
          const [x, y] = pos(m.remove);
          ctx.audio.play('hit');
          api.juice.shake(4, 0.2);
          fx.emit({ x, y, count: 14, color: mover === 1 ? '#6B7382' : '#E4DDD0', speed: 2.6, life: 28, size: 4, gravity: 0.1, shape: 'ulomek' });
        });
      }
      wait = Math.round((ctx.theme.reducedMotion ? 0.3 : end) * 60) + 12;
      api.score(9 - onBoard(s, 2) - s.hand[1]);
      over = result(s) != null;
      if (over) wait += 50;
    };
    return {
      update() {
        tick++;
        fx.update();
        const due = after.filter((q) => q.at <= tick);
        if (due.length) { after = after.filter((q) => q.at > tick); due.forEach((q) => q.run()); }
        if (api.isFinished()) return;
        if (over) {
          if (--wait <= 0) { const r = result(s); api.finish({ win: twoPlayers ? true : r === 1, score: (9 - onBoard(s, 2) - s.hand[1]) * 10 + onBoard(s, 1) }); }
          return;
        }
        if (!twoPlayers && s.turn !== 1) {
          wait--;
          mind ??= aiThink(s, level, ctx.seed);
          for (let k = 0; k < THINK; k++) {
            const r = mind.next();
            if (!r.done) continue;
            if (wait > 0) { const m = r.value; mind = (function* () { return m; })(); } else if (r.value) doMove(r.value, false);
            break;
          }
          return;
        }
        const p = ctx.input.pointer;
        if (!p.released) return;
        const i = POINTS.findIndex((_, k) => { const [x, y] = pos(k); return Math.hypot(x - p.x, y - p.y) < 30; });
        if (i < 0) return;
        if (pending) {
          const m = moves.find((mv) => mv.from === pending!.from && mv.to === pending!.to && mv.remove === i);
          if (m) doMove(m, true);
          else { ctx.audio.play('error'); if (s.board[i] === (s.turn === 1 ? 2 : 1)) motion.play('chranen', 1.8); }
          return;
        }
        const placing = s.hand[s.turn - 1]! > 0;
        const from = placing ? -1 : selected;
        if (placing || selected >= 0) {
          const options = moves.filter((mv) => mv.from === from && mv.to === i);
          if (options.length === 1 && options[0]!.remove < 0) { doMove(options[0]!, false); return; }
          if (options.length > 0) {
            // Kámen dosedne a mlýn se rozsvítí hned, sebrání si hráč vybere potom.
            pending = { from, to: i };
            mover = s.turn;
            shown = { from, to: i, remove: -1 };
            motion.play('tah', FLY);
            selected = -1;
            const board = s.board.map((v, k) => (k === i ? s.turn : k === from ? 0 : v));
            later(FLY, () => settle(board, i));
            return;
          }
        }
        if (!placing && s.board[i] === s.turn) {
          if (selected === i) { selected = -1; return; }
          if (moves.some((mv) => mv.from === i)) { selected = i; ctx.audio.play('click'); return; }
        }
        ctx.audio.play('error');
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        const r = result(s);
        const who = s.turn === 1 ? 'bílý' : 'tmavý';
        const human = (twoPlayers || s.turn === 1) && !over;
        const placing = s.hand[s.turn - 1]! > 0;
        const status = r != null ? (r === 0 ? 'Remíza' : `${r === 1 ? 'Bílý' : 'Tmavý'} vyhrál`)
          : pending ? 'Mlýn! Seber kámen' : human ? `Na tahu ${who}` : 'Počítač přemýšlí…';
        const still = ctx.theme.reducedMotion ? 0 : time;
        drawTable(c);
        drawHeader(c, VW, `Bílý ${onBoard(s, 1) + s.hand[0]} · Tmavý ${onBoard(s, 2) + s.hand[1]}`, status, ctx.theme);
        drawBoard(c);
        const hand: [number, number] = [...s.hand];
        const board = pending ? s.board.map((v, k) => (k === pending!.to ? s.turn : k === pending!.from ? 0 : v)) : s.board;
        if (pending && pending.from < 0) hand[s.turn - 1]!--;
        const stage = placing ? `Pokládání, zbývá ${hand[s.turn - 1]}` : onBoard(s, s.turn) === 3 ? 'Tři kameny: smíš skákat kamkoliv' : 'Posouvání po čarách';
        c.font = '600 13px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#C9B28F';
        if (!over) c.fillText(!placing && s.quiet >= DRAW_AFTER - 12 ? `Do remízy zbývá ${DRAW_AFTER - s.quiet} tahů` : stage, VW / 2, VH - 16);
        drawTrays(c, hand, over ? 0 : s.turn);
        if (!motion.running('tah')) drawMills(c, board, fresh, motion.t('mlyn'));
        drawStones(c, { board, hand, move: shown, who: mover }, motion, selected);
        if (human) {
          const p = ctx.input.pointer;
          if (pending) {
            for (const m of moves) if (m.from === pending.from && m.to === pending.to) ring(c, m.remove, RED, 0.7 + 0.3 * Math.sin(still * 6), Math.sin(still * 6) * 1.5);
          } else if (placing || selected >= 0) {
            const spots = new Set(moves.filter((m) => m.from === (placing ? -1 : selected)).map((m) => m.to));
            for (const i of spots) { const [x, y] = pos(i); target(c, i, s.turn, Math.hypot(x - p.x, y - p.y) < R + 6, still); }
          } else for (const i of new Set(moves.map((m) => m.from))) ring(c, i, '#7DE0B0', 0.55);
        }
        fx.render(c);
        const note = motion.t('chranen');
        if (note < 1) banner(c, VW / 2, MID, 'Kámen je v mlýně', 'Sebrat jde jen kámen s červeným kroužkem.', Math.min(1, note * 10, (1 - note) * 8), RED);
        if (r != null) banner(c, VW / 2, MID, r === 0 ? 'Remíza' : `${r === 1 ? 'Bílý' : 'Tmavý'} vyhrál`, r === 0 ? 'Dlouho nikdo nic nesebral.' : 'Soupeř nemá čím táhnout.', ease.back(Math.max(0, Math.min(1, (45 - wait) / 20))), '#FFD76A');
      },
    };
  });
}

let attract: MlynState | null = null;
let attractView: View | null = null;
let attractTick = -1;
let attractTime = 0;
let show = createMotion();
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract) {
    attract = initial();
    for (let k = 0; k < 13; k++) { const m = aiMove(attract, 'stredni', `z${k}`); if (m) attract = play(attract, m); }
  }
  show.tick(Math.max(0, Math.min(0.1, t - attractTime)));
  attractTime = t;
  const beat = Math.floor(t * 0.7);
  if (beat !== attractTick) {
    attractTick = beat;
    if (result(attract) != null) { attract = initial(); show = createMotion(); }
    const who = attract.turn, m = aiMove(attract, 'stredni', `u${beat}`);
    if (m) { attract = play(attract, m); schedule(show, m, false); }
    attractView = { board: attract.board, hand: attract.hand, move: m, who };
  }
  drawTable(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / 520;
  c.save();
  c.translate(canvas.width / 2 - (VW / 2) * scale, canvas.height / 2 - MID * scale);
  c.scale(scale, scale);
  drawBoard(c);
  drawMills(c, attract.board, [], 1);
  if (attractView) drawStones(c, attractView, show, -1);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
