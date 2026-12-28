/**
 * Okruh — závodní trať a fyzika motokár.
 *
 * Trať je uzavřená křivka (Catmull-Rom přes náhodné body kolem středu),
 * převzorkovaná po jednotce délky. Poloha na trati = index nejbližšího
 * bodu; kolo se počítá jen s průjezdem polovinou trati, aby nešlo
 * podvádět couváním přes start.
 */

import { createRng } from '@vevit-games/engine/core';

export const OKRUH_RULES_VERSION = 2;
export const LAPS = 3;
export const MAX_SPEED = 0.62;

/** Strom u trati: `r` je měřítko, kmen je překážka. */
export interface Tree { x: number; z: number; r: number }
export interface Track { pts: [number, number][]; width: number; trees: Tree[] }

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

export function createTrack(seed: string): Track {
  const rng = createRng(`okruh:${seed}`);
  const width = 9;
  for (;;) {
    const n = rng.int(9, 14);
    const ctrl: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rng.range(-0.15, 0.15);
      const r = rng.range(38, 70);
      ctrl.push([Math.cos(a) * r * 1.3, Math.sin(a) * r]);
    }
    const dense: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const p0 = ctrl[(i + n - 1) % n]!, p1 = ctrl[i]!, p2 = ctrl[(i + 1) % n]!, p3 = ctrl[(i + 2) % n]!;
      for (let k = 0; k < 40; k++) {
        const t = k / 40;
        dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
      }
    }
    // Převzorkování po jednotce délky.
    const pts: [number, number][] = [dense[0]!];
    let carry = 0;
    for (let i = 1; i <= dense.length; i++) {
      const a = dense[i - 1]!, b = dense[i % dense.length]!;
      let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      let t0 = 0;
      while (carry + seg >= 1.5) {
        const step = 1.5 - carry;
        t0 += step / Math.hypot(b[0] - a[0], b[1] - a[1]);
        pts.push([a[0] + (b[0] - a[0]) * t0, a[1] + (b[1] - a[1]) * t0]);
        seg -= step;
        carry = 0;
      }
      carry += seg;
    }
    if (carry < 0.5) pts.pop();
    if (validTrack(pts, width)) return { pts, width, trees: plantTrees(seed, pts, width) };
  }
}

function plantTrees(seed: string, pts: [number, number][], width: number): Tree[] {
  const rng = createRng(`stromy:${seed}`);
  const out: Tree[] = [];
  for (let k = 0; k < 420 && out.length < 170; k++) {
    const x = rng.range(-150, 150), z = rng.range(-120, 120), r = rng.range(1.1, 2.3);
    let near = Infinity;
    for (let i = 0; i < pts.length; i += 3) near = Math.min(near, Math.hypot(pts[i]![0] - x, pts[i]![1] - z));
    if (near > width / 2 + 4) out.push({ x, z, r });
  }
  return out;
}

/** Trať se nesmí přiblížit sama k sobě (jinak by se silnice překrývaly). */
export function validTrack(pts: [number, number][], width: number): boolean {
  const n = pts.length;
  for (let i = 0; i < n; i += 2) for (let j = i + 24; j < n; j += 2) {
    if (n - (j - i) < 24) continue;
    if (Math.hypot(pts[i]![0] - pts[j]![0], pts[i]![1] - pts[j]![1]) < width * 1.8) return false;
  }
  // Ostré zatáčky taky ne.
  for (let i = 0; i < n; i++) {
    const a = pts[i]!, b = pts[(i + 4) % n]!, c = pts[(i + 8) % n]!;
    const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]), h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    if (Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1))) > 0.75) return false;
  }
  return true;
}

export function nearest(track: Track, x: number, z: number, hint = -1): number {
  const n = track.pts.length;
  let best = 0, bestD = Infinity;
  const range = hint < 0 ? n : 40;
  for (let k = -range; k <= range; k++) {
    const i = hint < 0 ? k + range : (hint + k + n) % n;
    if (hint < 0 && i >= n) break;
    const p = track.pts[(i + n) % n]!;
    const d = (p[0] - x) ** 2 + (p[1] - z) ** 2;
    if (d < bestD) { bestD = d; best = (i + n) % n; }
  }
  return best;
}

