/** 3D scéna minigolfu: zvlněný trávník, dřevěné mantinely, voda se zrcadlením a zahrada kolem. */

import {
  axisRotation, box, clamp01, compose, cone, cylinder, disc, glowDisc, globe, grain, InstanceList, mat4, merge, place, multiply, rgb, sphere, triangles,
  type Camera3D, type DrawOptions, type Geometry, type Mat4, type Mesh, type Renderer3D, type Vec3,
} from '@vevit-games/engine';
import { BALL_R, BUMPER_R, CUP_DEPTH, find, heightAt, HOLE_R, NODES, slopeAt, type GolfState } from '@vevit-games/rules/minigolf';

export const WATER_Y = -0.17;
const GROUND_Y = -0.42;

export interface Meshes { wall: Mesh; ball: Mesh; pole: Mesh; flag: Mesh; bumper: Mesh; dot: Mesh; arrow: Mesh; glow: Mesh; ring: Mesh; putter: Mesh; ground: Mesh; tree: Mesh; pine: Mesh; bush: Mesh; rock: Mesh; flower: Mesh; bed: Mesh }

/** Tenký prstenec pro kruhy na vodě. */
function ring(): Geometry {
  const tris: [Vec3, Vec3, Vec3][] = [], n = 40;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, p = (q: number, r: number): Vec3 => [Math.cos(q) * r, 0, Math.sin(q) * r];
    tris.push([p(a, 0.88), p(b, 1), p(a, 1)], [p(a, 0.88), p(b, 0.88), p(b, 1)]);
  }
  return triangles(tris, false);
}

export function createMeshes(r: Renderer3D): Meshes {
  const white = rgb('#F7F8FA'), mark = rgb('#E0483E'), leaf = (hex: string, y: number, k: number): { geometry: Geometry; offset: Vec3; color: Vec3 } => ({ geometry: sphere(k, 2), offset: [0, y, 0], color: rgb(hex) });
  return {
    wall: r.createMesh(box(1, 1, 1)),
    // Barevný proužek prozradí, že se kulička opravdu valí.
    ball: r.createMesh(globe(BALL_R, 24, 16, (i, j) => (j === 7 || j === 8 ? mark : (i * 5 + j * 3) % 4 === 0 ? rgb('#DDE2E9') : white))),
    pole: r.createMesh(cylinder(0.022, 1.5, 10)),
    flag: r.createMesh(triangles([[[0, 0.34, 0], [0, 0, 0], [0.2, 0.27, 0.03]], [[0, 0, 0], [0.2, 0.07, 0.03], [0.2, 0.27, 0.03]], [[0.2, 0.27, 0.03], [0.2, 0.07, 0.03], [0.5, 0.17, 0]]])),
    bumper: r.createMesh(merge([
      { geometry: cylinder(BUMPER_R, 0.34, 28), offset: [0, 0.17, 0], color: rgb('#E5383B') },
      { geometry: cylinder(BUMPER_R * 1.02, 0.07, 28), offset: [0, 0.18, 0], color: rgb('#FFFFFF') },
      { geometry: cylinder(BUMPER_R * 0.8, 0.07, 28, BUMPER_R * 0.5), offset: [0, 0.37, 0], color: rgb('#B3202A') },
    ])),
    dot: r.createMesh(sphere(0.05, 1)),
    arrow: r.createMesh(triangles([[[-0.2, 0, 0.1], [0, 0, 0], [0, 0, -0.14]], [[0.2, 0, 0.1], [0, 0, -0.14], [0, 0, 0]]])),
    glow: r.createMesh(glowDisc(0.5, 28)),
    ring: r.createMesh(ring()),
    putter: r.createMesh(merge([
      { geometry: box(0.09, 0.13, 0.36), offset: [0, 0.085, 0], color: rgb('#C8D0DA') },
      { geometry: box(0.03, 0.13, 0.36), offset: [0.045, 0.085, 0], color: rgb('#F4F7FB') },
      { geometry: cylinder(0.018, 1.5, 8), offset: [0, 0.88, -0.1], color: rgb('#8B96A5') },
      { geometry: cylinder(0.034, 0.42, 8), offset: [0, 1.5, -0.1], color: rgb('#1F2937') },
    ])),
    ground: r.createMesh(box(1, 0.1, 1)),
    tree: r.createMesh(merge([{ geometry: cylinder(0.13, 1.3, 9, 0.09), offset: [0, 0.65, 0], color: rgb('#7A5232') }, leaf('#4F9A3E', 1.75, 0.78), { ...leaf('#5FAE48', 2.2, 0.55), offset: [0.22, 2.2, 0.1] }, { ...leaf('#458B38', 1.7, 0.5), offset: [-0.52, 1.6, 0.15] }])),
    pine: r.createMesh(merge([{ geometry: cylinder(0.1, 0.5, 8), offset: [0, 0.25, 0], color: rgb('#6B4528') }, { geometry: cone(0.72, 1.1, 14), offset: [0, 0.95, 0], color: rgb('#2F7146') }, { geometry: cone(0.56, 0.95, 14), offset: [0, 1.5, 0], color: rgb('#37814F') }, { geometry: cone(0.38, 0.8, 14), offset: [0, 2.05, 0], color: rgb('#429258') }])),
    bush: r.createMesh(merge([leaf('#4E9440', 0.2, 0.36), { ...leaf('#5DA64B', 0.18, 0.27), offset: [0.3, 0.16, 0.06] }, { ...leaf('#458639', 0.15, 0.25), offset: [-0.28, 0.14, 0.1] }])),
    rock: r.createMesh(sphere(0.3, 1)),
    flower: r.createMesh(merge([{ geometry: cylinder(0.012, 0.2, 5), offset: [0, 0.1, 0], color: rgb('#4E9440') }, { geometry: sphere(0.055, 1), offset: [0, 0.22, 0] }])),
    bed: r.createMesh(disc(HOLE_R * 0.98, 28)),
  };
}

