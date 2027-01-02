/** 3D scéna Podzemí: kamenné chodby osvětlené loučemi, příšery z více dílů a předměty na zemi. */

import {
  box, sphere, cylinder, cone, glowDisc, merge, InstanceList, multiply, mat4, place, rgb, shade, herniPaleta,
  type Camera3D, type DrawOptions, type Mat4, type Mesh, type PointLight, type Renderer3D, type Vec3,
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

const SIDES = [-1, 1], CRACKS = [[0.12, 0.64, 0.7], [-0.14, 0.44, -0.6]] as const;
const GOLEM = { body: '#8B8580', leg: shade('#8B8580', -0.2), arm: shade('#8B8580', -0.08), fist: shade('#8B8580', -0.18), head: shade('#8B8580', 0.1) };
const GLOWING: DrawOptions = { emissive: true }, FEET: DrawOptions = { alpha: 0.5, emissive: true }, SLIME: DrawOptions = { gloss: 1, shininess: 50, reflect: 0.12 }, SHINE: DrawOptions = { emissive: true, alpha: 0.7 }, POLISHED: DrawOptions = { gloss: 0.8 }, ROUGH: DrawOptions = { pattern: 'sum' }, PLAIN: DrawOptions = {};

/** Matice a povrch kreslicí smyčky, používají se každý snímek znovu. */
const local = mat4(), world = mat4(), spot = mat4(), look: DrawOptions = {};
let target: Renderer3D, hurt = false;
/** Díl příšery uvnitř `world`; po zásahu celá zbělá. */
function put(mesh: Mesh, color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, rx = 0, ry = 0, rz = 0, o: DrawOptions = PLAIN): void {
  look.color = hurt ? '#FFFFFF' : color; look.emissive = o.emissive ?? hurt;
  look.alpha = o.alpha; look.gloss = o.gloss; look.shininess = o.shininess; look.reflect = o.reflect; look.pattern = o.pattern;
  target.draw(mesh, multiply(spot, world, place(local, x, y, z, rx, ry, rz, sx, sy, sz)), look);
}

function drawMonster(r: Renderer3D, m: Meshes, mon: Monster, x: number, z: number, t: number, camX: number, camZ: number, mood: Mood): void {
  const yaw = Math.atan2(camX - x, camZ - z), step = mood.lunge * 0.32;
  place(world, x + Math.sin(yaw) * step - Math.sin(yaw) * mood.hurt * 0.12, 0, z + Math.cos(yaw) * step - Math.cos(yaw) * mood.hurt * 0.12, 0, yaw, 0);
  hurt = mood.hurt > 0.5; target = r;
  const eyes = (y: number, d: number, w: number, color = '#FF6B5E', s = 0.055): void => { for (const k of SIDES) put(m.ball, color, k * w, y, d, s, s, s, 0, 0, 0, GLOWING); };
  // Stín pod nohama; při útoku se příšera nakloní dopředu.
  put(m.glow, '#000000', 0, 0.012, 0, 0.85, 1, 0.85, 0, 0, 0, FEET);
  if (mon.kind === 'slizak') {
    const s = 1 + Math.sin(t * 5 + mon.id) * 0.09 - mood.lunge * 0.15; put(m.ball, '#46C46C', 0, 0.21 / s, 0, 0.64 * s, 0.46 / s, 0.6 * s, 0, 0, 0, SLIME); put(m.ball, '#D7FFE2', -0.13, 0.33 / s, 0.13, 0.09, 0.09, 0.09, 0, 0, 0, SHINE);
    for (let k = 0; k < 4; k++) put(m.ball, '#3AA95B', Math.cos(k * 1.7 + mon.id) * 0.3, 0.03, Math.sin(k * 1.7 + mon.id) * 0.28, 0.15, 0.06, 0.15, 0, 0, 0, POLISHED);
    eyes(0.27, 0.27, 0.09, '#FFFFFF', 0.11); for (const k of SIDES) put(m.ball, '#10231A', k * 0.09, 0.27, 0.32, 0.05, 0.05, 0.05); put(m.cube, '#143B22', 0, 0.15, 0.29, 0.14, 0.03 + mood.lunge * 0.08, 0.03);
  } else if (mon.kind === 'netopyr') {
    const y = 0.6 + Math.sin(t * 4 + mon.id) * 0.07 - mood.lunge * 0.1, flap = Math.sin(t * 16 + mon.id) * 0.6; put(m.ball, '#7C5BC7', 0, y, 0, 0.26, 0.28, 0.24, 0, 0, 0, ROUGH); put(m.ball, '#A58BE3', 0, y - 0.04, 0.05, 0.18, 0.18, 0.18);
    for (const k of SIDES) { put(m.cone, '#5B3FA0', k * 0.08, y + 0.2, 0.02, 0.24, 0.42, 0.18, 0, 0, -k * 0.2); put(m.cube, '#4A2F88', k * (0.12 + Math.cos(flap) * 0.13), y + Math.sin(flap) * 0.13, 0, 0.28, 0.02, 0.24, 0, 0, k * flap); put(m.cube, '#5D3FA6', k * (0.25 + Math.cos(flap) * 0.24), y + Math.sin(flap) * 0.2, 0, 0.26, 0.016, 0.17, 0, 0, -k * flap * 0.5); put(m.cone, '#FFFFFF', k * 0.04, y - 0.1, 0.12, 0.06, 0.16, 0.06, Math.PI, 0, 0); }
    eyes(y + 0.05, 0.12, 0.055);
  } else if (mon.kind === 'kostlivec') {
    const sway = Math.sin(t * 3 + mon.id) * 0.03, arm = mood.lunge * 1.6; for (const k of SIDES) { put(m.rod, '#DDD5C0', k * 0.08, 0.15, 0, 0.05, 0.3, 0.05); put(m.cube, '#DDD5C0', k * 0.08, 0.015, 0.03, 0.07, 0.03, 0.13); }
    put(m.cube, '#D5CCB6', 0, 0.31, 0, 0.22, 0.06, 0.1); put(m.rod, '#E5DDC8', sway * 0.5, 0.46, 0, 0.045, 0.32, 0.045); for (let k = 0; k < 4; k++) put(m.cube, '#EDE6D3', sway, 0.41 + k * 0.065, 0.02, 0.24 + k * 0.02, 0.025, 0.14);
    put(m.rod, '#E5DDC8', -0.19 + sway, 0.5, 0.05, 0.04, 0.26, 0.04, -0.5, 0, 0.15); put(m.shield, '#FFFFFF', -0.22 + sway, 0.44, 0.17, 0.8, 0.8, 0.8, Math.PI / 2, 0, 0);
    put(m.rod, '#E5DDC8', 0.19 + sway, 0.53, 0.07, 0.04, 0.24, 0.04, -0.8 - arm, 0, -0.15); put(m.sword, '#FFFFFF', 0.21 + sway, 0.5 + arm * 0.02, 0.17, 0.8, 0.8, 0.8, 0.5 + arm, 0, 0, POLISHED); put(m.skull, '#FFFFFF', sway, 0.79, 0.02, 1, 1, 1, mood.lunge * 0.3, sway * 3, 0); eyes(0.79, 0.14, 0.05, '#FF6B5E', 0.032);
  } else {
    const heave = Math.sin(t * 2 + mon.id) * 0.015, arm = mood.lunge * 1.9; for (const k of SIDES) { put(m.cube, GOLEM.leg, k * 0.16, 0.12, 0, 0.2, 0.26, 0.24, 0, 0, 0, ROUGH); put(m.cube, GOLEM.arm, k * 0.4, 0.5 + arm * 0.12, arm * 0.13, 0.19, 0.42, 0.22, -arm, 0, k * 0.1, ROUGH); put(m.cube, GOLEM.fist, k * 0.41, 0.27 + arm * 0.24, 0.03 + arm * 0.2, 0.24, 0.2, 0.26, -arm, 0, 0, ROUGH); }
    put(m.cube, GOLEM.body, 0, 0.52 + heave, 0, 0.6, 0.52, 0.4, 0, 0, 0, ROUGH); put(m.cube, GOLEM.head, 0, 0.85 + heave, 0.05, 0.28, 0.2, 0.26, 0, 0, 0, ROUGH); put(m.ball, '#FFB347', 0, 0.55 + heave, 0.21, 0.13, 0.13, 0.13, 0, 0, 0, GLOWING); for (const [cx, cy, a] of CRACKS) put(m.cube, '#FF8A2B', cx, cy, 0.203, 0.02, 0.17, 0.01, 0, 0, a, GLOWING); eyes(0.86 + heave, 0.19, 0.07, '#FFB347', 0.05);
  }
  if (mon.hp < mon.maxHp) { const y = mon.kind === 'slizak' ? 0.62 : 1.0; put(m.cube, '#1A1016', 0, y, 0, 0.46, 0.05, 0.015, 0, 0, 0, GLOWING); const k = Math.max(0.03, mon.hp / mon.maxHp); put(m.cube, herniPaleta.cervena, -(1 - k) * 0.215, y, 0.01, 0.43 * k, 0.032, 0.015, 0, 0, 0, GLOWING); }
}

export interface Frame { state: PodzemiState; camera: Camera3D; aspect: number; time: number; monPos: ReadonlyMap<number, [number, number]>; moods: ReadonlyMap<number, Mood>; sparks: readonly Spark[]; weapon: number; walk: number; calm: boolean; lights: number }

interface Torch { x: number; y: number; z: number; d: number; k: number; order: number }
/** Zdivo kolem hráče. Mění se jen s patrem a polem, kde hráč stojí. */
const maze = { walls: new InstanceList(256), floors: new InstanceList(128), ceils: new InstanceList(128), beams: new InstanceList(32), posts: new InstanceList(64), plinth: new InstanceList(256), torch: new InstanceList(64), rubble: new InstanceList(64), bones: new InstanceList(16), web: new InstanceList(32) };
const AROUND = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const, ENDS = [0.05, 0.95], CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const;
let torches: Torch[] = [], stairs: { x: number; z: number } | null = null, builtMap: readonly string[] | null = null, builtFloor = -1, builtX = -1, builtY = -1;

function buildMaze(s: PodzemiState, px: number, py: number): void {
  if (builtMap === s.map && builtFloor === s.floor && builtX === px && builtY === py) return;
  builtMap = s.map; builtFloor = s.floor; builtX = px; builtY = py;
  const { walls, floors, ceils, beams, plinth, posts, torch, rubble, bones, web } = maze;
  for (const key in maze) maze[key as keyof typeof maze].clear();
  torches = []; stairs = null;
  const open = (x: number, y: number): boolean => (s.map[y]?.[x] ?? '#') !== '#';
  const x0 = Math.max(0, px - VIEW), x1 = Math.min(s.w - 1, px + VIEW), y0 = Math.max(0, py - VIEW), y1 = Math.min(s.h - 1, py + VIEW);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const seed = x * 31 + y * 17 + s.floor * 101;
    if (!open(x, y)) {
      walls.add(x + 0.5, 0.5, y + 0.5, 0, 0, 0, 1, 1.02, 1);
      for (const [dx, dy] of AROUND) if (open(x + dx, y + dy)) {
        plinth.add(x + 0.5 + dx * 0.52, 0.05, y + 0.5 + dy * 0.52, 0, 0, 0, dx ? 0.05 : 1, 0.1, dx ? 1 : 0.05);
        // Louče na zdech, které z chodby opravdu vidět.
        if (noise(seed, dx * 3 + dy) > 0.8 || (Math.abs(x + dx - 1) + Math.abs(y + dy - 1) <= 1 && noise(seed, dx + 9) > 0.3)) { const q = { x: x + 0.5 + dx * 0.6, y: 0.6, z: y + 0.5 + dy * 0.6, d: 0, k: seed, order: torches.length }; torches.push(q); torch.add(q.x, q.y - 0.05, q.z, dy * 0.3, 0, -dx * 0.3); }
      }
    } else {
      if (s.map[y]![x] === '>') stairs = { x: x + 0.5, z: y + 0.5 };
      floors.add(x + 0.5, -0.05, y + 0.5, 0, 0, 0, 1, 0.1, 1); ceils.add(x + 0.5, 1.05, y + 0.5, 0, 0, 0, 1, 0.1, 1);
      if (!open(x - 1, y) && !open(x + 1, y) && y % 2 === 0) { beams.add(x + 0.5, 0.96, y + 0.5, 0, 0, 0, 1, 0.09, 0.13); for (const k of ENDS) posts.add(x + k, 0.5, y + 0.5, 0, 0, 0, 0.09, 1, 0.13); }
      else if (!open(x, y - 1) && !open(x, y + 1) && x % 2 === 0) { beams.add(x + 0.5, 0.96, y + 0.5, 0, Math.PI / 2, 0, 1, 0.09, 0.13); for (const k of ENDS) posts.add(x + 0.5, 0.5, y + k, 0, 0, 0, 0.13, 1, 0.09); }
      const q = noise(seed, 4); if (q < 0.16) for (let k = 0; k < 3; k++) rubble.add(x + 0.16 + noise(seed, k) * 0.12, 0.03, y + 0.18 + noise(seed, k + 5) * 0.2, k, k * 2, 0, 0.07 + noise(k, seed) * 0.07); else if (q > 0.93 && s.map[y]![x] === '.') bones.add(x + 0.2, 0.1, y + 0.78, 0.2, seed, 0.1, 0.72);
      if (!open(x - 1, y) && !open(x, y - 1) && noise(seed, 6) > 0.4) for (let k = 0; k < 3; k++) web.add(x + 0.05 + k * 0.05, 0.92 - k * 0.05, y + 0.05 + k * 0.05, 0, Math.PI / 4, 0, 0.12 + k * 0.13, 0.004, 0.004);
    }
  }
}

