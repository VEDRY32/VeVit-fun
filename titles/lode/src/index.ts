/** Lodě — vlevo tvé moře, vpravo soupeřovo; klik vpravo = výstřel. Flotilu jde přetáhnout a otočit. */

import {
  banner, clamp01, clickedButton, createMotion, createParticles, drawButton, drawHeader, ease, mountCanvasGame,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Motion,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { aiTarget, createLode, shipAt, SIZE, type Level, type LodeGame, type Sea, type Ship, type ShotResult } from '@vevit-games/rules/lode';
import { manifest } from './manifest.js';
import { BY, CELL, cellCenter, drawAim, drawFire, drawFleet, drawKnown, drawMiss, drawSea, drawShell, drawShip, drawTable, LX, RX, SIDE, VH, VW } from './render.js';

export { manifest };

export const hintAnchor = 'vpravo-dole' as const;

export const controlHints = [
  { action: 'pointer', label: 'Výstřel, přesun lodi', keys: 'klik / táhni' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'do soupeřova moře = výstřel' },
  { action: 'pointer', keys: 'táhni / ťukni', label: 'loď = přesunout / otočit' },
];

const FLIGHT = 0.62;
const SPLASH = 0.7;

const lies = (s: Ship): boolean => s.cells.length === 1 || s.cells[1] === s.cells[0]! + 1;

/** Moře se vším, co v něm hráč právě smí vidět. */
interface SeaView {
  sea: Sea;
  x0: number;
  own: boolean;
  /** Pole, do kterých ještě letí granát — obraz je zatím neprozradí. */
  hidden: ReadonlySet<number>;
  /** Kam se opravdu střílelo; zbytek odkryla potopená loď. */
  fired: ReadonlySet<number>;
  dragged?: number;
}

function drawContents(c: CanvasRenderingContext2D, v: SeaView, motion: Motion, time: number): void {
  const { sea, x0 } = v;
  const seen = (i: number): boolean => sea.shots.has(i) && !v.hidden.has(i);
  c.save();
  c.beginPath(); c.rect(x0 - 2, BY - 2, SIDE + 4, SIDE + 4); c.clip();
  sea.ships.forEach((s, k) => {
    const down = s.cells.every(seen);
    if ((!v.own && !down) || v.dragged === k) return;
    const at = s.cells[0]!;
    drawShip(c, { x: x0 + (at % SIZE) * CELL, y: BY + Math.floor(at / SIZE) * CELL, length: s.cells.length, horizontal: lies(s), sunk: down ? motion.to(`dno${x0}:${at}`, 1, 2.2, v.own ? 0 : 0.2) : 0 }, time, k);
  });
  for (const i of sea.shots) {
    if (!seen(i)) continue;
    const [x, y] = cellCenter(x0, i), ship = shipAt(sea, i);
    if (ship) drawFire(c, x, y, time, i, ship.cells.every(seen) ? 0.55 : 1);
    else if (v.fired.has(i)) drawMiss(c, x, y, motion.t(`voda${x0}:${i}`), time, i);
    else drawKnown(c, x, y);
  }
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const twoPlayers = ctx.mode === 'dva';
    const level = (['lehka', 'stredni', 'tezka'].includes(ctx.mode) ? ctx.mode : 'stredni') as Level;
    const game: LodeGame = createLode(ctx.seed);
    const aiRng = createRng(`lode-ai:${ctx.seed}`);
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 260);
    let phase: 'rozmisteni' | 'predani' | 'boj' = 'rozmisteni';
    let placing: 0 | 1 = 0;
    /** Kam se po předání zařízení pokračuje a komu se předává. */
    let handover: { next: 'rozmisteni' | 'boj'; to: 0 | 1 } = { next: 'boj', to: 0 };
    let shots = 0;
    let message = '';
    /** Kdo právě sedí u zařízení (pro dva hráče se střídají). */
    let viewer: 0 | 1 = 0;
    const fired: [Set<number>, Set<number>] = [new Set(), new Set()];
    /** Letící granát; výsledek je v pravidlech hned, ukáže se až po dopadu. */
    let shell: { from: [number, number]; to: [number, number]; sea: 0 | 1; cell: number; result: ShotResult; left: number; hidden: Set<number> } | null = null;
    let wait = 0;
    let drag: { ship: number; dx: number; dy: number; x: number; y: number; moved: boolean; horizontal: boolean } | null = null;
    let tick = 0;

    const buttons = (): CanvasButton[] => phase === 'rozmisteni'
      ? [{ id: 'jinak', label: 'Zamíchat', x: LX, y: VH - 50, w: 140, h: 38 }, { id: 'boj', label: twoPlayers && placing === 0 ? 'Hotovo, hráč 2' : 'Do boje!', x: LX + 152, y: VH - 50, w: 148, h: 38, active: true }]
      : [];
    const screenX = (sea: 0 | 1): number => (sea === (twoPlayers ? viewer : 0) ? LX : RX);

    const fire = (cell: number): boolean => {
      const target: 0 | 1 = game.turn === 0 ? 1 : 0, before = new Set(game.seas[target].shots);
      const result = game.fire(cell);
      if (result === 'neplatny') return false;
      fired[target].add(cell);
      const x1 = screenX(target), x0 = x1 === RX ? LX : RX;
      // Střílí některá loď, která ještě plave; u soupeře se místo neprozradí.
      const mine = game.seas[target === 0 ? 1 : 0].ships.filter((s) => s.cells.some((q) => !game.seas[target === 0 ? 1 : 0].shots.has(q)));
      const gun = mine[cell % Math.max(1, mine.length)]?.cells[0];
      const from: [number, number] = x0 === LX && gun != null ? cellCenter(LX, gun) : [x0 + SIDE / 2, BY + SIDE / 2];
      shell = { from, to: cellCenter(x1, cell), sea: target, cell, result, left: ctx.theme.reducedMotion ? 2 : Math.round(FLIGHT * 60), hidden: new Set([...game.seas[target].shots].filter((q) => !before.has(q))) };
      motion.play('let', FLIGHT);
      message = '';
      ctx.audio.play('shoot', 0.7);
      if (x0 === LX) fx.emit({ x: from[0], y: from[1], count: 10, color: '#E7E2D6', speed: 1.6, life: 26, size: 5, gravity: -0.03, shape: 'kruh' });
      return true;
    };

    const land = (): void => {
      const { to: [x, y], result, cell, sea } = shell!;
      shell = null;
      if (result === 'voda') {
        message = 'Voda.';
        motion.play(`voda${screenX(sea)}:${cell}`, SPLASH);
        fx.emit({ x, y, count: 22, color: '#DDF3FF', speed: 3, life: 32, size: 3, gravity: 0.16, angle: -Math.PI / 2, spread: 1.1 });
        fx.emit({ x, y, count: 8, color: '#8CCBE6', speed: 1.4, life: 26, size: 5, shape: 'kruh' });
        ctx.audio.play('splash');
      } else {
        const down = result === 'potopena';
        message = down ? 'Potopena!' : 'Zásah! Střílí se znovu.';
        fx.emit({ x, y, count: down ? 40 : 22, color: '#FFB347', speed: down ? 4.4 : 3.2, life: 30, size: 4, shape: 'jiskra', glow: true });
        fx.emit({ x, y, count: down ? 18 : 10, color: '#3A3F47', speed: 2.4, life: 40, size: 5, gravity: 0.12, shape: 'ulomek' });
        api.juice.shake(down ? 9 : 5, down ? 0.4 : 0.22);
        ctx.audio.play('explode', down ? 0.8 : 1.15);
        if (down) {
          ctx.audio.play('clear', 0.8);
          for (const q of shipAt(game.seas[sea], cell)!.cells) { const [a, b] = cellCenter(screenX(sea), q); fx.emit({ x: a, y: b, count: 7, color: '#DDF3FF', speed: 1.2, life: 60, size: 3, gravity: -0.03, shape: 'kruh' }); }
        }
      }
      wait = result === 'voda' ? 48 : 34;
      if (game.winner >= 0) wait = 120;
    };

    const settled = (): void => {
      if (game.winner >= 0) {
        const won = twoPlayers || game.winner === 0;
        api.finish({ win: won, score: shots, stats: { vystrely: shots }, leaderboard: won });
      } else if (twoPlayers && game.turn !== viewer) {
        phase = 'predani';
        handover = { next: 'boj', to: game.turn };
        motion.clear();
        fx.clear();
      }
    };

    const place = (): void => {
      const p = ctx.input.pointer, sea = game.seas[placing];
      const cx = Math.floor((p.x - LX) / CELL), cy = Math.floor((p.y - BY) / CELL);
      if (p.pressed && cx >= 0 && cy >= 0 && cx < SIZE && cy < SIZE) {
        const ship = sea.ships.findIndex((s) => s.cells.includes(cy * SIZE + cx));
        if (ship >= 0) {
          const at = sea.ships[ship]!.cells[0]!;
          drag = { ship, dx: p.x - (LX + (at % SIZE) * CELL), dy: p.y - (BY + Math.floor(at / SIZE) * CELL), x: p.x, y: p.y, moved: false, horizontal: lies(sea.ships[ship]!) };
          ctx.audio.play('pickup', 0.8);
        }
      }
      if (!drag) return;
      if (Math.hypot(p.x - drag.x, p.y - drag.y) > 8) drag.moved = true;
      if (!p.released) return;
      const d = drag;
      drag = null;
      if (d.moved) {
        const [x, y] = dropAt(d);
        ctx.audio.play(game.placeShip(placing, d.ship, x, y, d.horizontal) ? 'splash' : 'error', 1.4);
        return;
      }
      // Ťuknutí loď otočí; když se to na místě nevejde, posune ji co nejmíň.
      const s = sea.ships[d.ship]!, at = s.cells[0]!, n = s.cells.length;
      if (n === 1) return;
      const spots: [number, number][] = [];
      for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) spots.push([x, y]);
      const far = ([x, y]: [number, number]): number => Math.hypot(x - at % SIZE, y - Math.floor(at / SIZE));
      const turned = spots.filter((q) => far(q) <= 3).sort((a, b) => far(a) - far(b)).some(([x, y]) => game.placeShip(placing, d.ship, x, y, !d.horizontal));
      ctx.audio.play(turned ? 'rotate' : 'error');
    };
    const dropAt = (d: NonNullable<typeof drag>): [number, number] => {
      const p = ctx.input.pointer;
      return [Math.round((p.x - d.dx - LX) / CELL), Math.round((p.y - d.dy - BY) / CELL)];
    };

    return {
      update() {
        tick++;
        fx.update();
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        if (phase === 'rozmisteni') {
          const b = drag ? null : clickedButton(p, buttons());
          if (b?.id === 'jinak') { game.rerollFleet(placing); ctx.audio.play('rotate'); return; }
          if (b?.id === 'boj') {
            ctx.audio.play('click');
            if (twoPlayers && placing === 0) { placing = 1; phase = 'predani'; handover = { next: 'rozmisteni', to: 1 }; }
            else if (twoPlayers) { phase = 'predani'; handover = { next: 'boj', to: 0 }; }
            else phase = 'boj';
            return;
          }
          place();
          return;
        }
        if (phase === 'predani') {
          if (p.released) { phase = handover.next; viewer = handover.to; message = ''; }
          return;
        }
        // Z hořících lodí stoupá kouř.
        if (tick % 9 === 0 && !ctx.theme.lowQuality) {
          for (const k of [0, 1] as const) for (const i of fired[k]) {
            if (shell?.hidden.has(i) || !shipAt(game.seas[k], i) || (i + tick / 9) % 5 >= 1) continue;
            const [x, y] = cellCenter(screenX(k), i);
            fx.emit({ x, y: y - 9, count: 1, color: '#3B4048', speed: 0.5, life: 46, size: 6, gravity: -0.03, angle: -1.2, spread: 0.5, shape: 'kruh' });
          }
        }
        if (shell) { if (--shell.left <= 0) land(); return; }
        if (wait > 0) { if (--wait === 0) settled(); return; }
        if (!twoPlayers && game.turn === 1) { fire(aiTarget(game.seas[0], level, aiRng)); return; }
        if (!p.released) return;
        const x = Math.floor((p.x - RX) / CELL), y = Math.floor((p.y - BY) / CELL);
        if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
        if (!fire(y * SIZE + x)) { ctx.audio.play('error'); return; }
        shots++;
        api.score(shots);
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        const still = ctx.theme.reducedMotion ? 0 : time;
        const me = phase === 'rozmisteni' ? placing : twoPlayers ? viewer : 0, enemy = me === 0 ? 1 : 0;
        const over = game.winner >= 0 && !shell;
        const shooter = shell ? (shell.sea === 0 ? 1 : 0) : game.turn;
        const status = over ? (twoPlayers ? `Vyhrál hráč ${game.winner + 1}` : game.winner === 0 ? 'Vyhrál jsi!' : 'Počítač vyhrál')
          : phase !== 'boj' ? (phase === 'rozmisteni' ? 'Rozmísti flotilu' : '') : twoPlayers ? `Střílí hráč ${shooter + 1}` : shooter === 0 ? 'Střílíš' : 'Střílí počítač';
        drawTable(c);
        drawHeader(c, VW, `Výstřely ${shots}`, status, ctx.theme);
        if (phase === 'predani') {
          banner(c, VW / 2, VH / 2, `Předej zařízení hráči ${handover.to + 1}`, 'Ťukni, až se druhý nedívá.', 1, '#FFD76A');
          return;
        }
        const none: ReadonlySet<number> = new Set();
        const view = (sea: 0 | 1, x0: number, own: boolean): SeaView => ({ sea: game.seas[sea], x0, own, hidden: shell?.sea === sea ? shell.hidden : none, fired: fired[sea], dragged: own && drag?.moved ? drag.ship : undefined });
        const fleet = (sea: 0 | 1, x0: number): void => drawFleet(c, x0, game.seas[sea].ships.map((s) => ({ length: s.cells.length, sunk: s.cells.every((q) => game.seas[sea].shots.has(q) && !(shell?.sea === sea && shell.hidden.has(q))) })));
        // Moje moře vlevo (s loděmi), soupeřovo vpravo (naslepo).
        drawSea(c, LX, twoPlayers ? `Moře hráče ${me + 1}` : 'Tvoje moře', false, still);
        drawContents(c, view(me, LX, true), motion, still);
        if (phase === 'boj') {
          drawSea(c, RX, twoPlayers ? `Moře hráče ${enemy + 1}` : 'Soupeřovo moře', shooter === me && !over, still);
          drawContents(c, view(enemy, RX, over), motion, still);
          fleet(me, LX);
          fleet(enemy, RX);
          const p = ctx.input.pointer, x = Math.floor((p.x - RX) / CELL), y = Math.floor((p.y - BY) / CELL);
          if (!shell && !wait && !over && shooter === me && x >= 0 && y >= 0 && x < SIZE && y < SIZE && !game.seas[enemy].shots.has(y * SIZE + x)) drawAim(c, RX, y * SIZE + x, still);
        } else {
          c.fillStyle = '#B9C8D6'; c.font = '500 15px Inter, system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'middle';
          ['Loď přetáhni, kam chceš.', 'Ťuknutím ji otočíš.', '', 'Flotila: čtyřka, dvě trojky,', 'tři dvojky a čtyři jednotky.', '', 'Lodě se nedotýkají ani rohem.', 'Kdo zasáhne, střílí znovu.'].forEach((line, k) => c.fillText(line, RX, BY + 40 + k * 25));
          if (drag?.moved) {
            const s = game.seas[placing].ships[drag.ship]!, [x, y] = dropAt(drag), p = ctx.input.pointer;
            const fits = fitsAt(game.seas[placing], drag.ship, x, y, drag.horizontal);
            drawShip(c, { x: LX + x * CELL, y: BY + y * CELL, length: s.cells.length, horizontal: drag.horizontal, sunk: 0, alpha: 0.4, bad: !fits }, 0, 0);
            drawShip(c, { x: p.x - drag.dx, y: p.y - drag.dy, length: s.cells.length, horizontal: drag.horizontal, sunk: 0, lift: 1 }, 0, 0);
          }
        }
        if (shell) drawShell(c, ...shell.from, ...shell.to, motion.t('let'));
        fx.render(c);
        if (message && !over) {
          c.fillStyle = '#F2F7FB'; c.font = '700 17px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(message, VW / 2, VH - 24);
        }
        if (over) banner(c, VW / 2, BY + SIDE / 2, status, `Výstřelů: ${shots}`, ease.back(clamp01((85 - wait) / 20)), '#FFD76A');
        for (const b of buttons()) drawButton(c, b, ctx.theme);
      },
    };
  });
}