export function prepare(r: Renderer3D): void {
  r.setBackground('#A8D4EE');
  r.setLight([-0.55, -1, -0.5], 1);
  r.setFog(24, 60);
  r.setSky({ zenith: '#4C9BE0', horizon: '#D6ECF7', ground: '#6D9A58' });
}

/** Povrch jedné jamky: hladké normály, pruhy po sekačce, písek, břehy a vyříznutá díra. */
export interface Course { grass: Mesh; sand: Mesh | null; banks: Mesh; water: Mesh | null; walls: Float32Array; stones: Float32Array; caps: Float32Array; hole: { x: number; z: number }; slopes: { x: number; z: number; yaw: number; phase: number; rx: number; rz: number }[]; bumpers: [number, number][]; key: string }

export function createCourse(r: Renderer3D, state: GolfState): Course {
  const { rows, field } = state, hole = find(rows, 'O');
  const y = (x: number, z: number): number => heightAt(field, x, z);
  const mesh = { p: [] as number[], n: [] as number[], c: [] as number[] }, sand = { p: [] as number[], n: [] as number[], c: [] as number[] };
  const put = (into: typeof mesh, a: Vec3, b: Vec3, c: Vec3, color: Vec3): void => {
    for (const v of [a, b, c]) {
      const [sx, sz] = slopeAt(field, v[0], v[2]), l = Math.hypot(sx, 1, sz);
      into.p.push(...v); into.n.push(-sx / l, 1 / l, -sz / l); into.c.push(...color);
    }
  };
  const banks: [Vec3, Vec3, Vec3][] = [], pool: [Vec3, Vec3, Vec3][] = [];
  const walls: number[] = [], stones: number[] = [], caps: number[] = [], m = mat4();
  const relief = field.height.some((v) => v > 0);
  const slopes: Course['slopes'] = [], bumpers: Course['bumpers'] = [];
  const at = (x: number, z: number): string => rows[z]?.[x] ?? ' ';
  const turf = (ch: string): boolean => !'#=~ '.includes(ch);
  rows.forEach((row, z) => [...row].forEach((ch, x) => {
    if (ch === ' ') return;
    if (ch === '#' || ch === '=') {
      const top = y(x + 0.5, z + 0.5) + (ch === '#' ? 0.3 : 0.38);
      (ch === '#' ? walls : stones).push(...compose(m, [x + 0.5, (top + GROUND_Y) / 2, z + 0.5], [0, 0, 0], [1, top - GROUND_Y, 1]));
      if (ch === '#') caps.push(...compose(m, [x + 0.5, top + 0.02, z + 0.5], [0, 0, 0], [1.001, 0.05, 1.001]));
      return;
    }
    if (ch === '~') {
      pool.push([[x, WATER_Y, z], [x, WATER_Y, z + 1], [x + 1, WATER_Y, z + 1]], [[x, WATER_Y, z], [x + 1, WATER_Y, z + 1], [x + 1, WATER_Y, z]]);
      return;
    }
    if (ch === 'b') bumpers.push([x + 0.5, z + 0.5]);
    if ('<>^v'.includes(ch)) { const [sx, sz] = slopeAt(field, x + 0.5, z + 0.5); slopes.push({ x: x + 0.5, z: z + 0.5, yaw: { '>': -Math.PI / 2, '<': Math.PI / 2, '^': 0, v: Math.PI }[ch as '<']!, phase: ch === '>' ? -x : ch === '<' ? x : ch === 'v' ? -z : z, rx: Math.atan(sz), rz: -Math.atan(sx) }); }
    const into = ch === ':' ? sand : mesh;
    // Pruhy po sekačce jdou šikmo přes celou jamku, vrcholky kopců jsou světlejší.
    const tint = (px: number, pz: number): Vec3 => {
      if (ch === ':') return rgb('#EBCF8D');
      const stripe = Math.floor((x + z) / 1) % 2 ? rgb('#5CBF57') : rgb('#4DAF4C'), k = 0.72 + Math.min(0.6, y(px, pz) * 1.15) + (relief ? 0 : 0.2);
      return [stripe[0] * k, stripe[1] * k, stripe[2] * k];
    };
    if (ch === 'O') {
      // Jamka: věnec od kruhu ke krajům pole a stěna kalíšku.
      const n = 32, P = (a: number, k: number): Vec3 => { const px = hole.x + Math.cos(a) * k, pz = hole.z + Math.sin(a) * k; return [px, y(px, pz), pz]; };
      const edge = (a: number): Vec3 => P(a, 0.5 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)))), color = tint(hole.x, hole.z);
      for (let i = 0; i < n; i++) {
        // Posun o půl dílku, aby rohy pole padly přesně na vrchol.
        const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2, ia = P(a, HOLE_R), ib = P(b, HOLE_R);
        put(mesh, ia, edge(b), edge(a), color); put(mesh, ia, ib, edge(b), color);
      }
    } else {
      for (let j = 0; j < NODES; j++) for (let i = 0; i < NODES; i++) {
        const x0 = x + i / NODES, x1 = x + (i + 1) / NODES, z0 = z + j / NODES, z1 = z + (j + 1) / NODES;
        const a: Vec3 = [x0, y(x0, z0), z0], b: Vec3 = [x0, y(x0, z1), z1], c: Vec3 = [x1, y(x1, z1), z1], d: Vec3 = [x1, y(x1, z0), z0], color = tint((x0 + x1) / 2, (z0 + z1) / 2);
        put(into, a, b, c, color); put(into, a, c, d, color);
      }
    }
    // Hliněné břehy k vodě.
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      if (turf(at(x + dx, z + dz)) || at(x + dx, z + dz) !== '~') continue;
      const ax = x + 0.5 + dx * 0.5 - dz * 0.5, az = z + 0.5 + dz * 0.5 - dx * 0.5, bx = x + 0.5 + dx * 0.5 + dz * 0.5, bz = z + 0.5 + dz * 0.5 + dx * 0.5;
      const p: Vec3 = [ax, y(ax, az), az], q: Vec3 = [bx, y(bx, bz), bz], pl: Vec3 = [ax + dx * 0.05, WATER_Y - 0.2, az + dz * 0.05], ql: Vec3 = [bx + dx * 0.05, WATER_Y - 0.2, bz + dz * 0.05];
      banks.push([p, pl, ql], [p, ql, q]);
    }
  }));
  const geo = (g: typeof mesh): Geometry => ({ positions: new Float32Array(g.p), normals: new Float32Array(g.n), colors: new Float32Array(g.c) });
  // Stěna kalíšku je vidět zevnitř.
  const cup: [Vec3, Vec3, Vec3][] = [], hy = y(hole.x, hole.z);
  for (let i = 0; i < 32; i++) {
    const p = (k: number, h: number): Vec3 => [hole.x + Math.cos((k / 32) * Math.PI * 2) * HOLE_R, h, hole.z + Math.sin((k / 32) * Math.PI * 2) * HOLE_R], low = hy - CUP_DEPTH - BALL_R * 0.4;
    cup.push([p(i, hy + 0.012), p(i, low), p(i + 1, low)], [p(i, hy + 0.012), p(i + 1, low), p(i + 1, hy + 0.012)]);
  }
  return {
    grass: r.createMesh(geo(mesh)), sand: sand.p.length ? r.createMesh(geo(sand)) : null,
    banks: r.createMesh(merge([{ geometry: triangles(cup), color: rgb('#E9EDF2') }, ...(banks.length ? [{ geometry: triangles(banks), color: rgb('#7A5534') }] : [])])),
    water: pool.length ? r.createMesh(triangles(pool, false)) : null,
    walls: new Float32Array(walls), stones: new Float32Array(stones), caps: new Float32Array(caps), hole, slopes, bumpers, key: rows.join(),
  };
}

