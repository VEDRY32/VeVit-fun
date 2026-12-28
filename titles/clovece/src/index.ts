/** Člověče, nezlob se — hoď kostkou (klik / mezerník), pak klikni na zvýrazněnou figurku. */

import {
  banner, createMotion, createParticles, drawHeader, ease, mountCanvasGame,
  type GameContext, type GameInstance, type GameModule, type Keymap, type Motion, type TouchControls,
} from '@vevit-games/engine';
import { createClovece, type ClovekGame } from '@vevit-games/rules/clovece';
import { manifest } from './manifest.js';
import { CELL, COLORS, drawBoard, drawDie, drawPawn, drawTable, goal, halo, MID, piecePos, VH, VW, yardCenter } from './render.js';

export { manifest };

const NAMES = ['Červený', 'Modrý', 'Zelený', 'Žlutý'];

export const keymap: Partial<Keymap> = { a: ['Space', 'Enter'] };
export const controlHints = [
  { action: 'a', label: 'Hodit kostkou', keys: 'mezerník / klik' },
  { action: 'pointer', label: 'Táhnout figurkou', keys: 'klik na figurku' },
];

export const hintAnchor = 'vlevo-dole' as const;

export const touchControls: TouchControls = {
  right: [
    { action: 'a', label: 'Hodit', icon: '⚄', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na figurku, kterou chceš táhnout' },
];

const SEATS: Record<string, { colors: number[]; humans: number[] }> = {
  ai3: { colors: [0, 1, 2, 3], humans: [0] },
  ai1: { colors: [0, 2], humans: [0] },
  lide2: { colors: [0, 2], humans: [0, 2] },
  lide4: { colors: [0, 1, 2, 3], humans: [0, 1, 2, 3] },
};

const ROLL = 0.85;
const HOP = 0.15;
const KICK = 0.55;

interface Walk { color: number; piece: number; from: number; to: number; steps: number; kicked: { color: number; piece: number; from: number }[] }

/** Zahraje tah a vrátí, co se má na desce přehrát. */
function walk(g: ClovekGame, piece: number): Walk {
  const s = g.state, color = s.seats[s.current]!;
  const before = s.pieces.map((p) => [...p]);
  g.move(piece);
  const from = before[color]![piece]!, to = s.pieces[color]![piece]!;
  const kicked = s.seats.flatMap((o) => (o === color ? [] : before[o]!.flatMap((q, k) => (q >= 0 && s.pieces[o]![k] === -1 ? [{ color: o, piece: k, from: q }] : []))));
  return { color, piece, from, to, steps: from === -1 ? 2 : to - from, kicked };
}
const walkTime = (w: Walk): number => w.steps * HOP + (w.kicked.length ? KICK : 0);

function startWalk(motion: Motion, w: Walk): void {
  motion.play('chuze', w.steps * HOP);
  if (w.kicked.length) motion.play('vyhozeni', KICK, w.steps * HOP);
}

/** Figurky odzadu dopředu; ta na cestě skáče po polích, vyhozená letí domů. */
function drawPieces(c: CanvasRenderingContext2D, g: ClovekGame, w: Walk | null, motion: Motion, movable: number[], time: number): void {
  const s = g.state;
  const list: { y: number; run: () => void }[] = [];
  for (const color of s.seats) {
    s.pieces[color]!.forEach((pos, k) => {
      let [x, y] = piecePos(color, pos, k), lift = 0, squash = 0;
      if (w && w.color === color && w.piece === k && motion.running('chuze')) {
        const t = motion.t('chuze');
        if (w.from === -1) {
          const [a, b] = piecePos(color, -1, k), q = ease.inOut(t);
          x = a + (x - a) * q; y = b + (y - b) * q; lift = Math.sin(Math.PI * t) * 1.3;
        } else {
          const p = Math.min(w.steps - 1e-4, t * w.steps), n = Math.floor(p), q = p - n;
          const [a, b] = piecePos(color, w.from + n, k), [d, e] = piecePos(color, w.from + n + 1, k);
          x = a + (d - a) * q; y = b + (e - b) * q; lift = Math.sin(Math.PI * q) * 0.62; squash = q < 0.16 && n > 0 ? 1 - q / 0.16 : 0;
        }
      }
      const kick = w?.kicked.find((q) => q.color === color && q.piece === k);
      if (kick && (motion.running('chuze') || motion.running('vyhozeni'))) {
        const t = motion.t('vyhozeni'), [a, b] = piecePos(color, kick.from, k);
        x = a + (x - a) * t; y = b + (y - b) * t; lift = Math.sin(Math.PI * t) * 2.2;
      }
      const can = color === s.seats[s.current] && movable.includes(k);
      list.push({ y: y + lift, run: () => {
        if (can) halo(c, x, y, '#ffffff', Math.sin(time * 6));
        drawPawn(c, color, x, y, can ? 0.12 + 0.12 * Math.abs(Math.sin(time * 4 + k)) : lift, squash);
      } });
    });
  }
  list.sort((a, b) => a.y - b.y).forEach((q) => q.run());
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const seats = SEATS[ctx.mode] ?? SEATS.ai3!;
    const game = createClovece(ctx.seed, seats.colors);
    const s = game.state;
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 200);
    /** Kroky, po které se přehrává hod nebo chůze. */
    let busy = 0;
    let after: { left: number; run: () => void }[] = [];
    let current: Walk | null = null;
    let message = '';
    let rolls = 0;
    /** Kdo házel naposled: kostka patří jemu, i když už je na tahu další. */
    let thrower = 0;
    let ended = 0;
    const color = (): number => s.seats[s.current]!;
    const human = (): boolean => seats.humans.includes(color());
    const length = (seconds: number): number => Math.round((ctx.theme.reducedMotion ? 0.35 : seconds) * 60);
    const later = (seconds: number, run: () => void): void => { after.push({ left: ctx.theme.reducedMotion ? 1 : Math.round(seconds * 60), run }); };

    const roll = (): void => {
      thrower = color();
      message = '';
      rolls++;
      game.roll();
      motion.play('hod', ROLL);
      busy = length(ROLL) + 8;
      ctx.audio.play('whoosh', 1.2);
      [0.28, 0.55, 0.78].forEach((at, i) => later(ROLL * at, () => ctx.audio.play('place', 1.5 - i * 0.12)));
      later(ROLL, () => { if (s.dice === 6) { ctx.audio.play('pickup', 1.2); fx.emit({ x: MID[0], y: MID[1], count: 12, color: '#FFE08A', speed: 2.6, life: 26, size: 3, shape: 'jiskra', glow: true }); } });
    };
    const go = (piece: number): void => {
      const w = walk(game, piece);
      current = w;
      startWalk(motion, w);
      busy = length(walkTime(w)) + 10;
      for (let i = 1; i <= (w.from === -1 ? 1 : w.steps); i++) later((w.from === -1 ? w.steps : i) * HOP, () => ctx.audio.play('land', 1.2 + i * 0.05));
      const [x, y] = piecePos(w.color, w.to, w.piece);
      if (w.kicked.length) {
        later(w.steps * HOP, () => {
          ctx.audio.play('hit');
          api.juice.shake(6, 0.25);
          fx.emit({ x, y, count: 18, color: COLORS[w.kicked[0]!.color]!, speed: 3.4, life: 30, size: 4, gravity: 0.12, shape: 'ulomek' });
          message = `${NAMES[w.kicked[0]!.color]} letí domů. Nezlob se!`;
        });
      }
      if (w.to >= 40) later(w.steps * HOP, () => { ctx.audio.play('clear'); fx.emit({ x, y, count: 20, color: '#FFE08A', speed: 3, life: 36, size: 3, shape: 'jiskra', glow: true }); });
      if (s.winner >= 0) ended = busy + 70;
    };
    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        // Podržením prstu nebo mezerníku se tahy počítače zrychlí.
        const hurry = !human() && (p.down || ctx.input.held('a')) ? 3 : 1;
        for (const q of after) q.left -= hurry;
        const due = after.filter((q) => q.left <= 0);
        if (due.length) { after = after.filter((q) => q.left > 0); due.forEach((q) => q.run()); }
        if (s.winner >= 0) {
          ended -= hurry;
          if (ended > 0) return;
          const won = seats.humans.length > 1 ? true : s.winner === 0;
          const home = s.pieces[0]!.filter((q) => q >= 40).length;
          api.finish({ win: won, score: won ? 100 : home * 10, stats: { tahy: s.turns } });
          return;
        }
        if (busy > 0) { busy -= hurry; return; }
        current = null;
        if (!s.rolled) {
          if (!human()) { roll(); return; }
          const onDie = p.released && Math.hypot(p.x - MID[0], p.y - MID[1]) < CELL * 1.1;
          if (onDie || ctx.input.pressed('a')) roll();
          return;
        }
        const movable = game.movable();
        if (movable.length === 0) {
          if (human()) message = s.attempts > 0 && s.attempts < 3 && s.dice !== 6 ? `Není šestka, zbývá pokusů: ${3 - s.attempts}` : 'S tímhle hodem nejde táhnout.';
          game.pass();
          busy = human() ? 14 : 24;
          return;
        }
        if (!human()) { go(game.aiChoose()); return; }
        if (movable.length === 1 && ctx.input.pressed('a')) { go(movable[0]!); return; }
        if (!p.released) return;
        const k = movable.find((q) => {
          const pos = s.pieces[color()]![q]!, [x, y] = piecePos(color(), pos, q), [a, b] = piecePos(color(), pos === -1 ? 0 : pos + s.dice, q);
          return Math.hypot(x - p.x, y - 8 - p.y) < CELL * 0.6 || Math.hypot(a - p.x, b - p.y) < CELL * 0.42;
        });
        if (k != null) go(k);
      },
      draw(c, time, { dt }) {
        const col = color(), still = ctx.theme.reducedMotion ? 0 : time;
        const hurry = !human() && (ctx.input.pointer.down || ctx.input.held('a')) ? 3 : 1;
        motion.tick(dt * hurry);
        const won = s.winner >= 0;
        const waiting = human() && busy <= 0 && !won;
        const status = won ? `${NAMES[s.winner]} vyhrál!` : waiting ? (s.rolled ? 'Vyber figurku' : 'Hoď kostkou') : human() ? '' : `Hraje ${NAMES[col]!.toLowerCase()}…`;
        drawTable(c);
        drawHeader(c, VW, `${NAMES[col]} na tahu`, status, ctx.theme);
        // Kolik má kdo doma.
        s.seats.forEach((q, i) => {
          const x = VW / 2 + (i - (s.seats.length - 1) / 2) * 34, home = s.pieces[q]!.filter((v) => v >= 40).length;
          c.fillStyle = COLORS[q]!; c.globalAlpha = q === col ? 1 : 0.55; c.beginPath(); c.arc(x, 26, 11, 0, Math.PI * 2); c.fill(); c.globalAlpha = 1;
          c.fillStyle = '#17202B'; c.font = '800 13px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(home), x, 27);
        });
        drawBoard(c);
        const movable = waiting && s.rolled ? game.movable() : [];
        for (const k of movable) { const pos = s.pieces[col]![k]!, [x, y] = piecePos(col, pos === -1 ? 0 : pos + s.dice, k); goal(c, x, y, COLORS[col]!, still); }
        drawPieces(c, game, current, motion, movable, still);
        const [hx, hy] = yardCenter(thrower);
        drawDie(c, s.dice || 6, motion.t('hod'), [hx, hy], rolls, '#ffffff', waiting && !s.rolled ? 1 + Math.sin(still * 5) : 0);
        fx.render(c);
        if (message && !won) {
          c.fillStyle = '#F4E3BF'; c.font = '600 15px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(message, VW / 2, VH - 20);
        }
        if (won && ended < 60) banner(c, VW / 2, MID[1], `${NAMES[s.winner]} vyhrál!`, `Všechny čtyři figurky jsou doma, tahů ${s.turns}.`, ease.back(Math.max(0, Math.min(1, (60 - ended) / 20))), COLORS[s.winner]!);
      },
    };
  });
}

