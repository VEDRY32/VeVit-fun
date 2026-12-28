/** Reversi — klik na zvýrazněné pole položí kámen. */

import {
  banner, createMotion, drawHeader, ease, mountCanvasGame,
  type GameContext, type GameInstance, type GameModule, type Motion,
} from '@vevit-games/engine';
import { aiMove, aiThink, count, flips, gameOver, initial, legalMoves, play, type Level, type ReversiState } from '@vevit-games/rules/reversi';
import { manifest } from './manifest.js';
import { BOARD, BX, BY, CELL, center, drawBalance, drawBoard, drawDisc, drawTable, ghost, hint, mark, VH, VW } from './render.js';

export { manifest };

export const controlHints = [{ action: 'pointer', label: 'Položit kámen', keys: 'klik / tap' }];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na zvýrazněné pole' },
];

const TURN = 0.38;
const RIPPLE = 0.075;
/** Kolik kousků rozmýšlení se vejde do jednoho kroku. */
const THINK = 2;

const distance = (a: number, b: number): number => Math.max(Math.abs(a % 8 - b % 8), Math.abs(Math.floor(a / 8) - Math.floor(b / 8)));

/** Naplánuje dopad kamene a vlnu převracení od něj; vrátí délku v sekundách. */
function schedule(motion: Motion, i: number, taken: number[]): number {
  motion.play(`dopad${i}`, 0.24);
  let end = 0.24;
  for (const f of taken) {
    const delay = 0.16 + distance(i, f) * RIPPLE;
    motion.play(`otoc${f}`, TURN, delay);
    end = Math.max(end, delay + TURN);
  }
  return end;
}

