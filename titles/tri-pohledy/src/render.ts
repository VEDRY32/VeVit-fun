/** 3D ateliér Tří pohledů: kostky na zrcadlové podložce a výkresy promítnuté na stěny. */

import { box, InstanceList, mat4, merge, place, plane, rgb, type DrawOptions, type Geometry, type Mesh, type Motion, type Renderer3D, type Vec3 } from '@vevit-games/engine';
import type { Views } from '@vevit-games/rules/tri-pohledy';

export const LEVEL_COLORS = ['#5B9DF5', '#34C98E', '#F5B93A', '#F0696C', '#9C82EE', '#EC6FB0'];
export interface Meshes { cube: Mesh; slab: Mesh; plane: Mesh }

/** Kostka se zkosenou hranou: dvě o kousek menší v sobě dají měkký obrys. */
function softCube(): Geometry { const k = 0.045, one = rgb('#FFFFFF'), dim = rgb('#D8DCE4'); return merge([{ geometry: box(0.97, 0.97 - k * 2, 0.97 - k * 2), color: dim }, { geometry: box(0.97 - k * 2, 0.97, 0.97 - k * 2), color: one }, { geometry: box(0.97 - k * 2, 0.97 - k * 2, 0.97), color: dim }]); }

export function createMeshes(r: Renderer3D): Meshes { return { cube: r.createMesh(softCube()), slab: r.createMesh(box(1, 1, 1)), plane: r.createMesh(plane(1, 1)) }; }
export function prepare(r: Renderer3D): void { r.setBackground('#1B2436'); r.setLight([-0.45, -1, -0.4], 1); r.setFog(40, 110); r.setSky({ zenith: '#DCE8FF', horizon: '#6F83A8', ground: '#252E42' }); }

export const cam = (size: number, yaw: number): { eye: Vec3; target: Vec3; fov: number } => { const d = size * 1.95 + 3.4; return { eye: [Math.sin(yaw) * d, size * 1.2 + 2.2, Math.cos(yaw) * d], target: [0, size * 0.3, 0], fov: 42 }; };

export interface Studio { size: number; max: number; heights: readonly number[]; mine: Views; goal: Views; yaw: number; aspect: number; motion: Motion; cursor: number; time: number; low: boolean }

/** Seznamy a matice kreslicí smyčky, používají se každý snímek znovu. */
const levels = LEVEL_COLORS.map(() => new InstanceList(32)), tiles = { ok: new InstanceList(32), miss: new InstanceList(32), extra: new InstanceList(32) }, foot = new InstanceList(32), plain = new InstanceList(32), local = mat4();
const LOOK = {
  table: { color: '#2A3650', pattern: 'sum' }, slab: { color: '#3C4A66', gloss: 0.4 }, back: { color: '#E9EDF5', castShadow: false }, side: { color: '#DDE3EE', castShadow: false, after: true },
  ok: { color: '#3FBF7F', castShadow: false, after: true }, miss: { color: '#8FA9D6', castShadow: false, after: true }, extra: { color: '#E5575C', castShadow: false, after: true },
} satisfies Record<string, DrawOptions>;
const CUBES = LEVEL_COLORS.map((color) => ({ color, gloss: 0.55, shininess: 40, reflect: 0.08 }));
const top = { color: '#5A6B8C', gloss: 0.5, shininess: 60, mirror: 0, castShadow: false }, footLook = { color: '#A9C4F2', mirror: 0, castShadow: false }, plainLook = { color: '#465675', mirror: 0, castShadow: false }, cursorLook = { color: '#FFFFFF', alpha: 1, emissive: true, castShadow: false };

const mark = (want: boolean, have: boolean, x: number, y: number, z: number, sx: number, sz: number): void => { if (want || have) tiles[want && have ? 'ok' : want ? 'miss' : 'extra'].add(x, y, z, 0, 0, 0, sx, 0.92, sz); };

export function drawStudio(r: Renderer3D, m: Meshes, o: Studio): void {
  const { size, max, heights, mine, goal, motion } = o, off = (size - 1) / 2;
  for (const l of levels) l.clear();
  tiles.ok.clear(); tiles.miss.clear(); tiles.extra.clear(); foot.clear(); plain.clear();
  for (let i = 0; i < heights.length; i++) {
    const h = heights[i]!, x = (i % size) - off, z = Math.floor(i / size) - off;
    for (let y = 0; y < h; y++) { const t = y === h - 1 ? motion.t(`pad${i}`) : 1, k = 1 - t, drop = t < 0.7 ? (1 - (t / 0.7) ** 2) * 3 : Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.12 * k * 3; levels[y % LEVEL_COLORS.length]!.add(x, y + 0.5 + drop, z); }
    (goal.top[i] ? foot : plain).add(x, 0.012, z, 0, 0, 0, 0.92, 0.02, 0.92);
  }
  const wall = size / 2 + 1.1, backZ = Math.cos(o.yaw) >= 0 ? -wall : wall, sideX = Math.sin(o.yaw) >= 0 ? -wall : wall, span = size + 2.2, high = max + 1;
  for (let a = 0; a < size; a++) for (let y = 0; y < max; y++) { mark(goal.front[a]! > y, mine.front[a]! > y, a - off, y + 0.5, backZ - Math.sign(backZ) * 0.08, 0.92, 0.03); mark(goal.side[a]! > y, mine.side[a]! > y, sideX - Math.sign(sideX) * 0.08, y + 0.5, a - off, 0.03, 0.92); }
  top.mirror = plainLook.mirror = o.low ? 0 : 0.35; footLook.mirror = o.low ? 0 : 0.2; cursorLook.alpha = 0.4 + 0.2 * Math.sin(o.time * 5);
  r.renderScene(cam(size, o.yaw), o.aspect, o.low ? {} : { shadows: { center: [0, 1, 0], radius: size * 1.15 + 1.5, size: 2048 }, mirrorY: 0 }, () => {
    r.draw(m.plane, place(local, 0, -0.62, 0, 0, 0, 0, 90, 1, 90), LOOK.table);
    r.draw(m.slab, place(local, 0, -0.32, 0, 0, 0, 0, span + 0.3, 0.6, span + 0.3), LOOK.slab);
    r.draw(m.plane, place(local, 0, 0, 0, 0, 0, 0, span + 0.3, 1, span + 0.3), top);
    r.drawInstanced(m.slab, foot, footLook); r.drawInstanced(m.slab, plain, plainLook);
    r.draw(m.slab, place(local, 0, high / 2, backZ, 0, 0, 0, span, high, 0.1), LOOK.back); r.draw(m.slab, place(local, sideX, high / 2, 0, 0, 0, 0, 0.1, high, span), LOOK.side);
    r.drawInstanced(m.slab, tiles.ok, LOOK.ok); r.drawInstanced(m.slab, tiles.miss, LOOK.miss); r.drawInstanced(m.slab, tiles.extra, LOOK.extra);
    if (o.cursor >= 0) r.draw(m.slab, place(local, (o.cursor % size) - off, heights[o.cursor]! + 0.03, Math.floor(o.cursor / size) - off, 0, 0, 0, 1.02, 0.04, 1.02), cursorLook);
    for (let k = 0; k < levels.length; k++) r.drawInstanced(m.cube, levels[k]!, CUBES[k]!);
  });
}
