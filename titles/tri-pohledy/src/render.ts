/** 3D ateliér Tří pohledů: kostky na zrcadlové podložce a výkresy promítnuté na stěny. */

import { box, compose, mat4, merge, plane, rgb, type Geometry, type Mesh, type Motion, type Renderer3D, type Vec3 } from '@vevit-games/engine';
import type { Views } from '@vevit-games/rules/tri-pohledy';

export const LEVEL_COLORS = ['#5B9DF5', '#34C98E', '#F5B93A', '#F0696C', '#9C82EE', '#EC6FB0'];
export interface Meshes { cube: Mesh; slab: Mesh; plane: Mesh }

/** Kostka se zkosenou hranou: dvě o kousek menší v sobě dají měkký obrys. */
function softCube(): Geometry { const k = 0.045, one = rgb('#FFFFFF'), dim = rgb('#D8DCE4'); return merge([{ geometry: box(0.97, 0.97 - k * 2, 0.97 - k * 2), color: dim }, { geometry: box(0.97 - k * 2, 0.97, 0.97 - k * 2), color: one }, { geometry: box(0.97 - k * 2, 0.97 - k * 2, 0.97), color: dim }]); }

export function createMeshes(r: Renderer3D): Meshes { return { cube: r.createMesh(softCube()), slab: r.createMesh(box(1, 1, 1)), plane: r.createMesh(plane(1, 1)) }; }
export function prepare(r: Renderer3D): void { r.setBackground('#1B2436'); r.setLight([-0.45, -1, -0.4], 1); r.setFog(40, 110); r.setSky({ zenith: '#DCE8FF', horizon: '#6F83A8', ground: '#252E42' }); }

export const cam = (size: number, yaw: number): { eye: Vec3; target: Vec3; fov: number } => { const d = size * 1.95 + 3.4; return { eye: [Math.sin(yaw) * d, size * 1.2 + 2.2, Math.cos(yaw) * d], target: [0, size * 0.3, 0], fov: 42 }; };

export interface Studio { size: number; max: number; heights: readonly number[]; mine: Views; goal: Views; yaw: number; aspect: number; motion: Motion; cursor: number; time: number; low: boolean }

export function drawStudio(r: Renderer3D, m: Meshes, o: Studio): void {
  const { size, max, heights, mine, goal, motion } = o, off = (size - 1) / 2, local = mat4(), levels: number[][] = LEVEL_COLORS.map(() => []);
  heights.forEach((h, i) => { const x = (i % size) - off, z = Math.floor(i / size) - off; for (let y = 0; y < h; y++) { const t = y === h - 1 ? motion.t(`pad${i}`) : 1, k = 1 - t, drop = t < 0.7 ? (1 - (t / 0.7) ** 2) * 3 : Math.sin(((t - 0.7) / 0.3) * Math.PI) * 0.12 * k * 3; levels[y % LEVEL_COLORS.length]!.push(...compose(local, [x, y + 0.5 + drop, z], [0, 0, 0], 1)); } });
  const wall = size / 2 + 1.1, backZ = Math.cos(o.yaw) >= 0 ? -wall : wall, sideX = Math.sin(o.yaw) >= 0 ? -wall : wall, span = size + 2.2, high = max + 1;
  const tiles = { ok: [] as number[], miss: [] as number[], extra: [] as number[] };
  const mark = (want: boolean, have: boolean, p: Vec3, s: Vec3): void => { if (!want && !have) return; tiles[want && have ? 'ok' : want ? 'miss' : 'extra'].push(...compose(local, p, [0, 0, 0], s)); };
  for (let a = 0; a < size; a++) for (let y = 0; y < max; y++) { mark(goal.front[a]! > y, mine.front[a]! > y, [a - off, y + 0.5, backZ - Math.sign(backZ) * 0.08], [0.92, 0.92, 0.03]); mark(goal.side[a]! > y, mine.side[a]! > y, [sideX - Math.sign(sideX) * 0.08, y + 0.5, a - off], [0.03, 0.92, 0.92]); }
  const foot: number[] = [], plain: number[] = []; heights.forEach((_, i) => (goal.top[i] ? foot : plain).push(...compose(local, [(i % size) - off, 0.012, Math.floor(i / size) - off], [0, 0, 0], [0.92, 0.02, 0.92])));
  r.renderScene(cam(size, o.yaw), o.aspect, o.low ? {} : { shadows: { center: [0, 1, 0], radius: size * 1.15 + 1.5, size: 2048 }, mirrorY: 0 }, () => {
    r.draw(m.plane, compose(local, [0, -0.62, 0], [0, 0, 0], [90, 1, 90]), { color: '#2A3650', pattern: 'sum' });
    r.draw(m.slab, compose(local, [0, -0.32, 0], [0, 0, 0], [span + 0.3, 0.6, span + 0.3]), { color: '#3C4A66', gloss: 0.4 });
    r.draw(m.plane, compose(local, [0, 0, 0], [0, 0, 0], [span + 0.3, 1, span + 0.3]), { color: '#5A6B8C', gloss: 0.5, shininess: 60, mirror: o.low ? 0 : 0.35, castShadow: false });
    if (foot.length) r.drawInstanced(m.slab, new Float32Array(foot), { color: '#A9C4F2', mirror: o.low ? 0 : 0.2, castShadow: false }); if (plain.length) r.drawInstanced(m.slab, new Float32Array(plain), { color: '#465675', mirror: o.low ? 0 : 0.35, castShadow: false });
    r.draw(m.slab, compose(local, [0, high / 2, backZ], [0, 0, 0], [span, high, 0.1]), { color: '#E9EDF5', castShadow: false }); r.draw(m.slab, compose(local, [sideX, high / 2, 0], [0, 0, 0], [0.1, high, span]), { color: '#DDE3EE', castShadow: false });
    for (const [k, color] of [['ok', '#3FBF7F'], ['miss', '#8FA9D6'], ['extra', '#E5575C']] as const) if (tiles[k].length) r.drawInstanced(m.slab, new Float32Array(tiles[k]), { color, castShadow: false });
    if (o.cursor >= 0) { const top = heights[o.cursor]!; r.draw(m.slab, compose(local, [(o.cursor % size) - off, top + 0.03, Math.floor(o.cursor / size) - off], [0, 0, 0], [1.02, 0.04, 1.02]), { color: '#FFFFFF', alpha: 0.4 + 0.2 * Math.sin(o.time * 5), emissive: true, castShadow: false }); }
    levels.forEach((list, k) => { if (list.length) r.drawInstanced(m.cube, new Float32Array(list), { color: LEVEL_COLORS[k]!, gloss: 0.55, shininess: 40, reflect: 0.08 }); });
  });
}