function drawStones(c: CanvasRenderingContext2D, s: ReversiState, last: number, motion: Motion): void {
  // Letící kameny až navrch, ať nejsou pod sousedy.
  const air: number[] = [];
  s.board.forEach((v, i) => {
    if (!v) return;
    if (motion.running(`otoc${i}`) || motion.running(`dopad${i}`)) { air.push(i); return; }
    const [x, y] = center(i);
    drawDisc(c, v, x, y);
  });
  for (const i of air) {
    const [x, y] = center(i), v = s.board[i]!;
    if (i === last && motion.running(`dopad${i}`)) { drawDisc(c, v, x, y, 0, 0, 1 - ease.bounce(motion.t(`dopad${i}`))); continue; }
    const dir = Math.atan2(Math.floor(i / 8) - Math.floor(last / 8), i % 8 - last % 8);
    drawDisc(c, v, x, y, 1 - ease.inOut(motion.t(`otoc${i}`)), dir);
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const twoPlayers = ctx.mode === 'dva';
    const level = (['lehka', 'stredni', 'tezka'].includes(ctx.mode) ? ctx.mode : 'stredni') as Level;
    const motion = createMotion(ctx.theme.reducedMotion);
    let s = initial();
    let moves = legalMoves(s);
    let last = -1;
    let wait = 0;
    let mind: ReturnType<typeof aiThink> | null = null;
    /** Převracení, která ještě mají cvaknout: krok a výška tónu. */
    let clicks: { at: number; rate: number }[] = [];
    let tick = 0;
    let over = false;

    const doMove = (i: number): void => {
      const taken = i < 0 ? [] : flips(s, i);
      s = play(s, i);
      moves = legalMoves(s);
      mind = null;
      if (i >= 0) {
        last = i;
        const end = schedule(motion, i, taken);
        ctx.audio.play('place');
        const rings = [...new Set(taken.map((f) => distance(i, f)))];
        clicks = rings.map((d) => ({ at: tick + Math.round((0.16 + d * RIPPLE + TURN * 0.8) * 60), rate: 0.9 + d * 0.08 }));
        wait = Math.round((ctx.theme.reducedMotion ? 0.3 : end) * 60) + 12;
        if (taken.length >= 8) api.juice.shake(3, 0.2);
      } else wait = 10;
      api.score(count(s, 1));
      over = gameOver(s);
      if (over) wait += 50;
      else if (moves.length === 0) { wait += 80; motion.play('stoji', 1.6, wait / 60 - 1.35); }
    };
    return {
      update() {
        tick++;
        clicks = clicks.filter((k) => { if (k.at > tick) return true; ctx.audio.play('move', k.rate); return false; });
        if (api.isFinished()) return;
        if (over) {
          if (--wait <= 0) {
            const b = count(s, 1), w = count(s, 2);
            api.finish({ win: twoPlayers ? true : b > w, score: b, stats: { cerne: b, bile: w } });
          }
          return;
        }
        if (moves.length === 0) { if (--wait <= 0) doMove(-1); return; }
        if (!twoPlayers && s.turn !== 1) {
          wait--;
          mind ??= aiThink(s, level, ctx.seed);
          for (let k = 0; k < THINK; k++) {
            const r = mind.next();
            if (!r.done) continue;
            if (wait > 0) { const m = r.value; mind = (function* () { return m; })(); } else doMove(r.value);
            break;
          }
          return;
        }
        const p = ctx.input.pointer;
        if (!p.released) return;
        const x = Math.floor((p.x - BX) / CELL), y = Math.floor((p.y - BY) / CELL);
        if (x < 0 || y < 0 || x > 7 || y > 7) return;
        if (moves.includes(y * 8 + x)) doMove(y * 8 + x);
        else ctx.audio.play('error');
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        const b = count(s, 1), w = count(s, 2);
        const who = s.turn === 1 ? 'černý' : 'bílý';
        const status = over ? (b === w ? 'Remíza' : `${b > w ? 'Černý' : 'Bílý'} vyhrál`) : twoPlayers ? `Na tahu ${who}` : s.turn === 1 ? 'Jsi na tahu (černý)' : 'Počítač přemýšlí…';
        drawTable(c);
        drawHeader(c, VW, `Černý ${b} · Bílý ${w}`, status, ctx.theme);
        drawBalance(c, motion.to('pomer', b / (b + w), 6));
        drawBoard(c);
        const human = (twoPlayers || s.turn === 1) && !over;
        drawStones(c, s, last, motion);
        if (last >= 0 && !motion.running(`dopad${last}`)) mark(c, last);
        if (human) {
          const still = ctx.theme.reducedMotion ? 0 : time;
          const p = ctx.input.pointer;
          const x = Math.floor((p.x - BX) / CELL), y = Math.floor((p.y - BY) / CELL);
          const aim = x >= 0 && x < 8 && moves.includes(y * 8 + x) ? y * 8 + x : -1;
          for (const m of moves) if (m !== aim) hint(c, m, s.turn, still);
          if (aim >= 0) ghost(c, aim, s.turn, flips(s, aim));
        }
        if (!over && moves.length === 0) {
          const t = motion.running('stoji') ? motion.t('stoji') : ctx.theme.reducedMotion ? 0.5 : 0;
          banner(c, VW / 2, BY + BOARD / 2, `${s.turn === 1 ? 'Černý' : 'Bílý'} stojí`, 'Nemá kam položit kámen, hraje znovu soupeř.', Math.min(1, t * 8, (1 - t) * 8), '#FFD76A');
        }
        if (over) banner(c, VW / 2, BY + BOARD / 2, b === w ? 'Remíza' : `${b > w ? 'Černý' : 'Bílý'} vyhrál`, `${Math.max(b, w)} : ${Math.min(b, w)}`, ease.back(Math.max(0, Math.min(1, (45 - wait) / 20))), '#FFD76A');
      },
    };
  });
}

let attract: ReversiState | null = null;
let attractTick = -1;
let attractLast = -1;
let attractTime = 0;
let show = createMotion();
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract) {
    attract = initial();
    for (let k = 0; k < 22; k++) attract = play(attract, aiMove(attract, 'lehka', `z${k}`));
  }
  show.tick(Math.max(0, Math.min(0.1, t - attractTime)));
  attractTime = t;
  const beat = Math.floor(t * 0.75);
  if (beat !== attractTick) {
    attractTick = beat;
    if (gameOver(attract)) { attract = initial(); show = createMotion(); }
    const m = aiMove(attract, 'lehka', `u${beat}`);
    if (m >= 0) { schedule(show, m, flips(attract, m)); attractLast = m; }
    attract = play(attract, m);
  }
  drawTable(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 46);
  c.save();
  c.translate(canvas.width / 2 - (BX + BOARD / 2) * scale, canvas.height / 2 - (BY + BOARD / 2) * scale);
  c.scale(scale, scale);
  drawBoard(c);
  drawStones(c, attract, attractLast, show);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
