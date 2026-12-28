/** 3D scéna Podzemí: kamenné chodby osvětlené loučemi, příšery z více dílů a předměty na zemi. */

import {
  box, sphere, cylinder, cone, glowDisc, merge, compose, multiply, mat4, rgb, shade, herniPaleta,
  type Camera3D, type Mat4, type Mesh, type PointLight, type Renderer3D, type Vec3,
} from '@vevit-games/engine';
import type { Monster, PodzemiState } from '@vevit-games/rules/podzemi';

export const VIEW = 8;
export interface Meshes { cube: Mesh; ball: Mesh; coin: Mesh; cone: Mesh; rod: Mesh; glow: Mesh; potion: Mesh; sword: Mesh; shield: Mesh; torch: Mesh; skull: Mesh; chest: Mesh }

export function createMeshes(r: Renderer3D): Meshes {
  const steel = rgb('#DDE5EF'), gold = rgb('#F2C14B'), wood = rgb('#7A4E2B'), bone = rgb('#EDE6D3'), dark = rgb('#17131A'), white = rgb('#FFFFFF');
  return {
    cube: r.createMesh(box(1, 1, 1)), ball: r.createMesh(sphere(0.5, 2)), coin: r.createMesh(cylinder(0.075, 0.022, 14)), cone: r.createMesh(cone(0.25, 0.4, 10)), rod: r.createMesh(cylinder(0.5, 1, 8)), glow: r.createMesh(glowDisc(0.5, 18)),
    potion: r.createMesh(merge([{ geometry: sphere(0.11, 2), offset: [0, 0.11, 0], color: rgb('#F43F5E') }, { geometry: cylinder(0.035, 0.1, 8), offset: [0, 0.24, 0], color: white }, { geometry: cylinder(0.045, 0.04, 8), offset: [0, 0.3, 0], color: wood }])),
    sword: r.createMesh(merge([{ geometry: box(0.05, 0.4, 0.018), offset: [0, 0.3, 0], color: steel }, { geometry: cone(0.03, 0.08, 4), offset: [0, 0.54, 0], color: steel }, { geometry: box(0.2, 0.035, 0.05), offset: [0, 0.09, 0], color: gold }, { geometry: cylinder(0.02, 0.12, 6), offset: [0, 0.02, 0], color: wood }, { geometry: sphere(0.032, 1), offset: [0, -0.05, 0], color: gold }])),
    shield: r.createMesh(merge([{ geometry: cylinder(0.2, 0.04, 18), color: steel }, { geometry: cylinder(0.165, 0.055, 18), color: rgb('#3B7DD8') }, { geometry: sphere(0.06, 1), offset: [0, 0.03, 0], color: gold }])),
    torch: r.createMesh(merge([{ geometry: cylinder(0.024, 0.24, 7), color: wood }, { geometry: cylinder(0.045, 0.06, 8), offset: [0, 0.12, 0], color: rgb('#4B5563') }])),
    skull: r.createMesh(merge([{ geometry: sphere(0.13, 2), color: bone }, { geometry: box(0.13, 0.08, 0.13), offset: [0, -0.11, 0.035], color: bone }, { geometry: box(0.055, 0.055, 0.03), offset: [-0.05, 0, 0.115], color: dark }, { geometry: box(0.055, 0.055, 0.03), offset: [0.05, 0, 0.115], color: dark }, { geometry: box(0.02, 0.04, 0.02), offset: [0, -0.06, 0.12], color: dark }])),
    chest: r.createMesh(merge([{ geometry: box(0.36, 0.16, 0.24), offset: [0, 0.08, 0], color: wood }, { geometry: box(0.38, 0.03, 0.26), offset: [0, 0.16, 0], color: gold }, { geometry: box(0.04, 0.18, 0.25), offset: [-0.14, 0.08, 0], color: gold }, { geometry: box(0.04, 0.18, 0.25), offset: [0.14, 0.08, 0], color: gold }])),
  };
}

const noise = (a: number, b = 0): number => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Každé třetí patro jiné zdivo. */
const STONE = [['#8A7F78', '#6E6660'], ['#6F8278', '#55665E'], ['#8A6E78', '#66525C'], ['#7684A0', '#58637C']] as const;