export interface Car { x: number; z: number; heading: number; speed: number; idx: number; lap: number; half: boolean; finished: number; offroad: boolean; lane: number;
  /** Rychlost do strany (smyk). */
  slip: number;
  /** Jak dlouho drží smyk; na výjezdu se promění v krátké zrychlení. */
  drift: number;
  boost: number;
  /** Uhýbání při předjíždění, jen u počítače. */
  dodge: number;
  /** Poslední náraz (0 až 1), jen pro efekty. */
  bump: number }
export interface Controls { steer: number; throttle: number; drift?: boolean }

export function startGrid(track: Track, count: number): Car[] {
  const n = track.pts.length;
  return Array.from({ length: count }, (_, k) => {
    const i = (n - 3 - Math.floor(k / 2) * 4 + n) % n;
    const p = track.pts[i]!, q = track.pts[(i + 1) % n]!;
    const heading = Math.atan2(q[1] - p[1], q[0] - p[0]);
    const side = k % 2 ? 1 : -1;
    return { x: p[0] - Math.sin(heading) * side * 2.2, z: p[1] + Math.cos(heading) * side * 2.2, heading, speed: 0, idx: i, lap: 0, half: false, finished: 0, offroad: false, lane: side * 1.5, slip: 0, drift: 0, boost: 0, dodge: 0, bump: 0 };
  });
}

/** Nejmenší smyk, který se počítá jako řízený, a po kolika krocích dá zrychlení. */
export const DRIFT_SLIP = 0.07;
export const DRIFT_TICKS = 24;
const BOOST_TICKS = 45;

const worldVelocity = (c: Car): [number, number] => {
  const x = Math.cos(c.heading), z = Math.sin(c.heading);
  return [x * c.speed - z * c.slip, z * c.speed + x * c.slip];
};
const setVelocity = (c: Car, vx: number, vz: number): void => {
  const x = Math.cos(c.heading), z = Math.sin(c.heading);
  c.speed = vx * x + vz * z;
  c.slip = vz * x - vx * z;
};

export function stepCar(car: Car, c: Controls, track: Track, tick: number): void {
  const n = track.pts.length;
  car.idx = nearest(track, car.x, car.z, car.idx);
  const p = track.pts[car.idx]!;
  car.offroad = Math.hypot(p[0] - car.x, p[1] - car.z) > track.width / 2;
  car.bump *= 0.9;
  const top = (car.offroad ? MAX_SPEED * 0.42 : MAX_SPEED) * (car.boost > 0 ? 1.18 : 1);
  car.speed += c.throttle > 0 ? c.throttle * (car.boost > 0 ? 0.02 : 0.011) * (1 - car.speed / top) : c.throttle * 0.02;
  car.speed *= car.offroad ? 0.975 : 0.996;
  if (car.speed > top) car.speed -= (car.speed - top) * 0.06;
  car.speed = Math.max(-0.15, car.speed);
  if (car.boost > 0) car.boost--;

  // Zatočí se karoserie, směr pohybu zůstává: rozdíl je boční skluz, který brzdí přilnavost.
  const sliding = !!c.drift && car.speed > MAX_SPEED * 0.45 && Math.abs(c.steer) > 0.2;
  const response = Math.min(1, Math.abs(car.speed) / 0.22);
  const turn = c.steer * (sliding ? 0.058 : 0.042) * response * Math.sign(car.speed || 1) * (1 - Math.min(0.35, Math.abs(car.speed)));
  const [vx, vz] = worldVelocity(car);
  car.heading += turn;
  setVelocity(car, vx, vz);
  const grip = car.offroad ? 0.14 : sliding ? 0.085 : 0.3;
  const lost = car.slip * grip;
  car.slip -= lost;
  // Část bočního pohybu se vrátí do rychlosti vpřed, zbytek sežerou pneumatiky.
  car.speed += Math.sign(car.speed || 1) * Math.abs(lost) * (sliding ? 0.34 : 0.22);
  if (sliding && !car.offroad && Math.abs(car.slip) > DRIFT_SLIP) car.drift++;
  else if (!sliding) {
    if (car.drift >= DRIFT_TICKS && !car.offroad) car.boost = BOOST_TICKS;
    car.drift = 0;
  }

  const [mx, mz] = worldVelocity(car);
  car.x += mx;
  car.z += mz;
  for (const tree of track.trees) {
    const dx = car.x - tree.x, dz = car.z - tree.z, reach = 0.75 + tree.r * 0.22;
    const d = Math.hypot(dx, dz);
    if (d >= reach || d < 1e-6) continue;
    const nx = dx / d, nz = dz / d, into = mx * nx + mz * nz;
    car.x = tree.x + nx * reach;
    car.z = tree.z + nz * reach;
    if (into < 0) {
      setVelocity(car, (mx - 1.5 * into * nx) * 0.7, (mz - 1.5 * into * nz) * 0.7);
      car.bump = Math.max(car.bump, Math.min(1, -into * 3));
    }
  }
  const prev = car.idx;
  car.idx = nearest(track, car.x, car.z, car.idx);
  if (car.idx > n * 0.4 && car.idx < n * 0.6) car.half = true;
  if (prev > n * 0.85 && car.idx < n * 0.15 && car.half) {
    car.lap++;
    car.half = false;
    if (car.lap >= LAPS && !car.finished) car.finished = tick;
  }
}