export function deleteCourse(r: Renderer3D, course: Course): void {
  for (const k of [course.grass, course.sand, course.banks, course.water]) if (k) r.deleteMesh(k);
}

/** Natočení kuličky se skládá ze skutečně ujetých kousků. */
export function rollBall(turn: Mat4, dx: number, dz: number): void {
  const d = Math.hypot(dx, dz);
  if (d > 1e-5) multiply(turn, axisRotation(mat4(), [dz / d, 0, -dx / d], d / BALL_R), turn);
}

export interface Frame {
  ball: { x: number; y: number; z: number };
  showBall: boolean;
  turn: Mat4;
  time: number;
  camera: Camera3D;
  aspect: number;
  lowQuality: boolean;
  /** Vysunutí vlajky z jamky, 0..1. */
  lift: number;
  /** Zbývající stlačení gumových sloupků po nárazu. */
  kick: (index: number) => number;
  aim: { path: { x: number; z: number }[]; power: number; angle: number; putter: number } | null;
  ripples: readonly { x: number; z: number; age: number }[];
}

export function cameraFor(state: GolfState, focus: { x: number; z: number }, zoom: number): Camera3D {
  const w = state.rows[0]!.length, h = state.rows.length, size = Math.max(w * 0.82, h) * (1 - zoom * 0.1);
  const tx = w / 2 + (focus.x - w / 2) * (0.14 + zoom * 0.2), tz = h / 2 + 0.2 + (focus.z - h / 2) * (0.14 + zoom * 0.2);
  return { eye: [tx, size * 0.98 + 0.4, tz + size * 0.8], target: [tx, 0, tz + 0.2], fov: 47 };
}