/** Pohled příšery při útoku (0..1), zásahu (0..1). */
export interface Mood { lunge: number; hurt: number }
export interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; life: number; color: string }

export function prepare(r: Renderer3D): void { r.setBackground('#0B0910'); r.setFog(2.5, 9.5); r.setLight([-0.25, -1, -0.35], 0.62); }

function drawMonster(r: Renderer3D, m: Meshes, mon: Monster, x: number, z: number, t: number, cam: readonly [number, number], mood: Mood): void {
  const local = mat4(), yaw = Math.atan2(cam[0] - x, cam[1] - z), world: Mat4 = mat4(), step = mood.lunge * 0.32;
  compose(world, [x + Math.sin(yaw) * step - Math.sin(yaw) * mood.hurt * 0.12, 0, z + Math.cos(yaw) * step - Math.cos(yaw) * mood.hurt * 0.12], [0, yaw, 0]);
  const put = (mesh: Mesh, pos: Vec3, scale: number | Vec3, color: string, rot: Vec3 = [0, 0, 0], o: Parameters<Renderer3D['draw']>[2] = {}): void => { r.draw(mesh, multiply(mat4(), world, compose(local, pos, rot, scale)), { color: mood.hurt > 0.5 ? '#FFFFFF' : color, emissive: mood.hurt > 0.5, ...o }); };
  const eyes = (y: number, d: number, w: number, color = '#FF6B5E', s = 0.055): void => { for (const k of [-1, 1]) put(m.ball, [k * w, y, d], s, color, [0, 0, 0], { emissive: true }); };
  // Stín pod nohama; při útoku se příšera nakloní dopředu.
  put(m.glow, [0, 0.012, 0], [0.85, 1, 0.85], '#000000', [0, 0, 0], { alpha: 0.5, emissive: true });
  if (mon.kind === 'slizak') {
    const s = 1 + Math.sin(t * 5 + mon.id) * 0.09 - mood.lunge * 0.15; put(m.ball, [0, 0.21 / s, 0], [0.64 * s, 0.46 / s, 0.6 * s], '#46C46C', [0, 0, 0], { gloss: 1, shininess: 50, reflect: 0.12 }); put(m.ball, [-0.13, 0.33 / s, 0.13], 0.09, '#D7FFE2', [0, 0, 0], { emissive: true, alpha: 0.7 });
    for (let k = 0; k < 4; k++) put(m.ball, [Math.cos(k * 1.7 + mon.id) * 0.3, 0.03, Math.sin(k * 1.7 + mon.id) * 0.28], [0.15, 0.06, 0.15], '#3AA95B', [0, 0, 0], { gloss: 0.8 });
    eyes(0.27, 0.27, 0.09, '#FFFFFF', 0.11); for (const k of [-1, 1]) put(m.ball, [k * 0.09, 0.27, 0.32], 0.05, '#10231A'); put(m.cube, [0, 0.15, 0.29], [0.14, 0.03 + mood.lunge * 0.08, 0.03], '#143B22');
  } else if (mon.kind === 'netopyr') {
    const y = 0.6 + Math.sin(t * 4 + mon.id) * 0.07 - mood.lunge * 0.1, flap = Math.sin(t * 16 + mon.id) * 0.6; put(m.ball, [0, y, 0], [0.26, 0.28, 0.24], '#7C5BC7', [0, 0, 0], { pattern: 'sum' }); put(m.ball, [0, y - 0.04, 0.05], [0.18, 0.18, 0.18], '#A58BE3');
    for (const k of [-1, 1]) { put(m.cone, [k * 0.08, y + 0.2, 0.02], [0.24, 0.42, 0.18], '#5B3FA0', [0, 0, -k * 0.2]); put(m.cube, [k * (0.12 + Math.cos(flap) * 0.13), y + Math.sin(flap) * 0.13, 0], [0.28, 0.02, 0.24], '#4A2F88', [0, 0, k * flap]); put(m.cube, [k * (0.25 + Math.cos(flap) * 0.24), y + Math.sin(flap) * 0.2, 0], [0.26, 0.016, 0.17], '#5D3FA6', [0, 0, -k * flap * 0.5]); put(m.cone, [k * 0.04, y - 0.1, 0.12], [0.06, 0.16, 0.06], '#FFFFFF', [Math.PI, 0, 0]); }
    eyes(y + 0.05, 0.12, 0.055);
  } else if (mon.kind === 'kostlivec') {
    const sway = Math.sin(t * 3 + mon.id) * 0.03, arm = mood.lunge * 1.6; for (const k of [-1, 1]) { put(m.rod, [k * 0.08, 0.15, 0], [0.05, 0.3, 0.05], '#DDD5C0'); put(m.cube, [k * 0.08, 0.015, 0.03], [0.07, 0.03, 0.13], '#DDD5C0'); }
    put(m.cube, [0, 0.31, 0], [0.22, 0.06, 0.1], '#D5CCB6'); put(m.rod, [sway * 0.5, 0.46, 0], [0.045, 0.32, 0.045], '#E5DDC8'); for (let k = 0; k < 4; k++) put(m.cube, [sway, 0.41 + k * 0.065, 0.02], [0.24 + k * 0.02, 0.025, 0.14], '#EDE6D3');
    put(m.rod, [-0.19 + sway, 0.5, 0.05], [0.04, 0.26, 0.04], '#E5DDC8', [-0.5, 0, 0.15]); put(m.shield, [-0.22 + sway, 0.44, 0.17], 0.8, '#FFFFFF', [Math.PI / 2, 0, 0]);
    put(m.rod, [0.19 + sway, 0.53, 0.07], [0.04, 0.24, 0.04], '#E5DDC8', [-0.8 - arm, 0, -0.15]); put(m.sword, [0.21 + sway, 0.5 + arm * 0.02, 0.17], 0.8, '#FFFFFF', [0.5 + arm, 0, 0], { gloss: 0.8 }); put(m.skull, [sway, 0.79, 0.02], 1, '#FFFFFF', [mood.lunge * 0.3, sway * 3, 0]); eyes(0.79, 0.14, 0.05, '#FF6B5E', 0.032);
  } else {
    const heave = Math.sin(t * 2 + mon.id) * 0.015, stone = '#8B8580', arm = mood.lunge * 1.9, o = { pattern: 'sum' as const }; for (const k of [-1, 1]) { put(m.cube, [k * 0.16, 0.12, 0], [0.2, 0.26, 0.24], shade(stone, -0.2), [0, 0, 0], o); put(m.cube, [k * 0.4, 0.5 + arm * 0.12, arm * 0.13], [0.19, 0.42, 0.22], shade(stone, -0.08), [-arm, 0, k * 0.1], o); put(m.cube, [k * 0.41, 0.27 + arm * 0.24, 0.03 + arm * 0.2], [0.24, 0.2, 0.26], shade(stone, -0.18), [-arm, 0, 0], o); }
    put(m.cube, [0, 0.52 + heave, 0], [0.6, 0.52, 0.4], stone, [0, 0, 0], o); put(m.cube, [0, 0.85 + heave, 0.05], [0.28, 0.2, 0.26], shade(stone, 0.1), [0, 0, 0], o); put(m.ball, [0, 0.55 + heave, 0.21], 0.13, '#FFB347', [0, 0, 0], { emissive: true }); for (const [cx, cy, a] of [[0.12, 0.64, 0.7], [-0.14, 0.44, -0.6]] as const) put(m.cube, [cx, cy, 0.203], [0.02, 0.17, 0.01], '#FF8A2B', [0, 0, a], { emissive: true }); eyes(0.86 + heave, 0.19, 0.07, '#FFB347', 0.05);
  }
  if (mon.hp < mon.maxHp) { const y = mon.kind === 'slizak' ? 0.62 : 1.0; put(m.cube, [0, y, 0], [0.46, 0.05, 0.015], '#1A1016', [0, 0, 0], { emissive: true }); const k = Math.max(0.03, mon.hp / mon.maxHp); put(m.cube, [-(1 - k) * 0.215, y, 0.01], [0.43 * k, 0.032, 0.015], herniPaleta.cervena, [0, 0, 0], { emissive: true }); }
}