/** Vejde se loď na místo? Jen pro obarvení náhledu, o přesunu rozhodují pravidla. */
function fitsAt(sea: Sea, ship: number, x: number, y: number, horizontal: boolean): boolean {
  return sea.ships[ship]!.cells.every((_, k) => {
    const a = x + (horizontal ? k : 0), b = y + (horizontal ? 0 : k);
    if (a < 0 || b < 0 || a >= SIZE || b >= SIZE) return false;
    return sea.ships.every((s, i) => i === ship || s.cells.every((q) => Math.abs(q % SIZE - a) > 1 || Math.abs(Math.floor(q / SIZE) - b) > 1));
  });
}

let attract: LodeGame | null = null;
let attractFired = new Set<number>();
let attractTick = -1;
let attractTime = 0;
let show = createMotion();
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.winner >= 0) { attract = createLode(`ukazka${Math.floor(t)}`); attractFired = new Set(); show = createMotion(); for (let k = 0; k < 26; k++) shootShow(attract, `z${k}`); }
  show.tick(Math.max(0, Math.min(0.1, t - attractTime)));
  attractTime = t;
  const beat = Math.floor(t * 1.4);
  if (beat !== attractTick) { attractTick = beat; const cell = shootShow(attract, `a${beat}`); show.play(`voda${RX}:${cell}`, SPLASH); }
  drawTable(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (SIDE + 22);
  c.save();
  c.translate(canvas.width / 2 - (RX + SIDE / 2) * scale, canvas.height / 2 - (BY + SIDE / 2) * scale);
  c.scale(scale, scale);
  drawSea(c, RX, '', false, t);
  drawContents(c, { sea: attract.seas[1], x0: RX, own: true, hidden: new Set(), fired: attractFired }, show, t);
  c.restore();
}
function shootShow(g: LodeGame, seed: string): number {
  g.turn = 0;
  const cell = aiTarget(g.seas[1], 'tezka', createRng(seed));
  g.fire(cell);
  attractFired.add(cell);
  return cell;
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
