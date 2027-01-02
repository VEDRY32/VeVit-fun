/** 3D scéna Okruhu: motokáry s natáčivými koly, stopy smyku, prach, tribuny a kopce kolem trati. */

import {
  box, cylinder, cone, sphere, disc, merge, triangles, compose, place, multiply, mat4, rgb, shade, between, herniPaleta, InstanceList,
  type Camera3D, type DrawOptions, type Mat4, type Mesh, type Renderer3D, type Vec3,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { DRIFT_TICKS, type Car, type Track } from '@vevit-games/rules/okruh';

export const CAR_COLORS = [herniPaleta.cervena, herniPaleta.modra, herniPaleta.zluta, herniPaleta.fialova];

interface Batch { mesh: Mesh; models: Float32Array; color?: string | Vec3; gloss?: number; pattern?: 'trava' | 'asfalt' | 'cihly' | 'sum' | 'drevo' | 'kov'; castShadow?: boolean; emissive?: boolean; after?: boolean }
export interface Scene { road: Mesh; ground: Mesh; wheel: Mesh; puff: Mesh; flat: Mesh; flame: Mesh; karts: Mesh[]; batches: Batch[] }

function kart(color: string): ReturnType<typeof merge> {
  const c = rgb(color), light = rgb(shade(color, 0.35)), dark = rgb('#161A22'), steel = rgb('#9AA3B2'), skin = rgb('#F3C79B'), suit = rgb(shade(color, -0.35)), white = rgb('#F8FAFC');
  return merge([
    { geometry: box(1.5, 0.12, 0.62), offset: [0, 0.2, 0], color: dark },
    { geometry: box(0.95, 0.24, 0.5), offset: [0.3, 0.33, 0], color: c },
    { geometry: box(0.4, 0.16, 0.42), offset: [0.86, 0.28, 0], color: light },
    { geometry: box(0.16, 0.1, 1.15), offset: [1.08, 0.2, 0], color: c },
    { geometry: box(0.7, 0.2, 0.2), offset: [-0.02, 0.28, 0.45], color: c },
    { geometry: box(0.7, 0.2, 0.2), offset: [-0.02, 0.28, -0.45], color: c },
    { geometry: box(0.5, 0.03, 0.16), offset: [0.34, 0.46, 0], color: white },
    { geometry: box(0.14, 0.5, 0.5), offset: [-0.42, 0.5, 0], color: dark },
    { geometry: box(0.36, 0.26, 0.4), offset: [-0.68, 0.38, 0], color: steel },
    { geometry: cylinder(0.05, 0.36, 7), offset: [-0.84, 0.55, 0.2], color: steel },
    { geometry: box(0.1, 0.06, 1.0), offset: [-0.86, 0.72, 0], color: c },
    { geometry: box(0.06, 0.24, 0.06), offset: [-0.84, 0.6, 0.36], color: dark },
    { geometry: box(0.06, 0.24, 0.06), offset: [-0.84, 0.6, -0.36], color: dark },
    { geometry: box(0.3, 0.42, 0.36), offset: [-0.2, 0.6, 0], color: suit },
    { geometry: box(0.36, 0.1, 0.09), offset: [0.06, 0.66, 0.17], color: suit },
    { geometry: box(0.36, 0.1, 0.09), offset: [0.06, 0.66, -0.17], color: suit },
    { geometry: box(0.05, 0.2, 0.3), offset: [0.24, 0.64, 0], color: dark },
    { geometry: box(0.1, 0.08, 0.14), offset: [-0.2, 0.84, 0], color: skin },
    { geometry: sphere(0.21, 2), offset: [-0.19, 1.0, 0], color: c },
    { geometry: box(0.08, 0.12, 0.28), offset: [-0.01, 1.0, 0], color: dark },
    { geometry: box(0.36, 0.025, 0.07), offset: [-0.2, 1.2, 0], color: white },
  ]);
}

function wheel(): ReturnType<typeof merge> {
  return merge([{ geometry: cylinder(0.2, 0.2, 14), color: rgb('#15171C') }, { geometry: cylinder(0.11, 0.215, 8), color: rgb('#C6CCD6') }, { geometry: box(0.3, 0.205, 0.04), color: rgb('#33383F') }]);
}

export function buildScene(r: Renderer3D, track: Track, seed: string): Scene {
  const n = track.pts.length, hw = track.width / 2, local = mat4();
  const headingAt = (i: number): number => { const p = track.pts[i % n]!, q = track.pts[(i + 1) % n]!; return Math.atan2(q[1] - p[1], q[0] - p[0]); };
  const edge = (i: number, off: number, y: number): Vec3 => {
    const a = track.pts[(i + n - 1) % n]!, p = track.pts[i % n]!, q = track.pts[(i + 1) % n]!, h = Math.atan2(q[1] - a[1], q[0] - a[0]);
    return [p[0] - Math.sin(h) * off, y, p[1] + Math.cos(h) * off];
  };
  const strip = (from: number, to: number, y: number): [Vec3, Vec3, Vec3][] => {
    const out: [Vec3, Vec3, Vec3][] = [];
    for (let i = 0; i < n; i++) { const a = edge(i, from, y), b = edge(i, to, y), c = edge(i + 1, from, y), d = edge(i + 1, to, y); out.push([a, b, d], [a, d, c]); }
    return out;
  };
  const cube = r.createMesh(box(1, 1, 1));
  const red: number[] = [], white: number[] = [], dash: number[] = [];
  for (let i = 0; i < n; i++) {
    const h = headingAt(i);
    for (const side of [-1, 1]) { const e = edge(i, side * (hw + 0.3), 0.05); (i % 2 ? red : white).push(...compose(local, e, [0, -h, 0], [1.56, 0.12, 0.7])); }
    if (i % 5 < 2) dash.push(...compose(local, edge(i, 0, 0.028), [0, -h, 0], [1.2, 0.012, 0.13]));
  }
  // Stromy: jehličnany ze tří pater a listnáče ze shluku koulí.
  const pine: number[] = [], leaf: number[] = [], trunk: number[] = [];
  track.trees.forEach((t, k) => {
    trunk.push(...compose(local, [t.x, t.r * 0.45, t.z], [0, k, 0], [t.r, t.r, t.r]));
    if (k % 3) for (const [y, s] of [[1.15, 1], [1.8, 0.78], [2.4, 0.52]] as const) pine.push(...compose(local, [t.x, y * t.r, t.z], [0, k + y, 0], [t.r * s, t.r, t.r * s]));
    else for (const [dx, y, dz, s] of [[0, 1.7, 0, 1.25], [0.5, 1.35, 0.2, 0.85], [-0.45, 1.4, -0.3, 0.9]] as const) leaf.push(...compose(local, [t.x + dx * t.r, y * t.r, t.z + dz * t.r], [0, k, 0], t.r * s));
  });
  const rng = createRng(`okoli:${seed}`);
  const hills: number[] = [], peaks: number[] = [], snow: number[] = [];
  for (let k = 0; k < 26; k++) {
    const a = (k / 26) * Math.PI * 2 + rng.range(-0.1, 0.1), d = rng.range(185, 215), s = rng.range(26, 46);
    hills.push(...compose(local, [Math.cos(a) * d, -s * 0.35, Math.sin(a) * d], [0, 0, 0], [s * 1.5, s * 0.8, s * 1.5]));
    if (k % 2) { const ph = rng.range(46, 78), px = Math.cos(a) * 245, pz = Math.sin(a) * 245; peaks.push(...compose(local, [px, ph / 2 - 6, pz], [0, k, 0], [ph * 0.8, ph, ph * 0.8])); snow.push(...compose(local, [px, ph * 0.86 - 6, pz], [0, k, 0], [ph * 0.8 * 0.29, ph * 0.29, ph * 0.8 * 0.29])); }
  }
  // Tribuny s diváky a hradba pneumatik u startu.
  const stand: number[] = [], people: number[][] = [[], [], []], roof: number[] = [], tyres: number[] = [];
  for (const [at, side] of [[4, 1], [16, 1], [Math.floor(n * 0.5), -1], [Math.floor(n * 0.75), 1]] as const) {
    const h = headingAt(at), base = edge(at, side * (hw + 7), 0);
    let clear = true; for (let i = 0; i < n; i += 2) if (Math.hypot(track.pts[i]![0] - base[0], track.pts[i]![1] - base[2]) < hw + 5) clear = false;
    if (!clear) continue;
    const put = (along: number, out: number, y: number): Vec3 => [base[0] + Math.cos(h) * along - Math.sin(h) * side * out, y, base[2] + Math.sin(h) * along + Math.cos(h) * side * out];
    for (let row = 0; row < 4; row++) {
      stand.push(...compose(local, put(0, row * 1.1, 0.35 + row * 0.35), [0, -h, 0], [13, 0.7 + row * 0.7, 1.1]));
      for (let k = 0; k < 15; k++) if (rng.chance(0.82)) people[rng.int(0, 3)]!.push(...compose(local, put(-6 + k * 0.86, row * 1.1, 1.05 + row * 0.7), [0, -h, 0], [0.4, 0.7, 0.36]));
    }
    roof.push(...compose(local, put(0, 1.8, 5.1), [side * 0.12 * Math.cos(h), -h, 0], [13.6, 0.16, 5.4]));
    for (const along of [-6.4, 6.4]) stand.push(...compose(local, put(along, 3.8, 2.6), [0, -h, 0], [0.22, 5.2, 0.22]));
    for (let k = 0; k < 14; k++) for (const y of [0.2, 0.55]) tyres.push(...compose(local, put(-6.5 + k, -3.4, y), [0, 0, 0], [1, 1, 1]));
  }
  // Mraky.
  const clouds: number[] = [];
  for (let k = 0; k < 16; k++) { const a = rng.range(0, Math.PI * 2), d = rng.range(90, 190), y = rng.range(48, 72), s = rng.range(7, 13); for (const [dx, dy, q] of [[0, 0, 1], [0.8, -0.12, 0.7], [-0.8, -0.14, 0.66], [0.2, 0.3, 0.6]] as const) clouds.push(...compose(local, [Math.cos(a) * d + dx * s, y + dy * s, Math.sin(a) * d], [0, 0, 0], [s * q * 1.5, s * q * 0.6, s * q])); }
  const ball = r.createMesh(sphere(0.5, 2));
  const F = (a: number[]): Float32Array => new Float32Array(a);
  const p0 = track.pts[0]!, h0 = headingAt(0);
  // Šachovnice a startovní brána.
  const at = (along: number, out: number, y: number): Vec3 => [p0[0] + Math.cos(h0) * along - Math.sin(h0) * out, y, p0[1] + Math.sin(h0) * along + Math.cos(h0) * out];
  const checks: [number[], number[]] = [[], []], pillars: number[] = [], gate: [number[], number[]] = [[], []];
  for (let row = 0; row < 2; row++) for (let k = 0; k < 10; k++) checks[((row + k) % 2) as 0 | 1].push(...compose(local, at(row * 0.7, (k - 4.5) * (track.width / 10), 0.03), [0, -h0, 0], [0.7, 0.012, track.width / 10]));
  for (const side of [-1, 1]) pillars.push(...compose(local, at(0, side * (hw + 1.1), 2.6), [0, -h0, 0], [0.4, 5.2, 0.4]));
  for (let k = 0; k < 12; k++) for (let row = 0; row < 2; row++) gate[((row + k) % 2) as 0 | 1].push(...compose(local, at(0, (k - 5.5) * ((track.width + 2.6) / 12), 4.5 + row * 0.55), [0, -h0, 0], [0.3, 0.55, (track.width + 2.6) / 12]));
  return {
    road: r.createMesh(triangles(strip(-hw, hw, 0.02))), ground: cube, wheel: r.createMesh(wheel()), puff: r.createMesh(sphere(0.5, 1)), flat: r.createMesh(disc(0.5, 12)), flame: r.createMesh(cone(0.14, 0.7, 7)),
    karts: CAR_COLORS.map((c) => r.createMesh(kart(c))),
    
    // Obrubníky se v zatáčce překrývají v jedné rovině, proto bílé hned po červených.
    batches: [
      { mesh: cube, models: F(red), color: '#DC2626', gloss: 0.15 }, { mesh: cube, models: F(white), color: '#F4F4F5', gloss: 0.15, after: true }, { mesh: cube, models: F(dash), color: '#E8E6DC', castShadow: false },
      { mesh: r.createMesh(cylinder(0.2, 0.95, 7, 0.14)), models: F(trunk), color: '#6B4526', pattern: 'drevo' },
      { mesh: r.createMesh(cone(1, 1.35, 9)), models: F(pine), color: '#2C6B3C', pattern: 'sum' }, { mesh: ball, models: F(leaf), color: '#5C9A34', pattern: 'sum' },
      { mesh: ball, models: F(hills), color: '#6FA257', castShadow: false }, { mesh: r.createMesh(cone(0.5, 1, 7)), models: F(peaks), color: '#7E93B5', castShadow: false }, { mesh: r.createMesh(cone(0.52, 1, 7)), models: F(snow), color: '#F1F6FF', castShadow: false },
      { mesh: cube, models: F(stand), color: '#A9AFBA' }, { mesh: cube, models: F(roof), color: '#C93A48', gloss: 0.2 }, { mesh: cube, models: F(people[0]!), color: '#F2B632' }, { mesh: cube, models: F(people[1]!), color: '#3B82F6' }, { mesh: cube, models: F(people[2]!), color: '#F1F5F9' },
      { mesh: r.createMesh(cylinder(0.48, 0.34, 10)), models: F(tyres), color: '#22252C' },
      { mesh: ball, models: F(clouds), color: '#F6FAFD', emissive: true, castShadow: false },
      { mesh: cube, models: F(checks[0]), color: '#15171C', castShadow: false }, { mesh: cube, models: F(checks[1]), color: '#F8FAFC', castShadow: false },
      { mesh: cube, models: F(pillars), color: '#D7DCE5', gloss: 0.4 }, { mesh: cube, models: F(gate[0]), color: '#1B1E26' }, { mesh: cube, models: F(gate[1]), color: '#F8FAFC' },
    ].filter((b) => b.models.length > 0) as Batch[],
  };
}

export interface Pose { x: number; z: number; heading: number; steer: number; roll: number; pitch: number; spin: number; car: Car }
/** Efekty za auty: stopy pneumatik a oblaky prachu. */
export interface Trails { marks: number[]; puffs: { x: number; y: number; z: number; age: number; life: number; dirt: boolean; size: number }[]; poses: Pose[]; before: Pose[] }
export const createTrails = (cars: Car[]): Trails => { const poses = cars.map((car) => ({ x: car.x, z: car.z, heading: car.heading, steer: 0, roll: 0, pitch: 0, spin: 0, car })); return { marks: [], puffs: [], poses, before: poses }; };

/** Volá se po každém kroku logiky. `steer` je natočení kol jednotlivých aut. */
export function stepTrails(t: Trails, steer: readonly number[], tick: number): void {
  const local = mat4();
  t.before = t.poses;
  t.poses = t.before.map((o, i) => {
    const car = o.car, turn = Math.atan2(Math.sin(car.heading - o.heading), Math.cos(car.heading - o.heading)), s = steer[i] ?? 0;
    return { car, x: car.x, z: car.z, heading: o.heading + turn, steer: o.steer + (s - o.steer) * 0.25, roll: o.roll + (Math.max(-0.16, Math.min(0.16, turn * car.speed * 7)) - o.roll) * 0.15, pitch: o.pitch + ((car.boost > 0 ? 0.07 : 0) - o.pitch) * 0.12, spin: o.spin + car.speed / 0.2 };
  });
  for (const p of t.poses) {
    const c = p.car, fx = Math.cos(p.heading), fz = Math.sin(p.heading), slide = Math.abs(c.slip) > 0.055;
    if (!slide && !(c.offroad && c.speed > 0.15)) continue;
    for (const side of [-0.55, 0.55]) {
      const x = p.x - fx * 0.6 - fz * side, z = p.z - fz * 0.6 + fx * side;
      if (tick % 2 === 0) t.marks.push(...compose(local, [x, 0.034, z], [0, -p.heading + Math.atan2(c.slip, Math.max(0.05, c.speed)) * -1, 0], [Math.max(0.5, c.speed * 2.6), 1, 0.24]));
      if (tick % 4 === (side > 0 ? 0 : 2)) t.puffs.push({ x, y: 0.2, z, age: 0, life: 34, dirt: c.offroad, size: 0.28 });
    }
  }
  if (t.marks.length > 16 * 700) t.marks.splice(0, t.marks.length - 16 * 700);
  for (const p of t.puffs) { p.age++; p.y += 0.018; }
  t.puffs = t.puffs.filter((p) => p.age < p.life).slice(-70);
}

/** Seznamy kreslicí smyčky, používají se každý snímek znovu. */
const list = { dirt: new InstanceList(70), smoke: new InstanceList(70), wheels: new InstanceList(32), flames: new InstanceList(16), marks: new InstanceList(700), shadows: new InstanceList(8) };
const bodies: Mat4[] = [], world = mat4(), local = mat4(), part = mat4(), joint = mat4();
const WHEELS = [[0.62, 0.56], [0.62, -0.56], [-0.6, 0.58], [-0.6, -0.58]] as const;
const EXHAUSTS = [-0.18, 0.18], SPARKS = [-0.6, 0.6];
const GROUND = compose(mat4(), [0, -0.5, 0], [0, 0, 0], [700, 1, 700]), ROAD = compose(mat4(), [0, 0, 0]);
const LOOK = {
  ground: { color: '#69A03C', pattern: 'trava', castShadow: false }, road: { color: '#565A66', pattern: 'asfalt', gloss: 0.12, shininess: 18, castShadow: false },
  marks: { color: '#17181C', alpha: 0.32 }, body: { gloss: 0.7, shininess: 60, reflect: 0.12 }, wheel: { gloss: 0.2 }, flame: { color: herniPaleta.oranzova, additive: true, emissive: true },
  smoke: { color: '#F1F1F1', alpha: 0.13, emissive: true }, dirt: { color: '#C4AE82', alpha: 0.14, emissive: true }, shadow: { color: '#000000', alpha: 0.3 },
} satisfies Record<string, DrawOptions>;

export function prepare(r: Renderer3D): void {
  r.setBackground('#BFD9EE'); r.setSky({ zenith: '#3E86CF', horizon: '#CFE4F2', ground: '#7DA25C' }); r.setLight([-0.55, -0.85, -0.4], 0.95); r.setFog(110, 330);
}

export function drawScene(r: Renderer3D, s: Scene, t: Trails, alpha: number, camera: Camera3D, aspect: number, time: number, effects: boolean): void {
  const { dirt, smoke, wheels, flames, marks, shadows } = list, count = t.poses.length, mix = (a: number, b: number): number => a + (b - a) * alpha;
  for (const key in list) list[key as keyof typeof list].clear();
  for (const p of t.puffs) { const k = (p.age + alpha) / p.life; (p.dirt ? dirt : smoke).add(p.x, p.y, p.z, 0, 0, 0, p.size + k * 0.9); }
  for (let k = 0; k < count; k++) {
    const p = t.poses[k]!, o = t.before[k]!, x = between(o.x, p.x, alpha, 4), z = between(o.z, p.z, alpha, 4), heading = mix(o.heading, p.heading), steer = mix(o.steer, p.steer), pitch = mix(o.pitch, p.pitch), spin = mix(o.spin, p.spin);
    place(world, x, 0, z, 0, -heading, 0);
    shadows.add(x + 0.15, 0.036, z + 0.1, 0, -heading, 0, 2.4, 1, 1.5);
    const jolt = p.car.offroad ? Math.sin(time * 40 + k) * 0.03 * Math.min(1, p.car.speed * 3) : 0;
    multiply((bodies[k] ??= mat4()), world, place(local, 0, 0.02 + jolt, 0, mix(o.roll, p.roll), 0, pitch + jolt));
    for (const [wx, wz] of WHEELS) {
      // Kolo: natočení, položení na bok a odvalování.
      multiply(part, world, place(local, wx, 0.2, wz, 0, wx > 0 ? -steer * 0.5 : 0, 0)); multiply(joint, part, place(local, 0, 0, 0, Math.PI / 2, 0, 0)); wheels.addIn(joint, 0, 0, 0, 0, spin, 0);
    }
    if (p.car.boost > 0) for (const side of EXHAUSTS) flames.addIn(world, -1.15, 0.45, side, 0, 0, Math.PI / 2, 0.8 + Math.sin(time * 50 + side) * 0.25);
    else if (p.car.drift >= DRIFT_TICKS) for (const side of SPARKS) flames.addIn(world, -0.8, 0.16, side, 0, 0, Math.PI / 2, 0.45 + Math.sin(time * 60 + side) * 0.15);
  }
  marks.addAll(t.marks);
  const scene = (): void => {
    r.draw(s.ground, GROUND, LOOK.ground);
    r.draw(s.road, ROAD, LOOK.road);
    for (const q of s.batches) r.drawInstanced(q.mesh, q.models, q);
    r.drawInstanced(s.ground, marks, LOOK.marks);
    for (let k = 0; k < count; k++) r.draw(s.karts[k % s.karts.length]!, bodies[k]!, LOOK.body);
    r.drawInstanced(s.wheel, wheels, LOOK.wheel);
    r.drawInstanced(s.flame, flames, LOOK.flame);
    r.drawInstanced(s.puff, smoke, LOOK.smoke);
    r.drawInstanced(s.puff, dirt, LOOK.dirt);
  };
  if (!effects) { r.begin(camera, aspect); r.drawInstanced(s.flat, shadows, LOOK.shadow); scene(); return; }
  const dx = camera.target[0] - camera.eye[0], dz = camera.target[2] - camera.eye[2], l = Math.hypot(dx, dz) || 1;
  r.renderScene(camera, aspect, { shadows: { center: [camera.eye[0] + (dx / l) * 22, 0, camera.eye[2] + (dz / l) * 22], radius: 27, size: 2048 } }, scene);
}