export interface Frame { state: PodzemiState; camera: Camera3D; aspect: number; time: number; monPos: ReadonlyMap<number, [number, number]>; moods: ReadonlyMap<number, Mood>; sparks: readonly Spark[]; weapon: number; walk: number; calm: boolean; lights: number }

export function drawDungeon(r: Renderer3D, m: Meshes, f: Frame): void {
  const { state: s, time: t } = f, [cx, , cz] = f.camera.eye, local = mat4(), stone = STONE[Math.floor((s.floor - 1) / 3) % STONE.length]!, F = (a: number[]): Float32Array => new Float32Array(a);
  const open = (x: number, y: number): boolean => (s.map[y]?.[x] ?? '#') !== '#';
  const walls: number[] = [], floors: number[] = [], ceils: number[] = [], beams: number[] = [], plinth: number[] = [], posts: number[] = [], torches: { p: Vec3; d: number; k: number }[] = [], torchModels: number[] = [], rubble: number[] = [], bones: number[] = [], web: number[] = [];
  const x0 = Math.max(0, Math.floor(cx) - VIEW), x1 = Math.min(s.w - 1, Math.floor(cx) + VIEW), y0 = Math.max(0, Math.floor(cz) - VIEW), y1 = Math.min(s.h - 1, Math.floor(cz) + VIEW);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const seed = x * 31 + y * 17 + s.floor * 101;
    if (!open(x, y)) {
      walls.push(...compose(local, [x + 0.5, 0.5, y + 0.5], [0, 0, 0], [1, 1.02, 1]));
      for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) if (open(x + dx, y + dy)) {
        const along: Vec3 = dx ? [0.05, 1, 1] : [1, 1, 0.05], px = x + 0.5 + dx * 0.52, pz = y + 0.5 + dy * 0.52;
        plinth.push(...compose(local, [px, 0.05, pz], [0, 0, 0], [along[0], 0.1, along[2]]));
        // Louče na zdech, které z chodby opravdu vidět.
        if (noise(seed, dx * 3 + dy) > 0.8 || (Math.abs(x + dx - 1) + Math.abs(y + dy - 1) <= 1 && noise(seed, dx + 9) > 0.3)) { const p: Vec3 = [x + 0.5 + dx * 0.6, 0.6, y + 0.5 + dy * 0.6]; torches.push({ p, d: Math.hypot(p[0] - cx, p[2] - cz), k: seed }); torchModels.push(...compose(local, [p[0], p[1] - 0.05, p[2]], [dy * 0.3, 0, -dx * 0.3])); }
      }
    } else {
      floors.push(...compose(local, [x + 0.5, -0.05, y + 0.5], [0, 0, 0], [1, 0.1, 1])); ceils.push(...compose(local, [x + 0.5, 1.05, y + 0.5], [0, 0, 0], [1, 0.1, 1]));
      if (!open(x - 1, y) && !open(x + 1, y) && y % 2 === 0) { beams.push(...compose(local, [x + 0.5, 0.96, y + 0.5], [0, 0, 0], [1, 0.09, 0.13])); for (const k of [0.05, 0.95]) posts.push(...compose(local, [x + k, 0.5, y + 0.5], [0, 0, 0], [0.09, 1, 0.13])); }
      else if (!open(x, y - 1) && !open(x, y + 1) && x % 2 === 0) { beams.push(...compose(local, [x + 0.5, 0.96, y + 0.5], [0, Math.PI / 2, 0], [1, 0.09, 0.13])); for (const k of [0.05, 0.95]) posts.push(...compose(local, [x + 0.5, 0.5, y + k], [0, 0, 0], [0.13, 1, 0.09])); }
      const q = noise(seed, 4); if (q < 0.16) for (let k = 0; k < 3; k++) rubble.push(...compose(local, [x + 0.16 + noise(seed, k) * 0.12, 0.03, y + 0.18 + noise(seed, k + 5) * 0.2], [k, k * 2, 0], 0.07 + noise(k, seed) * 0.07)); else if (q > 0.93 && s.map[y]![x] === '.') bones.push(...compose(local, [x + 0.2, 0.1, y + 0.78], [0.2, seed, 0.1], 0.72));
      if (!open(x - 1, y) && !open(x, y - 1) && noise(seed, 6) > 0.4) for (let k = 0; k < 3; k++) web.push(...compose(local, [x + 0.05 + k * 0.05, 0.92 - k * 0.05, y + 0.05 + k * 0.05], [0, Math.PI / 4, 0], [0.12 + k * 0.13, 0.004, 0.004]));
    }
  }
  torches.sort((a, b) => a.d - b.d);
  const flick = (k: number): number => (f.calm ? 1 : 0.86 + 0.1 * Math.sin(t * 9 + k) + 0.06 * Math.sin(t * 23 + k * 2));
  const lights: PointLight[] = [{ position: [cx, 0.62, cz], color: [0.62, 0.52, 0.42], radius: 5 }];
  let stairs: Vec3 | null = null;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (s.map[y]![x] === '>') stairs = [x + 0.5, 0.5, y + 0.5];
  if (stairs) lights.push({ position: stairs, color: [0.3, 0.85, 1.4], radius: 3.4 });
  for (const q of torches.slice(0, f.lights)) { const b = flick(q.k) * 0.95; lights.push({ position: [q.p[0], q.p[1] + 0.12, q.p[2]], color: [b, b * 0.64, b * 0.34], radius: 3.6 }); }
  r.setPoints(lights); r.begin(f.camera, f.aspect);

  r.drawInstanced(m.cube, F(walls), { color: stone[0], pattern: 'cihly' }); r.drawInstanced(m.cube, F(floors), { color: stone[1], pattern: 'dlazba', gloss: 0.22, shininess: 22 }); r.drawInstanced(m.cube, F(ceils), { color: shade(stone[1], -0.25), pattern: 'sum' });
  r.drawInstanced(m.cube, F(plinth), { color: shade(stone[0], -0.3) }); r.drawInstanced(m.cube, F(beams), { color: '#7A5433', pattern: 'drevo' }); r.drawInstanced(m.cube, F(posts), { color: '#7A5433', pattern: 'drevo' }); r.drawInstanced(m.cube, F(rubble), { color: stone[0] }); r.drawInstanced(m.skull, F(bones), {}); r.drawInstanced(m.torch, F(torchModels), {}); r.drawInstanced(m.cube, F(web), { color: '#D7D7DE', alpha: 0.35 });
  if (stairs) {
    const [sx, , sz] = stairs; for (let k = 0; k < 4; k++) r.draw(m.cube, compose(local, [sx, 0.012 + k * 0.004, sz], [0, 0, 0], [0.8 - k * 0.17, 0.02, 0.8 - k * 0.17]), { color: k % 2 ? '#0E1A24' : '#4C7A92', emissive: k % 2 === 1 }); for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) r.draw(m.rod, compose(local, [sx + dx * 0.4, 0.2, sz + dz * 0.4], [0, 0, 0], [0.07, 0.4, 0.07]), { color: '#9CC7DC', gloss: 0.5 });
    for (let k = 0; k < 10; k++) { const h = (k / 10 + t * 0.25) % 1; r.draw(m.ball, compose(local, [sx + Math.cos(k * 2.4 + t) * 0.24, h * 0.9, sz + Math.sin(k * 2.4 + t) * 0.24], [0, 0, 0], 0.035 * (1 - h)), { color: '#8AE4FF', emissive: true, additive: true }); }
    r.draw(m.cone, compose(local, [sx, 0.5 + Math.sin(t * 3) * 0.05, sz], [Math.PI, t, 0]), { color: '#53CDF5', emissive: true });
  }
  for (const [key, item] of s.items) {
    const ix = key % s.w, iy = Math.floor(key / s.w); if (ix < x0 || ix > x1 || iy < y0 || iy > y1) continue; const x = ix + 0.5, z = iy + 0.5, bob = Math.sin(t * 2.4 + key) * 0.03;
    r.draw(m.glow, compose(local, [x, 0.014, z], [0, 0, 0], 0.75), { color: item === 'zlato' ? '#8A6418' : item === 'lektvar' ? '#8A1C33' : '#1F4E8A', additive: true, emissive: true });
    if (item === 'zlato') { r.draw(m.chest, compose(local, [x, 0, z], [0, key, 0]), { gloss: 0.4 }); for (let k = 0; k < 3; k++) r.draw(m.coin, compose(local, [x + Math.cos(k * 2.1) * 0.08, 0.32 + bob + k * 0.05, z + Math.sin(k * 2.1) * 0.08], [Math.PI / 2, t * 2 + k, 0]), { color: '#FFD75E', gloss: 1, reflect: 0.2 }); }
    if (item === 'lektvar') r.draw(m.potion, compose(local, [x, 0.12 + bob, z], [0, t, 0], 1.15), { gloss: 1, shininess: 60, reflect: 0.15 });
    if (item === 'mec') r.draw(m.sword, compose(local, [x, 0.2 + bob, z], [0, t, 0.25], 1.05), { gloss: 1, reflect: 0.2 });
    if (item === 'stit') r.draw(m.shield, compose(local, [x, 0.36 + bob, z], [Math.PI / 2, t, 0], 1.05), { gloss: 1, reflect: 0.2 });
  }
  for (const mon of s.monsters) { const p = f.monPos.get(mon.id) ?? [mon.x + 0.5, mon.y + 0.5]; if (Math.abs(p[0] - cx) < VIEW && Math.abs(p[1] - cz) < VIEW) drawMonster(r, m, mon, p[0], p[1], t, [cx, cz], f.moods.get(mon.id) ?? { lunge: 0, hurt: 0 }); }
  // Plameny a jejich záře natočená ke kameře.
  const eye = f.camera.eye, target = f.camera.target, yaw = Math.atan2(eye[0] - target[0], eye[2] - target[2]);
  for (const q of torches.slice(0, 16)) { const b = flick(q.k), [x, y, z] = q.p; r.draw(m.cone, compose(local, [x, y + 0.17, z], [0, t, 0], [0.24 * b, 0.42 * b, 0.24 * b]), { color: '#FF8A2B', emissive: true }); r.draw(m.cone, compose(local, [x, y + 0.14, z], [0, t, 0], [0.13, 0.26 * b, 0.13]), { color: '#FFE9A8', emissive: true }); const g = multiply(mat4(), compose(mat4(), [x, y + 0.14, z], [0, yaw, 0], 0.95 * b), compose(local, [0, 0, 0], [Math.PI / 2, 0, 0])); r.draw(m.glow, g, { color: '#6A3410', additive: true, emissive: true }); }
  for (const p of f.sparks) r.draw(m.cube, compose(local, [p.x, p.y, p.z], [p.age, p.age, 0], 0.05 * (1 - p.age / p.life)), { color: p.color, emissive: true });
  // Meč v ruce: při útoku sekne, při chůzi se pohupuje.
  const fx = (target[0] - eye[0]), fz = (target[2] - eye[2]), hand = compose(mat4(), [eye[0], eye[1], eye[2]], [0, Math.atan2(fx, fz), 0]), sway = Math.sin(f.walk * Math.PI) * 0.03, cut = Math.sin(f.weapon * Math.PI);
  r.draw(m.sword, multiply(mat4(), hand, compose(local, [-0.21 + cut * 0.24, -0.25 + sway - cut * 0.02, 0.42 + cut * 0.12], [0.45 + cut * 1.1, 0, 0.2 - cut * 1.2], 0.62)), { gloss: 1, shininess: 40, reflect: 0.15 });
  r.draw(m.cube, multiply(mat4(), hand, compose(local, [-0.215 + cut * 0.24, -0.27 + sway, 0.42 + cut * 0.12], [0.3, 0, 0], [0.055, 0.06, 0.07])), { color: '#7B5B3E' });
}
