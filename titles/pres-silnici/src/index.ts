/**
 * Přes silnici — šipky / tap nad, pod nebo vedle ježka. Pruhy se generují
 * ze seedu podle čísla řádku; auta a klády se pohybují čistě podle času,
 * takže svět nemá žádný proměnný stav kromě ježka.
 */

import {
  createSwipe, mountCanvasGame, drawHeader, createParticles, herniPaleta,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { manifest } from './manifest.js';
import { CELL, drawApple, drawCar, drawGround, drawHedgehog, drawLog, drawSignal, drawTrain, drawTree, type LaneKind } from './render.js';

export { manifest };

const VW = 540;
const VH = 660;
const COLS = 9;
const PERIOD = COLS + 6;

export const controlHints = [
  { action: 'up', label: 'Skok', keys: 'šipky / WASD' },
  { action: 'pointer', label: 'Skok směrem k místu ťuknutí', keys: 'tap' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'skok dopředu' },
  { action: 'pointer', keys: 'švihni', label: 'skok do stran a zpět' },
];

interface Lane { kind: LaneKind; speed: number; items: { start: number; len: number; color: string }[]; trees: number[]; apple: number; trainPeriod: number; trainPhase: number }

const CAR_COLORS = [herniPaleta.cervena, herniPaleta.modra, herniPaleta.zluta, herniPaleta.fialova, herniPaleta.oranzova, '#E5E7EB'];

function makeLane(seed: string, row: number): Lane {
  const rng = createRng(`${seed}:${row}`);
  const lane: Lane = { kind: 'trava', speed: 0, items: [], trees: [], apple: -1, trainPeriod: 0, trainPhase: 0 };
  const hard = Math.min(1, row / 160);
  if (row < 3) { lane.trees = row === 0 ? [0, 8] : []; return lane; }
  const roll = rng.next();
  if (roll < 0.3 - hard * 0.08) {
    lane.kind = 'trava';
    for (let c = 0; c < COLS; c++) if (rng.chance(0.18 + hard * 0.1)) lane.trees.push(c);
    if (lane.trees.length >= COLS - 1) lane.trees = lane.trees.slice(0, 4);
    // Jablko leží jen na volném poli.
    const spot = rng.int(0, COLS);
    if (rng.chance(0.4) && !lane.trees.includes(spot)) lane.apple = spot;
    return lane;
  }
  const dir = rng.chance(0.5) ? 1 : -1;
  if (roll < 0.66) {
    lane.kind = 'silnice';
    lane.speed = dir * rng.range(0.025, 0.045 + hard * 0.05);
    const n = rng.int(1, 4);
    const len = rng.chance(0.25) ? 2 : 1;
    for (let k = 0; k < n; k++) lane.items.push({ start: k * (PERIOD / n) + rng.range(0, 1.5), len, color: rng.pick(CAR_COLORS) });
  } else if (roll < 0.9) {
    lane.kind = 'reka';
    lane.speed = dir * rng.range(0.018, 0.03 + hard * 0.025);
    const n = rng.int(2, 4);
    for (let k = 0; k < n; k++) lane.items.push({ start: k * (PERIOD / n), len: rng.int(2, 5) - (hard > 0.6 ? 1 : 0), color: '#92400E' });
  } else {
    lane.kind = 'koleje';
    lane.speed = dir * 0.45;
    lane.trainPeriod = rng.int(260, 420);
    lane.trainPhase = rng.int(0, lane.trainPeriod);
    lane.items.push({ start: 0, len: 9, color: herniPaleta.cervena });
  }
  return lane;
}

/** Levý okraj předmětu v buňkách v čase `t` (v krocích). */
function itemX(lane: Lane, item: { start: number }, t: number): number {
  const raw = item.start + lane.speed * t;
  return (((raw % PERIOD) + PERIOD) % PERIOD) - 3;
}

/** Vlak: kde je čelo, a jestli bliká výstraha. */
function train(lane: Lane, t: number): { x: number; warn: boolean } {
  const k = (t + lane.trainPhase) % lane.trainPeriod;
  const run = k * Math.abs(lane.speed);
  const len = lane.items[0]!.len;
  const x = lane.speed > 0 ? run - len - 2 : COLS + 2 - run;
  return { x, warn: lane.trainPeriod - k < 70 };
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const lanes = new Map<number, Lane>();
    const lane = (r: number): Lane => { let l = lanes.get(r); if (!l) { l = makeLane(ctx.seed, r); lanes.set(r, l); } return l; };
    const fx = createParticles(ctx.rng.fork('fx'), 300);
    const hog = { row: 0, x: 4, hop: 0, fromRow: 0, fromX: 4, face: 0 as number, dead: false };
    let cam = -2;
    let best = 0;
    let t = 0;
    let idle = 0;
    let deathAt = 0;
    let deathBy = '';

    /** Jablko přidá pět bodů a chvíli drží kameru na místě. */
    const eaten = new Set<number>();
    let apples = 0;
    let calm = 0;
    let camBefore = cam;
    const total = (): number => best + apples * 5;

    const die = (why: string): void => {
      if (hog.dead) return;
      hog.dead = true;
      deathAt = 50;
      api.juice.shake(why === 'reka' ? 3 : 7, 0.3);
      ctx.audio.play(why === 'reka' ? 'splash' : 'hit');
      deathBy = why;
      if (why !== 'reka') api.juice.freeze(0.07);
      const x = hog.x * CELL + CELL / 2, y = rowY(hog.row) + CELL / 2;
      if (why === 'reka') fx.emit({ x, y, count: 34, color: '#BAE6FD', speed: 3.6, speedVariance: 2, life: 36, size: 7, gravity: 0.16, angle: -Math.PI / 2, spread: 1.4, shape: 'kruh' });
      else fx.emit({ x, y, count: 24, color: '#6E4A2B', speed: 3.4, speedVariance: 2, life: 34, size: 6, gravity: 0.1, shape: 'ulomek' });
    };
    const rowY = (r: number): number => VH - (r - cam + 1) * CELL;
    const blocked = (r: number, x: number): boolean => r < 0 || x < -0.01 || x > COLS - 0.99 || (lane(r).kind === 'trava' && lane(r).trees.includes(Math.round(x)));

    let queued: [number, number] | null = null;
    const jump = (dr: number, dc: number): void => {
      if (hog.dead) return;
      // Stisk během skoku se nezahodí — provede se hned po dopadu.
      if (hog.hop > 0) { queued = [dr, dc]; return; }
      const target = { row: hog.row + dr, x: lane(hog.row + dr).kind === 'reka' ? hog.x + dc : Math.round(hog.x) + dc };
      if (blocked(target.row, target.x)) { ctx.audio.play('tick'); return; }
      hog.fromRow = hog.row; hog.fromX = hog.x;
      hog.row = target.row; hog.x = target.x;
      hog.hop = 8;
      hog.face = dc !== 0 ? (dc > 0 ? 1 : 3) : dr > 0 ? 0 : 2;
      idle = 0;
      ctx.audio.play('jump', 1.2);
      if (hog.row > best) { best = hog.row; api.score(total()); if (best % 50 === 0) { ctx.audio.play('levelUp'); api.juice.float(VW / 2, 120, `${best}!`, herniPaleta.zluta, 30); } }
    };

    const swipe = createSwipe(el, (dir) => {
      ctx.input.setVirtual(dir, true);
      ctx.input.setVirtual(dir, false);
    });

    return {
      destroy: () => swipe.destroy(),
      update() {
        fx.update();
        if (api.isFinished()) return;
        t++;
        camBefore = cam;
        if (hog.dead) { if (--deathAt <= 0) api.finish({ win: false, score: total(), stats: { radky: best, jablka: apples } }); return; }
        const input = ctx.input;
        if (input.pressed('up')) jump(1, 0);
        else if (input.pressed('down')) jump(-1, 0);
        else if (input.pressed('left')) jump(0, -1);
        else if (input.pressed('right')) jump(0, 1);
        const p = input.pointer;
        if (p.released && p.y > 44 && !swipe.swiped()) {
          const hx = hog.x * CELL + CELL / 2, hy = rowY(hog.row) + CELL / 2;
          const dx = p.x - hx, dy = p.y - hy;
          // Prstem se ťuká kamkoli a do stran se švihá: hráč nemusí mířit na ježka.
          if (p.slop > 0) jump(1, 0);
          else if (Math.abs(dx) > Math.abs(dy) * 1.2 && Math.abs(dx) > CELL * 0.5) jump(0, dx > 0 ? 1 : -1);
          else if (dy > CELL * 0.5) jump(-1, 0);
          else jump(1, 0);
        }
        if (hog.hop > 0 && --hog.hop === 0 && queued) { const [dr, dc] = queued; queued = null; jump(dr, dc); }
        const l = lane(hog.row);
        if (hog.hop === 7) {
          const y = rowY(hog.fromRow) + CELL / 2 + 16;
          fx.emit({ x: hog.fromX * CELL + CELL / 2, y, count: 5, color: lane(hog.fromRow).kind === 'reka' ? '#BAE6FD' : '#D6CDB8', speed: 1.2, life: 18, size: 5, gravity: 0, shape: 'kruh' });
        }
        if (hog.hop === 0 && l.apple === Math.round(hog.x) && l.kind === 'trava' && !eaten.has(hog.row)) {
          eaten.add(hog.row);
          apples++;
          calm = 150;
          api.score(total());
          ctx.audio.play('coin');
          api.juice.float(hog.x * CELL + CELL / 2, rowY(hog.row), '+5', herniPaleta.zluta, 22);
          fx.emit({ x: hog.x * CELL + CELL / 2, y: rowY(hog.row) + CELL / 2, count: 14, color: herniPaleta.cervena, speed: 2.4, life: 26, size: 5, gravity: 0.08, shape: 'jiskra', glow: true });
        }
        if (calm > 0) calm--;
        // Klády nesou ježka.
        if (hog.hop === 0 && l.kind === 'reka') {
          const on = l.items.some((it) => { const x = itemX(l, it, t); return hog.x + 0.72 > x && hog.x + 0.28 < x + it.len; });
          if (!on) { die('reka'); return; }
          hog.x += l.speed;
          if (hog.x < -0.6 || hog.x > COLS - 0.4) { die('reka'); return; }
        }
        if (hog.hop <= 3 && l.kind === 'silnice') {
          if (l.items.some((it) => { const x = itemX(l, it, t); return hog.x + 0.75 > x && hog.x + 0.25 < x + it.len; })) { die('auto'); return; }
        }
        if (l.kind === 'koleje') {
          const tr = train(l, t);
          if (hog.x + 0.75 > tr.x && hog.x + 0.25 < tr.x + l.items[0]!.len) { die('vlak'); return; }
        }
        // Kamera jde za ježkem a pomalu sama — kdo zaváhá, toho dožene.
        idle++;
        const target = hog.row - 3;
        cam += Math.max(0, target - cam) * 0.08 + (calm > 0 ? 0 : idle > 240 ? 0.012 : 0.002 + Math.min(0.006, best / 30000));
        if (hog.row < cam - 0.2) die('kamera');
      },
      draw(c, time, { alpha }) {
        const tt = hog.dead || api.isFinished() ? t : t - 1 + alpha;
        const view = camBefore + (cam - camBefore) * alpha;
        const top = (r: number): number => VH - (r - view + 1) * CELL;
        const still = ctx.theme.reducedMotion ? 0 : time;
        const first = Math.floor(view) - 1;
        const last = first + Math.ceil(VH / CELL) + 2;
        const kind = (r: number): LaneKind => (r < 0 ? 'trava' : lane(r).kind);
        // Nejdřív podklad všech pruhů, potom věci odzadu dopředu, aby koruny přesahovaly.
        for (let r = last; r >= first; r--) drawGround(c, kind(r), r, top(r), VW, r < 0 ? 0 : lane(r).speed * tt * CELL, still, kind(r + 1), kind(r - 1));
        for (let r = last; r >= first; r--) {
          const y = top(r);
          if (r >= 0) drawLane(c, lane(r), r, y, tt, still, eaten.has(r), hog.row === r && hog.hop === 0 && !hog.dead ? hog.x : -9);
          if (hog.row === r && deathBy !== 'reka') {
            const l = lane(r);
            const k = hog.hop > 0 ? Math.max(0, (hog.hop - alpha) / 8) : 0;
            const carried = l.kind === 'reka' && hog.hop === 0 ? l.speed * (alpha - 1) : 0;
            const x = (hog.x + carried + (hog.fromX - hog.x) * k) * CELL + CELL / 2;
            drawHedgehog(c, x, y + (hog.row - hog.fromRow) * k * CELL + CELL / 2, k, hog.face, still, hog.dead ? 1 : 0);
          }
        }
        fx.render(c, alpha);
        // Okraj, který hráče dohání.
        const danger = Math.max(0, Math.min(1, 1.6 - (hog.row - view)));
        if (danger > 0) { const f = c.createLinearGradient(0, VH - 90, 0, VH); f.addColorStop(0, 'rgba(239,68,68,0)'); f.addColorStop(1, `rgba(239,68,68,${0.55 * danger})`); c.fillStyle = f; c.fillRect(0, VH - 90, VW, 90); }
        drawHeader(c, VW, `Skóre ${total()}`, hog.dead ? 'Au!' : idle > 200 && calm === 0 ? 'Pospěš si!' : `Řádek ${best} · jablka ${apples}`, ctx.theme);
      },
    };
  });
}

