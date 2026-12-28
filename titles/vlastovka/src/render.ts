/** 3D scéna Vlaštovky: papírové letadlo s ohyby, vesnice, pole, mraky a stopy z konců křídel. */

import {
  box, cylinder, cone, sphere, glowDisc, triangles, merge, compose, multiply, mat4, rgb, between, herniPaleta,
  type Mat4, type Mesh, type Renderer3D, type Vec3,
} from '@vevit-games/engine';
import { XMAX, YMAX, type Plane, type World } from '@vevit-games/rules/vlastovka';

export const BALLOON_COLORS = [herniPaleta.cervena, herniPaleta.zluta, herniPaleta.fialova, herniPaleta.oranzova];
export interface Meshes { [name: string]: Mesh }

/** Pevná „náhodná“ hodnota 0..1 z čísla, aby domy a pole držely vzhled. */
const noise = (a: number, b = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

export function createMeshes(r: Renderer3D): Meshes {
  const nose: Vec3 = [0, 0.02, -0.72], white = rgb('#FFFFFF'), fold = rgb('#DCE6F2'), dark = rgb('#B9C8DC'), red = rgb('#EF4444');
  const paper = (tris: [Vec3, Vec3, Vec3][], color: Vec3) => ({ geometry: triangles(tris), color });
  const plane = merge([
    // Horní plochy křídel, přeložené vnitřní díly, kýl a barevné špičky.
    paper([[nose, [-0.56, 0.1, 0.36], [-0.09, 0.03, 0.42]], [nose, [0.09, 0.03, 0.42], [0.56, 0.1, 0.36]]], white),
    paper([[nose, [-0.24, 0.075, 0.26], [-0.05, 0.05, 0.4]], [nose, [0.05, 0.05, 0.4], [0.24, 0.075, 0.26]]], fold),
    paper([[nose, [-0.09, 0.03, 0.42], [0, -0.17, 0.34]], [nose, [0, -0.17, 0.34], [0.09, 0.03, 0.42]]], dark),
    paper([[[-0.56, 0.104, 0.36], [-0.4, 0.075, 0.14], [-0.41, 0.08, 0.38]], [[0.56, 0.104, 0.36], [0.41, 0.08, 0.38], [0.4, 0.075, 0.14]]], red),
  ]);
  return {
    plane: r.createMesh(plane), cube: r.createMesh(box(1, 1, 1)), ball: r.createMesh(sphere(0.5, 2)), low: r.createMesh(sphere(0.5, 1)),
    roof: r.createMesh(cone(0.71, 1, 4)), pine: r.createMesh(cone(0.62, 1, 8)), trunk: r.createMesh(cylinder(0.12, 0.6, 6)), column: r.createMesh(cylinder(1.1, 1, 20)),
    rod: r.createMesh(cylinder(0.5, 1, 8)), glow: r.createMesh(glowDisc(0.5, 20)), hill: r.createMesh(sphere(0.5, 2)),
  };
}

export function prepare(r: Renderer3D): void {
  r.setBackground('#CFE6F2'); r.setSky({ zenith: '#3F8FD8', horizon: '#D9ECF3', ground: '#86B257' }); r.setLight([-0.5, -0.95, -0.42], 0.92); r.setFog(48, 105);
}

/** Body za konci křídel, nejnovější poslední. */
export interface Trail { x: number; y: number; z: number; roll: number }
export interface View { plane: Plane; trail: Trail[]; time: number; gust: number; spin: number; effects: boolean; rings: { x: number; y: number; z: number; age: number }[] }

export const cameraFor = (p: Plane, shift = 0): { eye: Vec3; target: Vec3; up: Vec3; fov: number; far: number } => ({ eye: [p.x * 0.72, p.y * 0.86 + 1.45, p.z + 4.2], target: [p.x * 0.86, p.y * 0.92 + 0.15, p.z - 5], up: [p.roll * 0.12, 1, 0], fov: 58 + shift, far: 140 });

export function mixPlane(a: Plane, b: Plane, t: number): Plane {
  const m = (u: number, v: number): number => between(u, v, t, 3);
  return { x: m(a.x, b.x), y: m(a.y, b.y), z: m(a.z, b.z), speed: b.speed, pitch: m(a.pitch, b.pitch), vx: b.vx, roll: m(a.roll, b.roll) };
}

export function drawWorld(r: Renderer3D, m: Meshes, world: World, v: View, aspect: number, shift = 0): void {
  const { plane: p, time: t } = v, local = mat4(), F = (a: number[]): Float32Array => new Float32Array(a);
  const list: Record<string, number[]> = {}, add = (key: string, pos: Vec3, rot: Vec3 = [0, 0, 0], scale: number | Vec3 = 1): void => { (list[key] ??= []).push(...compose(local, pos, rot, scale)); };
  // Pole v pruzích různé barvy a mezi, daleko kopce.
  const g0 = Math.floor(p.z / 9);
  for (let k = -2; k < 13; k++) { const i = g0 - k, z = i * 9 + 4.5; for (const s of [-1, 1]) for (let q = 0; q < 3; q++) add(`pole${Math.floor(noise(i, q * s + 5) * 4)}`, [s * (12 + q * 11), -0.5, z], [0, 0, 0], [10.8, 1, 8.8]); add('trava', [0, -0.5, z], [0, 0, 0], [XMAX * 2 + 1.4, 1, 9.01]); }
  add('podklad', [0, -0.53, p.z - 50], [0, 0, 0], [160, 1, 170]); add('cesta', [XMAX + 0.95, -0.485, p.z - 50], [0, 0, 0], [0.7, 1, 170]);
  for (let k = 0; k < 12; k++) { const i = Math.floor(p.z / 16) - k + 1; for (const s of [-1, 1]) add('kopec', [s * (52 + noise(i, s) * 14), -1.5, i * 16], [0, 0, 0], [26 + noise(i, 3) * 12, 9 + noise(i, s + 7) * 11, 24]); }
  for (let k = 0; k < 9; k++) { const i = Math.floor(p.z / 15) - k; const s = 2.4 + noise(i, 4) * 2.4, x = (noise(i, 1) - 0.5) * 60, y = 13 + noise(i, 2) * 6; for (const [dx, dy, q] of [[0, 0, 1], [0.7, -0.1, 0.7], [-0.7, -0.12, 0.68], [0.15, 0.3, 0.62]] as const) add('mrak', [x + dx * s, y + dy * s, i * 15], [0, 0, 0], [s * q * 1.5, s * q * 0.6, s * q]); }
  for (let i = 0; i < world.trees.length; i += 3) {
    const x = world.trees[i]!, z = world.trees[i + 1]!, s = world.trees[i + 2]!; add('kmen', [x, 0.3 * s, z], [0, 0, 0], s);
    if (noise(x, z) > 0.45) for (const [y, q] of [[0.95, 1], [1.45, 0.76], [1.9, 0.5]] as const) add('jehlici', [x, y * s, z], [0, x, 0], [s * q, s * 0.95, s * q]);
    else for (const [dx, y, dz, q] of [[0, 1.2, 0, 1.35], [0.4, 0.95, 0.2, 0.9], [-0.36, 1, -0.2, 0.95]] as const) add('listi', [x + dx * s, y * s, z + dz * s], [0, 0, 0], s * q);
  }
  // Domky podél cesty.
  for (let k = 0; k < 8; k++) { const i = Math.floor(p.z / 13) - k; if (noise(i, 8) < 0.45) continue; const x = XMAX + 3.4 + noise(i, 9) * 2.5, z = i * 13, c = Math.floor(noise(i, 10) * 2); add(`dum${c}`, [x, 0.65, z], [0, 0, 0], [1.7, 1.3, 1.9]); add('strecha', [x, 1.75, z], [0, Math.PI / 4, 0], [1.75, 0.95, 1.95]); add('komin', [x + 0.4, 1.9, z + 0.3], [0, 0, 0], [0.22, 0.7, 0.22]); for (const dz of [-0.45, 0.45]) add('okno', [x - 0.86, 0.75, z + dz], [0, 0, 0], [0.03, 0.42, 0.36]); add('dvere', [x - 0.2, 0.36, z + 0.96], [0, 0, 0], [0.42, 0.72, 0.03]); }

  const beads: number[] = [], next: number[] = [];
  let nearest = -Infinity; for (const o of world.obstacles) if (o.kind === 'kruh' && !o.done && o.z < p.z && o.z > nearest) nearest = o.z;
  for (const o of world.obstacles) {
    if (o.kind === 'vez') {
      add('zed', [o.x, o.h / 2, o.z], [0, 0, 0], [1.2, o.h, 1.2]); add('rimsa', [o.x, o.h - 0.06, o.z], [0, 0, 0], [1.42, 0.16, 1.42]); add('strechaVeze', [o.x, o.h + 0.55, o.z], [0, Math.PI / 4, 0], [1.3, 1.1, 1.3]);
      for (let y = 0.9; y < o.h - 0.4; y += 0.95) for (const dx of [-0.28, 0.28]) add(noise(o.x + y, dx) > 0.6 ? 'svetlo' : 'okno', [o.x + dx, y, o.z + 0.61], [0, 0, 0], [0.26, 0.46, 0.04]);
      add('dvere', [o.x, 0.32, o.z + 0.61], [0, 0, 0], [0.34, 0.64, 0.05]);
    } else if (o.kind === 'brana') {
      for (const s of [-1, 1]) { add('sloup', [s * (XMAX + 0.4), YMAX / 2, o.z], [0, 0, 0], [0.62, YMAX, 0.62]); add('rimsa', [s * (XMAX + 0.4), 0.15, o.z], [0, 0, 0], [1, 0.3, 1]); add('strechaVeze', [s * (XMAX + 0.4), YMAX + 0.3, o.z], [0, Math.PI / 4, 0], [0.7, 0.6, 0.7]); }
      for (const y of [o.h, o.h + 1.7]) for (let k = 0; k < 16; k++) add(k % 2 ? 'bila' : 'cervena', [(k - 7.5) * 0.8, y, o.z], [0, 0, Math.PI / 2], [0.3, 0.8, 0.3]);
      for (let k = 0; k < 9; k++) add('praporek', [(k - 4) * 1.4, o.h + 1.4, o.z], [0, 0, Math.sin(t * 5 + k) * 0.16], [0.36, 0.34, 0.02]);
    } else if (o.kind === 'balon' && !o.done) {
      const y = o.y + Math.sin(t * 1.5 + o.z) * 0.15, x = o.x + Math.sin(t * 0.9 + o.x) * 0.06; add(`balon${o.color}`, [x, y, o.z], [0, 0, 0], [0.95, 1.12, 0.95]); add('provaz', [x, y - 0.95, o.z], [0, 0, Math.sin(t * 2 + o.x) * 0.08], [0.02, 0.8, 0.02]); add('zavazi', [x, y - 0.6, o.z], [0, 0, 0], 0.12);
    } else if (o.kind === 'kruh' && !o.done) {
      const near = o.z === nearest, s = near ? 1 + Math.sin(t * 6) * 0.05 : 1;
      for (let k = 0; k < 30; k++) { const a = (k / 30) * Math.PI * 2 + t * 0.7; (near ? next : beads).push(...compose(local, [o.x + Math.cos(a) * 0.92 * s, o.y + Math.sin(a) * 0.92 * s, o.z], [0, 0, a], [0.13, 0.22, 0.13])); }
      add('zar', [o.x, o.y, o.z], [Math.PI / 2, 0, 0], near ? 3.4 : 2.6);
    } else if (o.kind === 'termika') {
      add('sloupec', [o.x, YMAX / 2, o.z], [0, 0, 0], [1, YMAX, 1]);
      for (let k = 0; k < 22; k++) { const h = (k / 22 + t * 0.22) % 1, a = k * 2.4 + t * 2.6; add('listek', [o.x + Math.cos(a) * (0.5 + h * 0.5), h * YMAX, o.z + Math.sin(a) * (0.5 + h * 0.5)], [a, a, 0], [0.13, 0.02, 0.09]); }
    }
  }
  for (const q of v.rings) { const k = q.age / 24; for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; add('jiskra', [q.x + Math.cos(a) * (0.9 + k * 1.6), q.y + Math.sin(a) * (0.9 + k * 1.6), q.z], [0, 0, a], 0.16 * (1 - k)); } }
  // Vítr je vidět na proužcích ve vzduchu.
  if (Math.abs(v.gust) > 0.004) for (let k = 0; k < 14; k++) { const s = Math.sign(v.gust), x = ((noise(k, 2) * 14 + t * 9) % 14) - 7; add('vitr', [x * s, 1 + noise(k, 3) * 7, p.z - 2 - noise(k, 4) * 14], [0, 0, 0], [0.9, 0.015, 0.015]); }

  const model: Mat4 = mat4(), tilt = mat4();
  // `spin` přetočí letadlo po nárazu.
  multiply(model, compose(mat4(), [p.x, p.y, p.z], [0, -p.vx * 2.2, 0]), compose(tilt, [0, 0, 0], [p.pitch + v.spin, 0, -p.roll]));
  const ribbon: number[] = [];
  for (const side of [-0.52, 0.52]) for (let i = 1; i < v.trail.length; i++) {
    const a = v.trail[i - 1]!, b = v.trail[i]!, ax = a.x + Math.cos(a.roll) * side, ay = a.y + 0.1 - Math.sin(a.roll) * side, bx = b.x + Math.cos(b.roll) * side, by = b.y + 0.1 - Math.sin(b.roll) * side, len = Math.hypot(bx - ax, by - ay, b.z - a.z), w = 0.045 * (i / v.trail.length);
    ribbon.push(...compose(local, [(ax + bx) / 2, (ay + by) / 2, (a.z + b.z) / 2], [Math.atan2(by - ay, -(b.z - a.z)), -Math.atan2(bx - ax, -(b.z - a.z)), 0], [w, w * 0.4, len]));
  }

  const batch = (key: string, mesh: Mesh, o: Parameters<Renderer3D['drawInstanced']>[2]): void => { const q = list[key]; if (q) r.drawInstanced(mesh, cachedModels[key] ??= F(q), o); };
  const cachedModels: Record<string, Float32Array> = {};
  const beadModels = F(beads), nextModels = F(next), ribbonModels = F(ribbon), cube = m.cube!, ball = m.ball!, low = m.low!;
  const scene = (): void => {
    const flat = { pattern: 'trava' as const, castShadow: false };
    batch('podklad', cube, { color: '#78A648', ...flat }); batch('trava', cube, { color: '#7DB648', ...flat }); batch('cesta', cube, { color: '#CDB383', pattern: 'sum', castShadow: false });
    ['#8DBB4C', '#D9BE5B', '#6FA63F', '#B98F52'].forEach((color, i) => batch(`pole${i}`, cube, { color, ...flat }));
    batch('kopec', m.hill!, { color: '#6E9F52', castShadow: false }); batch('mrak', low, { color: '#F6FAFD', emissive: true, castShadow: false });
    batch('kmen', m.trunk!, { color: '#6B4526' }); batch('jehlici', m.pine!, { color: '#2F7343', pattern: 'sum' }); batch('listi', low, { color: '#63A238', pattern: 'sum' });
    batch('dum0', cube, { color: '#F2E6CF' }); batch('dum1', cube, { color: '#D9C4B0' }); batch('strecha', m.roof!, { color: '#B7472F' }); batch('komin', cube, { color: '#8C4A38' });
    batch('zed', cube, { color: '#C9BBA6', pattern: 'cihly' }); batch('rimsa', cube, { color: '#EFE7DA' }); batch('strechaVeze', m.roof!, { color: '#3F6FA8', gloss: 0.3 }); batch('okno', cube, { color: '#36506E', gloss: 0.8, reflect: 0.35 }); batch('svetlo', cube, { color: '#FFDB8A', emissive: true }); batch('dvere', cube, { color: '#6B4226' });
    batch('sloup', cube, { color: '#B07A48', pattern: 'drevo' }); batch('cervena', m.rod!, { color: '#E23B3B', gloss: 0.4 }); batch('bila', m.rod!, { color: '#F8FAFC', gloss: 0.4 }); batch('praporek', cube, { color: herniPaleta.zluta });
    BALLOON_COLORS.forEach((color, i) => batch(`balon${i}`, ball, { color, gloss: 0.9, shininess: 50, reflect: 0.12 })); batch('provaz', cube, { color: '#E2E8F0' }); batch('zavazi', ball, { color: '#94A3B8' });
    r.drawInstanced(low, beadModels, { color: '#F2B632', gloss: 0.8, reflect: 0.2 }); r.drawInstanced(low, nextModels, { color: '#FFE372', emissive: true });
    r.draw(m.plane!, model, { gloss: 0.25, shininess: 30 });
    batch('zar', m.glow!, { color: '#8A6A1C', additive: true, emissive: true }); batch('jiskra', low, { color: '#FFE372', additive: true, emissive: true }); batch('sloupec', m.column!, { color: '#FFF2B8', alpha: 0.13, emissive: true }); batch('listek', cube, { color: '#F59E0B', castShadow: false });
    r.drawInstanced(cube, ribbonModels, { color: '#FFFFFF', alpha: 0.5, emissive: true }); batch('vitr', cube, { color: '#FFFFFF', alpha: 0.4, emissive: true });
  };
  const camera = cameraFor(p, shift);
  if (!v.effects) { r.begin(camera, aspect); scene(); r.draw(cube, compose(local, [p.x, 0.012, p.z], [0, 0, 0], [0.9, 0.01, 0.9]), { color: '#000000', alpha: 0.28 }); return; }
  r.renderScene(camera, aspect, { shadows: { center: [0, 0, p.z - 9], radius: 17, size: 2048 } }, scene);
}
