/** Dáma — ťukni na kámen a pak na pole, nebo kámen přetáhni. */

import {
  banner, createMotion, createParticles, drawHeader, ease, mountCanvasGame,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { aiMove, aiThink, DRAW_AFTER, initial, legalMoves, play, result, type DamaMove, type DamaState, type Level } from '@vevit-games/rules/dama';
import { manifest } from './manifest.js';
import { BOARD, BX, BY, CELL, center, drawBoard, drawPiece, drawTable, flight, glowSquare, ring, target, trail, VH, VW } from './render.js';

export { manifest };

export const hintAnchor = 'vlevo-dole' as const;

export const controlHints = [
  { action: 'pointer', label: 'Táhnout kamenem', keys: 'klik / přetažení' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na kámen a pak na cílové pole, nebo ho přetáhni' },
];

/** Jak dlouho trvá jeden úsek tahu. */
const LEG = 0.26;
/** Kolik kousků rozmýšlení se vejde do jednoho kroku. */
const THINK = 3;
const RED = '#F2685F';

const cellAt = (px: number, py: number): number => {
  const x = Math.floor((px - BX) / CELL), y = Math.floor((py - BY) / CELL);
  return x < 0 || y < 0 || x > 7 || y > 7 ? -1 : y * 8 + x;
};

/** Kameny mimo ten, který právě letí; sebrané mizí, až nad nimi přeletí. */
function drawStones(c: CanvasRenderingContext2D, board: number[], move: DamaMove | null, t: number, king: (i: number) => number, lift: (i: number) => number, skip = -1): void {
  const f = move ? flight(move, t) : null;
  board.forEach((p, i) => {
    if (!p || i === skip || (move && i === move.path[0])) return;
    const [x, y] = center(i);
    const nth = move ? move.captured.indexOf(i) : -1;
    if (nth >= 0 && f) {
      const gone = f.leg > nth ? 1 : f.leg === nth ? Math.max(0, (f.local - 0.5) * 2) : 0;
      if (gone < 1) drawPiece(c, p, x, y + gone * 5, 0, 1, 1 - gone);
      return;
    }
    drawPiece(c, p, x, y, lift(i), king(i));
  });
  if (move && f) drawPiece(c, board[move.path[0]!]!, f.x, f.y, f.lift);
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const twoPlayers = ctx.mode === 'dva';
    const level = (['lehka', 'stredni', 'tezka'].includes(ctx.mode) ? ctx.mode : 'stredni') as Level;
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 200);
    let s = initial();
    let before = s.board;
    let moves = legalMoves(s);
    let selected = -1;
    let last: DamaMove | null = null;
    let landed = 0;
    let wait = 0;
    let mind: ReturnType<typeof aiThink> | null = null;
    let drag: { x: number; y: number; from: number; far: boolean; fresh: boolean } | null = null;
    let over = false;

    const doMove = (m: DamaMove): void => {
      before = s.board;
      s = play(s, m);
      moves = legalMoves(s);
      last = m;
      landed = 0;
      selected = -1;
      mind = null;
      const time = LEG * (m.path.length - 1);
      motion.play('tah', time);
      const to = m.path[m.path.length - 1]!;
      if (Math.abs(s.board[to]!) > Math.abs(before[m.path[0]!]!)) motion.play(`koruna${to}`, 0.5, time);
      ctx.audio.play(m.captured.length ? 'jump' : 'slide');
      wait = Math.round((ctx.theme.reducedMotion ? 0.2 : time) * 60) + 14;
      api.score(12 - s.board.filter((p) => p < 0).length);
      over = result(s) != null;
      if (over) wait += 45;
    };
    /** Zvuk a třísky přesně ve chvíli, kdy kámen dosedne. */
    const landings = (): void => {
      if (!last) return;
      const legs = last.path.length - 1;
      const done = Math.floor(motion.t('tah') * legs + 1e-6);
      while (landed < done) {
        const taken = last.captured[landed];
        landed++;
        ctx.audio.play('place', taken == null ? 1 : 1 + landed * 0.08);
        if (taken != null) {
          const [x, y] = center(taken);
          fx.emit({ x, y, count: 14, color: before[taken]! > 0 ? '#EADBBE' : '#5A4A40', speed: 2.6, life: 26, size: 4, gravity: 0.12, shape: 'ulomek' });
          ctx.audio.play('hit', 0.9 + landed * 0.1);
          api.juice.shake(2 + landed, 0.16);
        }
        const to = last.path[last.path.length - 1]!;
        if (landed === legs && motion.running(`koruna${to}`)) ctx.audio.play('levelUp');
      }
    };
    const close = (): void => {
      const r = result(s);
      const white = s.board.filter((p) => p > 0).length, black = s.board.filter((p) => p < 0).length;
      api.finish({ win: twoPlayers ? true : r === 1, score: (12 - black) * 10 + white * 5, stats: { bile: white, cerne: black } });
    };
    const attempt = (to: number): boolean => {
      const m = moves.find((mv) => mv.path[0] === selected && mv.path[mv.path.length - 1] === to);
      if (m) doMove(m);
      return !!m;
    };
    return {
      update() {
        fx.update();
        landings();
        if (api.isFinished()) return;
        if (over) { if (--wait <= 0) close(); return; }
        if (!twoPlayers && s.turn !== 1) {
          wait--;
          mind ??= aiThink(s, level, ctx.seed);
          for (let k = 0; k < THINK && mind; k++) {
            const r = mind.next();
            if (!r.done) continue;
            // Dopočítáno dřív, než soupeř dosedl: tah počká.
            if (wait > 0) { const m = r.value; mind = (function* () { return m; })(); break; }
            if (r.value) doMove(r.value);
            break;
          }
          return;
        }
        const p = ctx.input.pointer;
        const i = cellAt(p.x, p.y);
        if (p.pressed && i >= 0) {
          if (selected >= 0 && i !== selected && attempt(i)) return;
          if (moves.some((mv) => mv.path[0] === i)) {
            drag = { x: p.x, y: p.y, from: i, far: false, fresh: selected !== i };
            if (selected !== i) ctx.audio.play('click');
            selected = i;
          } else {
            if (Math.sign(s.board[i]!) === s.turn) {
              ctx.audio.play('error');
              motion.play('nejde', 0.45);
              if (moves[0]?.captured.length) motion.play('povinne', 2.2);
            }
            selected = -1;
          }
        }
        if (drag) {
          if (Math.hypot(p.x - drag.x, p.y - drag.y) > 9) drag.far = true;
          if (p.released) {
            const { far, fresh, from } = drag;
            drag = null;
            if (far && i !== from) { if (!attempt(i)) ctx.audio.play('error'); }
            else if (!far && !fresh) selected = -1;
          }
        }
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        const white = s.board.filter((p) => p > 0).length, black = s.board.filter((p) => p < 0).length;
        const r = result(s);
        const human = (twoPlayers || s.turn === 1) && !over;
        const must = human && !!moves[0]?.captured.length;
        const status = r != null ? (r === 0 ? 'Remíza' : `${r === 1 ? 'Bílý' : 'Černý'} vyhrál`)
          : must ? 'Musíš brát' : twoPlayers ? `Na tahu ${s.turn === 1 ? 'bílý' : 'černý'}` : s.turn === 1 ? 'Jsi na tahu (bílý)' : 'Počítač přemýšlí…';
        const still = ctx.theme.reducedMotion ? 0 : time;
        drawTable(c);
        drawHeader(c, VW, `Bílý ${white} · Černý ${black}`, status, ctx.theme);
        drawBoard(c);
        if (last) for (const q of last.path) glowSquare(c, q, '#FACC15', 0.2);
        const own = human ? moves.filter((m) => m.path[0] === selected) : [];
        const hover = cellAt(ctx.input.pointer.x, ctx.input.pointer.y);
        const accent = '#7DE0B0';
        if (human && selected < 0) for (const q of new Set(moves.map((m) => m.path[0]!))) ring(c, q, must ? RED : accent, must ? 3 : 2, must ? 0.65 + 0.3 * Math.sin(still * 5) : 0.5);
        if (selected >= 0) glowSquare(c, selected, accent, 0.3);
        const aim = own.find((m) => m.path[m.path.length - 1] === hover) ?? (own.length === 1 ? own[0] : undefined);
        if (aim && (aim.path.length > 2 || hover === aim.path[aim.path.length - 1])) trail(c, aim, accent, still);
        const t = motion.t('tah');
        const flying = t < 1;
        const held = drag?.far ? selected : -1;
        drawStones(c, flying ? before : s.board, flying ? last : null, t,
          (i) => ease.back(motion.t(`koruna${i}`)),
          (i) => motion.to(`zved${i}`, i === selected ? 0.55 : 0, 16), held);
        for (const m of own) for (const q of m.captured) ring(c, q, RED, 3, 0.85);
        for (const q of new Set(own.map((m) => m.path[m.path.length - 1]!))) target(c, q, accent, still, q === hover);
        if (held >= 0) drawPiece(c, s.board[held]!, ctx.input.pointer.x, ctx.input.pointer.y + 14, 0.8);
        fx.render(c);
        const note = motion.t('povinne');
        if (note < 1) banner(c, VW / 2, moves[0] && moves[0].path[0]! >= 28 ? BY + 60 : BY + BOARD - 60, 'Braní je povinné', 'Táhni kamenem s červeným kroužkem.', Math.min(1, note * 12, (1 - note) * 8), RED);
        else if (!over && s.quiet >= DRAW_AFTER - 10) {
          c.fillStyle = '#F5D7A6'; c.font = '600 13px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(`Bez braní: do remízy zbývá ${DRAW_AFTER - s.quiet} tahů`, VW / 2, VH - 11);
        }
        if (r != null && !flying) banner(c, VW / 2, BY + BOARD / 2, r === 0 ? 'Remíza' : `${r === 1 ? 'Bílý' : 'Černý'} vyhrál`, r === 0 ? 'Dlouho se nebralo.' : `Zbylo ${r === 1 ? white : black} kamenů.`, ease.back(1 - Math.max(0, Math.min(1, (wait - 25) / 20))), r === 0 ? '#E4EAF4' : '#FFD76A');
      },
    };
  });
}

let attract: DamaState | null = null;
let attractBefore: number[] = [];
let attractMove: DamaMove | null = null;
let attractTick = -1;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract) {
    attract = initial();
    for (let k = 0; k < 14; k++) { const m = aiMove(attract, 'stredni', `z${k}`); if (m) attract = play(attract, m); }
    attractBefore = attract.board;
  }
  const beat = Math.floor(t * 0.9);
  if (beat !== attractTick) {
    attractTick = beat;
    if (result(attract) != null) { attract = initial(); attractMove = null; }
    const m = aiMove(attract, 'stredni', `u${beat}`);
    if (m) { attractBefore = attract.board; attract = play(attract, m); attractMove = m; }
  }
  drawTable(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 50);
  const k = Math.min(1, ((t * 0.9) % 1) * 2.4);
  c.save();
  c.translate(canvas.width / 2 - (BX + BOARD / 2) * scale, canvas.height / 2 - (BY + BOARD / 2) * scale);
  c.scale(scale, scale);
  drawBoard(c);
  drawStones(c, k < 1 && attractMove ? attractBefore : attract.board, k < 1 ? attractMove : null, k, () => 1, () => 0);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