/** Všechno, co v pruhu stojí nebo jede. */
function drawLane(c: CanvasRenderingContext2D, l: Lane, r: number, y: number, t: number, time: number, picked: boolean, rider: number): void {
  if (l.kind === 'silnice') for (const it of l.items) drawCar(c, itemX(l, it, t) * CELL, y, it.len, it.color, l.speed > 0, time);
  else if (l.kind === 'reka') for (const it of l.items) { const x = itemX(l, it, t); drawLog(c, x * CELL, y, it.len, time, rider + 0.5 > x && rider + 0.5 < x + it.len ? 1 : 0); }
  else if (l.kind === 'koleje') {
    const tr = train(l, t);
    drawTrain(c, tr.x * CELL, y, l.items[0]!.len, l.speed > 0, VW);
    drawSignal(c, VW - 22, y + 4, tr.warn || (tr.x < COLS && tr.x > -l.items[0]!.len), Math.floor(t / 14) % 2 === 0);
  } else {
    if (l.apple >= 0 && !picked) drawApple(c, l.apple * CELL + CELL / 2, y + CELL / 2, time);
    for (const col of l.trees) drawTree(c, col * CELL, y, col, r, time);
  }
}

const demo = new Map<number, Lane>();
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const scale = canvas.width / VW;
  const h = canvas.height / scale;
  const lane = (r: number): Lane => { let l = demo.get(r); if (!l) { l = makeLane('ukazka', r + 3); demo.set(r, l); } return l; };
  // Ježek skáče kupředu a kamera jede s ním; po čtyřiceti řádcích se začne znovu.
  const run = (t * 1.5) % 40;
  const row = Math.floor(run);
  const hop = Math.min(1, (run - row) * 2.4);
  const view = run - 1.4;
  c.save();
  c.scale(scale, scale);
  const top = (r: number): number => h - (r - view + 1) * CELL;
  const last = Math.floor(view) + Math.ceil(h / CELL) + 2;
  for (let r = last; r >= Math.floor(view) - 1; r--) drawGround(c, lane(Math.max(0, r)).kind, r, top(r), VW, lane(Math.max(0, r)).speed * t * 60 * CELL, t, lane(Math.max(0, r + 1)).kind, lane(Math.max(0, r - 1)).kind);
  for (let r = last; r >= Math.floor(view) - 1; r--) {
    if (r >= 0) drawLane(c, lane(r), r, top(r), t * 60, t, false, -9);
    if (r === row) drawHedgehog(c, 4 * CELL + CELL / 2, top(row - 1 + hop) + CELL / 2, hop < 1 ? hop : 0, 0, t);
  }
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