/** Vzdálenost do cíle pro pořadí (víc = dál). */
export const progress = (car: Car, track: Track): number => (car.finished ? 1e9 - car.finished : car.lap * track.pts.length + (car.half || car.idx < track.pts.length * 0.5 ? car.idx : car.idx - track.pts.length));

export function aiControls(car: Car, track: Track, skill: number, others: readonly Car[] = []): Controls {
  const n = track.pts.length;
  // Pomalejší auto těsně před námi se objíždí po volnější straně.
  let dodge = 0;
  for (const o of others) {
    if (o === car) continue;
    const ahead = (o.idx - car.idx + n) % n;
    if (ahead < 1 || ahead > 7 || o.speed > car.speed + 0.04) continue;
    const side = -Math.sin(car.heading) * (o.x - car.x) + Math.cos(car.heading) * (o.z - car.z);
    if (Math.abs(side) < 1.9) dodge = side > 0 ? -2.4 : 2.4;
  }
  car.dodge += (dodge - car.dodge) * 0.06;
  const lane = Math.max(-track.width / 2 + 1, Math.min(track.width / 2 - 1, car.lane + car.dodge));
  const look = Math.round(5 + car.speed * 14);
  const i = (car.idx + look) % n;
  const p = track.pts[i]!, q = track.pts[(i + 1) % n]!;
  const h = Math.atan2(q[1] - p[1], q[0] - p[0]);
  const tx = p[0] - Math.sin(h) * lane, tz = p[1] + Math.cos(h) * lane;
  let diff = Math.atan2(tz - car.z, tx - car.x) - car.heading;
  diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  // Zatáčka před námi → zpomalit.
  const a = track.pts[(car.idx + 6) % n]!, b = track.pts[(car.idx + 18) % n]!, d = track.pts[(car.idx + 30) % n]!;
  const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]), h2 = Math.atan2(d[1] - b[1], d[0] - b[0]);
  const bend = Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1)));
  const target = MAX_SPEED * skill * (1 - Math.min(0.5, bend * 0.9));
  return { steer: Math.max(-1, Math.min(1, diff * 3)), throttle: car.speed < target ? 1 : car.speed > target + 0.05 ? -0.4 : 0 };
}

/** Odstrčení aut od sebe. */
export function collide(cars: Car[]): boolean {
  let hit = false;
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
    const a = cars[i]!, b = cars[j]!;
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
    if (d < 1.6 && d > 1e-6) {
      const push = (1.6 - d) / 2;
      a.x -= (dx / d) * push; a.z -= (dz / d) * push;
      b.x += (dx / d) * push; b.z += (dz / d) * push;
      // Impuls podél spojnice: rychlejší auto předá pohyb pomalejšímu.
      const nx = dx / d, nz = dz / d;
      const [ax, az] = worldVelocity(a), [bx, bz] = worldVelocity(b);
      const closing = (ax - bx) * nx + (az - bz) * nz;
      if (closing > 0) {
        const j = closing * 0.75;
        setVelocity(a, ax - nx * j, az - nz * j);
        setVelocity(b, bx + nx * j, bz + nz * j);
        a.bump = Math.max(a.bump, Math.min(1, closing * 4));
        b.bump = Math.max(b.bump, Math.min(1, closing * 4));
      }
      hit = true;
    }
  }
  return hit;
}