let attract: ClovekGame | null = null;
let attractWalk: Walk | null = null;
let attractTick = -1;
let attractTime = 0;
const show = createMotion();
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.state.winner >= 0) {
    attract = createClovece(`ukazka${Math.floor(t)}`, [0, 1, 2, 3]);
    for (let k = 0; k < 260 && attract.state.winner < 0; k++) { attract.roll(); if (attract.movable().length) attract.move(attract.aiChoose()); else attract.pass(); }
  }
  show.tick(Math.max(0, Math.min(0.1, t - attractTime)));
  attractTime = t;
  const g = attract, beat = Math.floor(t);
  if (beat !== attractTick) {
    attractTick = beat;
    if (!g.state.rolled) { g.roll(); show.play('hod', ROLL); attractWalk = null; }
    else if (g.movable().length) { attractWalk = walk(g, g.aiChoose()); startWalk(show, attractWalk); }
    else g.pass();
  }
  drawTable(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (CELL * 11 + 34);
  c.save();
  c.translate(canvas.width / 2 - MID[0] * scale, canvas.height / 2 - MID[1] * scale);
  c.scale(scale, scale);
  drawBoard(c);
  drawPieces(c, g, attractWalk, show, [], t);
  drawDie(c, g.state.dice || 6, show.t('hod'), yardCenter(g.state.seats[g.state.current]!), beat, '#ffffff', 0);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
