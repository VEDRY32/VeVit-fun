/**
 * Přes silnici — šipky / tap nad, pod nebo vedle ježka. Pruhy se generují
 * ze seedu podle čísla řádku; auta a klády se pohybují čistě podle času,
 * takže svět nemá žádný proměnný stav kromě ježka.
 */

import {
  createSwipe, mountCanvasGame, drawHeader, createParticles, herniPaleta, shade,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { manifest } from './manifest.js';

export { manifest };

const VW = 540;
const VH = 660;
const CELL = 60;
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

type LaneKind = 'trava' | 'silnice' | 'reka' | 'koleje';
interface Lane { kind: LaneKind; speed: number; items: { start: number; len: number; color: string }[]; trees: number[]; trainPeriod: number; trainPhase: number }

const CAR_COLORS = [herniPaleta.cervena, herniPaleta.modra, herniPaleta.zluta, herniPaleta.fialova, herniPaleta.oranzova, '#E5E7EB'];

function makeLane(seed: string, row: number): Lane {
  const rng = createRng(`${seed}:${row}`);
  const lane: Lane = { kind: 'trava', speed: 0, items: [], trees: [], trainPeriod: 0, trainPhase: 0 };
  const hard = Math.min(1, row / 160);
  if (row < 3) { lane.trees = row === 0 ? [0, 8] : []; return lane; }
  const roll = rng.next();
  if (roll < 0.3 - hard * 0.08) {
    lane.kind = 'trava';
    for (let c = 0; c < COLS; c++) if (rng.chance(0.18 + hard * 0.1)) lane.trees.push(c);
    if (lane.trees.length >= COLS - 1) lane.trees = lane.trees.slice(0, 4);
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

    const die = (why: string): void => {
      if (hog.dead) return;
      hog.dead = true;
      deathAt = 50;
      api.juice.shake(why === 'reka' ? 3 : 7, 0.3);
      ctx.audio.play(why === 'reka' ? 'error' : 'hit');
      fx.emit({ x: hog.x * CELL + CELL / 2, y: rowY(hog.row) + CELL / 2, count: 24, color: why === 'reka' ? '#7DD3FC' : '#A8A29E', speed: 3, life: 30 });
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
      ctx.audio.play('move');
      if (hog.row > best) { best = hog.row; api.score(best); if (best % 50 === 0) { ctx.audio.play('levelUp'); api.juice.float(VW / 2, 120, `${best}!`, herniPaleta.zluta, 30); } }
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
        if (hog.dead) { if (--deathAt <= 0) api.finish({ win: false, score: best, stats: { radky: best } }); return; }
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
        // Klády nesou ježka.
        if (hog.hop === 0 && l.kind === 'reka') {
          const on = l.items.some((it) => { const x = itemX(l, it, t); return hog.x + 0.5 > x && hog.x + 0.5 < x + it.len; });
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
        cam += Math.max(0, target - cam) * 0.08 + (idle > 240 ? 0.012 : 0.002 + Math.min(0.006, best / 30000));
        if (hog.row < cam - 0.2) die('kamera');
      },
      draw(c) {
        const first = Math.floor(cam) - 1, last = first + Math.ceil(VH / CELL) + 2;
        for (let r = first; r <= last; r++) {
          const y = rowY(r);
          const l = lane(Math.max(0, r));
          const base = l.kind === 'trava' ? (r % 2 ? '#4D7C0F' : '#65A30D') : l.kind === 'silnice' ? '#374151' : l.kind === 'reka' ? '#0EA5E9' : '#57534E';
          c.fillStyle = r < 0 ? '#3F6212' : base;
          c.fillRect(0, y, VW, CELL);
          if (r < 0) continue;
          if (l.kind === 'silnice') {
            c.fillStyle = 'rgba(255,255,255,0.4)';
            for (let x = 10; x < VW; x += 60) c.fillRect(x, y + CELL - 3, 30, 3);
            for (const it of l.items) {
              const x = itemX(l, it, t) * CELL;
              const w = it.len * CELL - 8;
              c.fillStyle = it.color;
              c.beginPath(); c.roundRect(x + 4, y + 10, w, CELL - 20, 8); c.fill();
              c.fillStyle = shade(it.color, -0.35);
              c.fillRect(x + 4 + w * (l.speed > 0 ? 0.55 : 0.15), y + 14, w * 0.28, CELL - 28);
              c.fillStyle = '#111827';
              c.fillRect(x + 10, y + 6, 12, 5); c.fillRect(x + w - 10, y + 6, 12, 5);
              c.fillRect(x + 10, y + CELL - 11, 12, 5); c.fillRect(x + w - 10, y + CELL - 11, 12, 5);
            }
          } else if (l.kind === 'reka') {
            c.fillStyle = 'rgba(255,255,255,0.15)';
            for (let x = (t * l.speed * CELL) % 40; x < VW; x += 40) c.fillRect(x, y + 20 + (r % 3) * 8, 14, 2);
            for (const it of l.items) {
              const x = itemX(l, it, t) * CELL;
              c.fillStyle = it.color;
              c.beginPath(); c.roundRect(x + 2, y + 9, it.len * CELL - 4, CELL - 18, 14); c.fill();
              c.strokeStyle = '#78350F';
              c.lineWidth = 2;
              for (let k = 1; k < it.len; k++) { c.beginPath(); c.moveTo(x + k * CELL, y + 13); c.lineTo(x + k * CELL, y + CELL - 13); c.stroke(); }
            }
          } else if (l.kind === 'koleje') {
            c.fillStyle = '#78716C';
            for (let x = 0; x < VW; x += 20) c.fillRect(x, y + 8, 8, CELL - 16);
            c.fillStyle = '#D6D3D1';
            c.fillRect(0, y + 16, VW, 4); c.fillRect(0, y + CELL - 20, VW, 4);
            const tr = train(l, t);
            if (tr.warn && Math.floor(t / 8) % 2) { c.fillStyle = herniPaleta.cervena; c.beginPath(); c.arc(VW - 20, y + 10, 7, 0, Math.PI * 2); c.fill(); }
            c.fillStyle = herniPaleta.cervena;
            c.beginPath(); c.roundRect(tr.x * CELL, y + 6, l.items[0]!.len * CELL, CELL - 12, 6); c.fill();
            c.fillStyle = '#FEF3C7';
            for (let k = 0; k < l.items[0]!.len; k++) c.fillRect(tr.x * CELL + k * CELL + 14, y + 16, 30, 12);
          } else {
            for (const col of l.trees) {
              const x = col * CELL;
              c.fillStyle = '#3F2A14';
              c.fillRect(x + 25, y + 34, 10, 20);
              c.fillStyle = '#166534';
              c.beginPath(); c.arc(x + 30, y + 26, 20, 0, Math.PI * 2); c.fill();
              c.fillStyle = '#22C55E';
              c.beginPath(); c.arc(x + 24, y + 20, 8, 0, Math.PI * 2); c.fill();
            }
          }
        }
        // Ježek.
        if (!hog.dead) {
          const k = hog.hop / 8;
          const x = (hog.x + (hog.fromX - hog.x) * k) * CELL + CELL / 2;
          const y = rowY(hog.row + (hog.fromRow - hog.row) * k) + CELL / 2 - Math.sin(k * Math.PI) * 14;
          c.save();
          c.translate(x, y);
          c.fillStyle = 'rgba(0,0,0,0.25)';
          c.beginPath(); c.ellipse(0, 18, 18, 6, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#57381F';
          for (let s = -4; s <= 4; s++) { c.beginPath(); c.moveTo(s * 4 - 4, -4); c.lineTo(s * 4, -22 + Math.abs(s) * 2); c.lineTo(s * 4 + 4, -4); c.fill(); }
          c.fillStyle = '#7C5232';
          c.beginPath(); c.ellipse(0, 0, 20, 15, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#E7C9A0';
          const fx2 = hog.face === 3 ? -12 : hog.face === 1 ? 12 : 0;
          c.beginPath(); c.ellipse(fx2, 6, 10, 8, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#111827';
          c.beginPath(); c.arc(fx2 - 4, 3, 2, 0, Math.PI * 2); c.arc(fx2 + 4, 3, 2, 0, Math.PI * 2); c.fill();
          c.beginPath(); c.arc(fx2 + (hog.face === 3 ? -9 : hog.face === 1 ? 9 : 0), 9, 2.5, 0, Math.PI * 2); c.fill();
          c.restore();
        }
        fx.render(c);
        drawHeader(c, VW, `Řádek ${best}`, hog.dead ? 'Au!' : idle > 200 ? 'Pospěš si!' : 'Kupředu', ctx.theme);
      },
    };
  });
}

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  c.save();
  c.scale(canvas.width / VW, canvas.height / VH);
  const ticks = t * 60;
  for (let r = 0; r < 12; r++) {
    const l = makeLane('ukazka', r + 3);
    const y = VH - (r + 1) * CELL;
    c.fillStyle = l.kind === 'trava' ? '#65A30D' : l.kind === 'silnice' ? '#374151' : l.kind === 'reka' ? '#0EA5E9' : '#57534E';
    c.fillRect(0, y, VW, CELL);
    for (const it of l.kind === 'koleje' ? [] : l.items) {
      c.fillStyle = it.color;
      c.beginPath(); c.roundRect(itemX(l, it, ticks) * CELL + 4, y + 10, it.len * CELL - 8, CELL - 20, 8); c.fill();
    }
  }
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