const FLOWERS = ['#FFD84D', '#FFFFFF', '#F58CB4'];
/** Seznamy a matice kreslicí smyčky, používají se každý snímek znovu. */
const trees = new InstanceList(48), pines = new InstanceList(48), bushes = new InstanceList(48), rocks = new InstanceList(48), flowers = FLOWERS.map(() => new InstanceList(32)), dots = new InstanceList(32);
const HERE = mat4(), l = mat4(), ballModel = mat4(), HALVES = [0, 0.5], QUARTERS = [0, 0.25];
const LOOK = {
  ground: { color: '#6FA858', pattern: 'trava' }, garden: {}, rock: { color: '#9AA3AD', pattern: 'sum' }, grass: { pattern: 'trava', gloss: 0.06 }, sand: { pattern: 'sum' },
  wall: { color: '#8C5930', pattern: 'drevo', gloss: 0.2, shininess: 20 }, cap: { color: '#C98B4E', pattern: 'drevo', gloss: 0.35, shininess: 26, after: true }, stone: { color: '#A7ABB3', pattern: 'cihly' },
  bumper: { gloss: 0.8, shininess: 50, reflect: 0.12 }, bed: { color: '#20262E' }, pole: { color: '#F3F5F8', gloss: 0.5 }, flag: { color: '#E5383B' }, ball: { gloss: 0.9, shininess: 70, reflect: 0.12 }, putter: { gloss: 0.9, shininess: 60, reflect: 0.25 },
  water: { color: '#2C8FC4', alpha: 0.86, gloss: 1, shininess: 90, reflect: 0.32, mirror: 0.28, castShadow: false }, glow: { color: '#5C6B2A', additive: true, emissive: true },
} satisfies Record<string, DrawOptions>;
const FLOWER_LOOK = FLOWERS.map((color) => ({ color, castShadow: false }));
const wave = { color: '#E8F8FF', emissive: true, alpha: 1, castShadow: false }, ripple = { color: '#FFFFFF', emissive: true, alpha: 1, castShadow: false }, arrow = { color: '#EFFFE0', emissive: true, alpha: 1, castShadow: false }, dot = { color: '#FFFFFF', emissive: true, castShadow: false };