const lights: PointLight[] = [], lamps = Array.from({ length: 24 }, () => ({ position: [0, 0, 0] as Vec3, color: [0, 0, 0] as Vec3, radius: 0 }));
const addLight = (x: number, y: number, z: number, red: number, green: number, blue: number, radius: number): void => { const q = lamps[lights.length]; if (!q) return; q.position[0] = x; q.position[1] = y; q.position[2] = z; q.color[0] = red; q.color[1] = green; q.color[2] = blue; q.radius = radius; lights.push(q); };
const nearer = (a: Torch, b: Torch): number => a.d - b.d || a.order - b.order, CALM: Mood = { lunge: 0, hurt: 0 };
/** Zdivo čtyř vzhledů pater. */
const BRICKS = STONE.map(([a, b]) => ({ wall: { color: a, pattern: 'cihly' }, floor: { color: b, pattern: 'dlazba', gloss: 0.22, shininess: 22 }, ceil: { color: shade(b, -0.25), pattern: 'sum' }, plinth: { color: shade(a, -0.3) }, rubble: { color: a } }) satisfies Record<string, DrawOptions>);
const LOOK = {
  wood: { color: '#7A5433', pattern: 'drevo' }, own: {}, web: { color: '#D7D7DE', alpha: 0.35 }, stepLight: { color: '#4C7A92', emissive: false }, stepDark: { color: '#0E1A24', emissive: true }, rail: { color: '#9CC7DC', gloss: 0.5 }, mote: { color: '#8AE4FF', emissive: true, additive: true }, pointer: { color: '#53CDF5', emissive: true },
  gold: { color: '#8A6418', additive: true, emissive: true }, red: { color: '#8A1C33', additive: true, emissive: true }, blue: { color: '#1F4E8A', additive: true, emissive: true }, chest: { gloss: 0.4 }, coin: { color: '#FFD75E', gloss: 1, reflect: 0.2 }, potion: { gloss: 1, shininess: 60, reflect: 0.15 }, steel: { gloss: 1, reflect: 0.2 },
  flame: { color: '#FF8A2B', emissive: true }, core: { color: '#FFE9A8', emissive: true }, halo: { color: '#6A3410', additive: true, emissive: true }, sword: { gloss: 1, shininess: 40, reflect: 0.15 }, hand: { color: '#7B5B3E' },
} satisfies Record<string, DrawOptions>;
const sparkLook = { color: '', emissive: true }, hand = mat4(), halo = mat4();