export function drawScene(r: Renderer3D, m: Meshes, course: Course, state: GolfState, f: Frame): void {
  const { rows, field } = state, t = f.time, hole = course.hole, w = rows[0]!.length, h = rows.length;
  const hy = heightAt(field, hole.x, hole.z), seed = state.hole * 17;

  // Zahrada kolem: stromy jen vzadu a po stranách, aby nestínily výhled.
  trees.clear(); pines.clear(); bushes.clear(); rocks.clear(); dots.clear();
  for (const q of flowers) q.clear();
  for (let k = 0; k < 46; k++) {
    const a = grain(k, seed) * Math.PI * 2, d = 1.6 + grain(k, seed + 1) * 7, x = w / 2 + Math.cos(a) * (w / 2 + d), z = h / 2 + Math.sin(a) * (h / 2 + d);
    const inside = x > -0.9 && x < w + 0.9 && z > -0.9 && z < h + 0.9;
    if (inside) continue;
    const k2 = 0.75 + grain(k, seed + 2) * 0.6, y = GROUND_Y + 0.05, sway = Math.sin(t * 0.9 + k) * 0.015, tall = z < h * 0.45 && (z < -1.2 || x < -1.4 || x > w + 1.4);
    if (tall && k % 3 !== 0) (k % 2 ? trees : pines).add(x, y, z, sway, k, sway, k2 * 1.15);
    else if (k % 4 === 1) rocks.add(x, y, z, k, k * 2, 0, k2, k2 * 0.6, k2 * 0.8);
    else bushes.add(x, y, z, 0, k, 0, k2);
  }
  for (let k = 0; k < 90; k++) {
    const x = -4 + grain(k, seed + 7) * (w + 8), z = -4 + grain(k, seed + 8) * (h + 8);
    if (x > -0.3 && x < w + 0.3 && z > -0.3 && z < h + 0.3 && rows[Math.floor(z)]?.[Math.floor(x)] !== ' ') continue;
    flowers[k % 3]!.add(x, GROUND_Y + 0.05, z, Math.sin(t * 1.6 + k) * 0.08, k, 0, 0.9 + grain(k, 3) * 0.7);
  }
  if (f.aim) {
    // Tečky po stejných kusech dráhy, ke konci menší.
    let run = 0, next = 0.24;
    const reach = 1.1 + f.aim.power * 5.2, path = f.aim.path;
    for (let i = 1; i < path.length && next < reach; i++) {
      run += Math.hypot(path[i]!.x - path[i - 1]!.x, path[i]!.z - path[i - 1]!.z);
      while (run >= next && next < reach) { const p = path[i]!; dots.add(p.x, heightAt(field, p.x, p.z) + 0.07, p.z, 0, 0, 0, 1.05 - 0.75 * (next / reach) + 0.12 * Math.sin(t * 7 - next * 5)); next += 0.24; }
    }
    dot.color = f.aim.power > 0.75 ? '#FF6B5E' : f.aim.power > 0.45 ? '#FFC43D' : '#FFFFFF';
  }

  r.renderScene(f.camera, f.aspect, f.lowQuality ? {} : { shadows: { center: [w / 2, 0, h / 2], radius: Math.hypot(w, h) * 0.56 + 0.6, size: 2048 }, ...(course.water ? { mirrorY: WATER_Y } : {}) }, () => {
    r.draw(m.ground, place(l, w / 2, GROUND_Y, h / 2, 0, 0, 0, 80, 1, 80), LOOK.ground);
    r.drawInstanced(m.tree, trees, LOOK.garden); r.drawInstanced(m.pine, pines, LOOK.garden); r.drawInstanced(m.bush, bushes, LOOK.garden);
    r.drawInstanced(m.rock, rocks, LOOK.rock);
    for (let k = 0; k < flowers.length; k++) r.drawInstanced(m.flower, flowers[k]!, FLOWER_LOOK[k]!);

    r.draw(course.grass, HERE, LOOK.grass);
    if (course.sand) r.draw(course.sand, HERE, LOOK.sand);
    r.draw(course.banks, HERE, LOOK.sand);
    r.drawInstanced(m.wall, course.walls, LOOK.wall); r.drawInstanced(m.wall, course.caps, LOOK.cap);
    r.drawInstanced(m.wall, course.stones, LOOK.stone);
    for (let i = 0; i < course.bumpers.length; i++) { const k = f.kick(i), [x, z] = course.bumpers[i]!; r.draw(m.bumper, place(l, x, heightAt(field, x, z), z, 0, 0, 0, 1 + k * 0.22, 1 - k * 0.25, 1 + k * 0.22), LOOK.bumper); }

    r.draw(m.bed, place(l, hole.x, hy - CUP_DEPTH - BALL_R * 0.3, hole.z), LOOK.bed);
    const up = hy + 0.75 - CUP_DEPTH + f.lift * 0.9;
    r.draw(m.pole, place(l, hole.x, up, hole.z), LOOK.pole);
    r.draw(m.flag, place(l, hole.x + 0.02, up + 0.38, hole.z, Math.sin(t * 3.4) * 0.12, Math.sin(t * 1.9) * 0.35 - 0.2, 0, 1 + Math.sin(t * 5) * 0.05, 1, 1), LOOK.flag);

    if (f.showBall) r.draw(m.ball, multiply(ballModel, place(l, f.ball.x, f.ball.y, f.ball.z), f.turn), LOOK.ball);
    if (f.aim) {
      const a = f.aim, back = 0.25 + a.putter, bx = f.ball.x - Math.cos(a.angle) * back, bz = f.ball.z - Math.sin(a.angle) * back;
      r.draw(m.putter, place(l, bx, heightAt(field, bx, bz) + a.putter * 0.18, bz, 0, -a.angle, -a.putter * 0.5), LOOK.putter);
    }
    if (course.water) r.draw(course.water, HERE, LOOK.water);
    for (let k = 0; course.water && k < w * h; k++) {
      // Drobné odlesky vln.
      const x = grain(k, 41) * w, z = grain(k, 42) * h, a = Math.max(0, Math.sin(t * 1.4 + k * 2.3));
      if (rows[Math.floor(z)]?.[Math.floor(x)] === '~' && a > 0.2) { wave.alpha = a * 0.35; r.draw(m.ring, place(l, x, WATER_Y + 0.006, z, 0, 0, 0, 0.08 + (1 - a) * 0.3), wave); }
    }
    for (const q of f.ripples) for (const d of QUARTERS) { const k = clamp01(q.age - d); if (k > 0 && k < 1) { ripple.alpha = (1 - k) * 0.85; r.draw(m.ring, place(l, q.x, WATER_Y + 0.012, q.z, 0, 0, 0, 0.12 + k * 0.75), ripple); } }
    for (const s of course.slopes) for (const o of HALVES) {
      const k = (((t * 0.7 + o + s.phase * 0.5) % 1) + 1) % 1, dx = -Math.sin(s.yaw) * (k - 0.5), dz = -Math.cos(s.yaw) * (k - 0.5);
      arrow.alpha = Math.sin(k * Math.PI) * 0.6;
      r.draw(m.arrow, place(l, s.x + dx, heightAt(field, s.x + dx, s.z + dz) + 0.025, s.z + dz, s.rx, s.yaw, s.rz), arrow);
    }
    r.drawInstanced(m.dot, dots, dot);
    if (f.aim) r.draw(m.glow, place(l, f.ball.x, f.ball.y - BALL_R + 0.02, f.ball.z, 0, 0, 0, 0.7 + 0.08 * Math.sin(t * 4)), LOOK.glow);
  });
}