export function drawDungeon(r: Renderer3D, m: Meshes, f: Frame): void {
  const { state: s, time: t } = f, cx = f.camera.eye[0], cz = f.camera.eye[2], px = Math.floor(cx), py = Math.floor(cz);
  buildMaze(s, px, py);
  for (const q of torches) q.d = Math.hypot(q.x - cx, q.z - cz);
  torches.sort(nearer);
  const flick = (k: number): number => (f.calm ? 1 : 0.86 + 0.1 * Math.sin(t * 9 + k) + 0.06 * Math.sin(t * 23 + k * 2));
  lights.length = 0;
  addLight(cx, 0.62, cz, 0.62, 0.52, 0.42, 5);
  if (stairs) addLight(stairs.x, 0.5, stairs.z, 0.3, 0.85, 1.4, 3.4);
  for (let i = 0; i < torches.length && i < f.lights; i++) { const q = torches[i]!, b = flick(q.k) * 0.95; addLight(q.x, q.y + 0.12, q.z, b, b * 0.64, b * 0.34, 3.6); }
  r.setPoints(lights);
  r.renderScene(f.camera, f.aspect, {}, () => {
    const stone = BRICKS[Math.floor((s.floor - 1) / 3) % BRICKS.length]!;
    r.drawInstanced(m.cube, maze.walls, stone.wall); r.drawInstanced(m.cube, maze.floors, stone.floor); r.drawInstanced(m.cube, maze.ceils, stone.ceil);
    r.drawInstanced(m.cube, maze.plinth, stone.plinth); r.drawInstanced(m.cube, maze.beams, LOOK.wood); r.drawInstanced(m.cube, maze.posts, LOOK.wood); r.drawInstanced(m.cube, maze.rubble, stone.rubble); r.drawInstanced(m.skull, maze.bones, LOOK.own); r.drawInstanced(m.torch, maze.torch, LOOK.own); r.drawInstanced(m.cube, maze.web, LOOK.web);
    if (stairs) {
      const sx = stairs.x, sz = stairs.z;
      for (let k = 0; k < 4; k++) r.draw(m.cube, place(local, sx, 0.012 + k * 0.004, sz, 0, 0, 0, 0.8 - k * 0.17, 0.02, 0.8 - k * 0.17), k % 2 ? LOOK.stepDark : LOOK.stepLight);
      for (const [dx, dz] of CORNERS) r.draw(m.rod, place(local, sx + dx * 0.4, 0.2, sz + dz * 0.4, 0, 0, 0, 0.07, 0.4, 0.07), LOOK.rail);
      for (let k = 0; k < 10; k++) { const h = (k / 10 + t * 0.25) % 1; r.draw(m.ball, place(local, sx + Math.cos(k * 2.4 + t) * 0.24, h * 0.9, sz + Math.sin(k * 2.4 + t) * 0.24, 0, 0, 0, 0.035 * (1 - h)), LOOK.mote); }
      r.draw(m.cone, place(local, sx, 0.5 + Math.sin(t * 3) * 0.05, sz, Math.PI, t, 0), LOOK.pointer);
    }
    for (const [key, item] of s.items) {
      const ix = key % s.w, iy = Math.floor(key / s.w); if (Math.abs(ix - px) > VIEW || Math.abs(iy - py) > VIEW) continue; const x = ix + 0.5, z = iy + 0.5, bob = Math.sin(t * 2.4 + key) * 0.03;
      r.draw(m.glow, place(local, x, 0.014, z, 0, 0, 0, 0.75), item === 'zlato' ? LOOK.gold : item === 'lektvar' ? LOOK.red : LOOK.blue);
      if (item === 'zlato') { r.draw(m.chest, place(local, x, 0, z, 0, key, 0), LOOK.chest); for (let k = 0; k < 3; k++) r.draw(m.coin, place(local, x + Math.cos(k * 2.1) * 0.08, 0.32 + bob + k * 0.05, z + Math.sin(k * 2.1) * 0.08, Math.PI / 2, t * 2 + k, 0), LOOK.coin); }
      if (item === 'lektvar') r.draw(m.potion, place(local, x, 0.12 + bob, z, 0, t, 0, 1.15), LOOK.potion);
      if (item === 'mec') r.draw(m.sword, place(local, x, 0.2 + bob, z, 0, t, 0.25, 1.05), LOOK.steel);
      if (item === 'stit') r.draw(m.shield, place(local, x, 0.36 + bob, z, Math.PI / 2, t, 0, 1.05), LOOK.steel);
    }
    for (const mon of s.monsters) { const p = f.monPos.get(mon.id), x = p ? p[0] : mon.x + 0.5, z = p ? p[1] : mon.y + 0.5; if (Math.abs(x - cx) < VIEW && Math.abs(z - cz) < VIEW) drawMonster(r, m, mon, x, z, t, cx, cz, f.moods.get(mon.id) ?? CALM); }
    // Plameny a jejich záře natočená ke kameře.
    const eye = f.camera.eye, aim = f.camera.target, yaw = Math.atan2(eye[0] - aim[0], eye[2] - aim[2]);
    for (let i = 0; i < torches.length && i < 16; i++) {
      const q = torches[i]!, b = flick(q.k);
      r.draw(m.cone, place(local, q.x, q.y + 0.17, q.z, 0, t, 0, 0.24 * b, 0.42 * b, 0.24 * b), LOOK.flame);
      r.draw(m.cone, place(local, q.x, q.y + 0.14, q.z, 0, t, 0, 0.13, 0.26 * b, 0.13), LOOK.core);
      r.draw(m.glow, multiply(spot, place(halo, q.x, q.y + 0.14, q.z, 0, yaw, 0, 0.95 * b), place(local, 0, 0, 0, Math.PI / 2, 0, 0)), LOOK.halo);
    }
    for (const p of f.sparks) { sparkLook.color = p.color; r.draw(m.cube, place(local, p.x, p.y, p.z, p.age, p.age, 0, 0.05 * (1 - p.age / p.life)), sparkLook); }
    // Meč v ruce: při útoku sekne, při chůzi se pohupuje.
    const sway = Math.sin(f.walk * Math.PI) * 0.03, cut = Math.sin(f.weapon * Math.PI);
    place(hand, eye[0], eye[1], eye[2], 0, Math.atan2(aim[0] - eye[0], aim[2] - eye[2]), 0);
    r.draw(m.sword, multiply(spot, hand, place(local, -0.21 + cut * 0.24, -0.25 + sway - cut * 0.02, 0.42 + cut * 0.12, 0.45 + cut * 1.1, 0, 0.2 - cut * 1.2, 0.62)), LOOK.sword);
    r.draw(m.cube, multiply(spot, hand, place(local, -0.215 + cut * 0.24, -0.27 + sway, 0.42 + cut * 0.12, 0.3, 0, 0, 0.055, 0.06, 0.07)), LOOK.hand);
  });
}
