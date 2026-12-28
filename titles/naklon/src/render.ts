/** 3D scéna Náklonu: dřevěná deska v rámu, vyřezané díry, ocelová kulička a pracovní stůl pod nimi. */

import {
  axisRotation, box, compose, cone, cylinder, glowDisc, globe, mat4, merge, multiply, rgb, sphere, triangles,
  type Geometry, type Mat4, type Mesh, type Renderer3D, type Vec3,
} from '@vevit-games/engine';
import { BALL_R, type NaklonGame } from '@vevit-games/rules/naklon';

export interface Meshes { floor: Mesh; hole: Mesh; wall: Mesh; ball: Mesh; cup: Mesh; gem: Mesh; arrow: Mesh; glow: Mesh; cube: Mesh; flag: Mesh; spark: Mesh }
const HOLE_R = 0.42;

/** Dlaždice s kulatým otvorem: horní plocha s výřezem a stěna díry dolů. */
function holeTile(): Geometry {
  const tris: [Vec3, Vec3, Vec3][] = [], n = 32, edge = (a: number): Vec3 => { const c = Math.cos(a), s = Math.sin(a), k = 0.5 / Math.max(Math.abs(c), Math.abs(s)); return [c * k, 0, s * k]; }, rim = (a: number, y = 0): Vec3 => [Math.cos(a) * HOLE_R, y, Math.sin(a) * HOLE_R];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, b = ((i + 1) / n) * Math.PI * 2; tris.push([rim(a), edge(b), edge(a)], [rim(a), rim(b), edge(b)], [rim(a), rim(a, -0.5), rim(b, -0.5)], [rim(a), rim(b, -0.5), rim(b)]); }
  return triangles(tris, false);
}

export function createMeshes(r: Renderer3D): Meshes {
  const steel = rgb('#DCE3EC'), band = rgb('#55606F');
  return {
    floor: r.createMesh(box(1, 0.2, 1)), hole: r.createMesh(holeTile()), wall: r.createMesh(box(1, 0.55, 1)),
    // Tmavší pruh a dva póly, ať je vidět valení.
    ball: r.createMesh(globe(BALL_R, 28, 18, (i, j) => (j === 8 || j === 9 || j < 2 || j > 15 ? band : i % 14 === 0 ? band : steel))),
    cup: r.createMesh(merge([{ geometry: cylinder(0.43, 0.02, 28), color: rgb('#22C55E') }, { geometry: cylinder(0.34, 0.03, 28), color: rgb('#0B2F1B') }])),
    gem: r.createMesh(merge([{ geometry: cone(0.17, 0.17, 6), offset: [0, 0.085, 0] }, { geometry: cylinder(0.02, 0.2, 6, 0.17), offset: [0, -0.1, 0] }])),
    arrow: r.createMesh(triangles([[[-0.3, 0, 0.2], [0, 0, -0.12], [0, 0, -0.32]], [[-0.3, 0, 0.2], [0, 0, 0.0], [0, 0, -0.12]], [[0.3, 0, 0.2], [0, 0, -0.32], [0, 0, -0.12]], [[0.3, 0, 0.2], [0, 0, -0.12], [0, 0, 0.0]]])),
    glow: r.createMesh(glowDisc(0.5, 24)), cube: r.createMesh(box(1, 1, 1)), spark: r.createMesh(sphere(0.5, 1)),
    flag: r.createMesh(merge([{ geometry: cylinder(0.025, 1.1, 8), offset: [0, 0.55, 0], color: rgb('#E5E7EB') }, { geometry: box(0.42, 0.24, 0.02), offset: [0.22, 0.95, 0], color: rgb('#EF4444') }])),
  };
}

export function prepare(r: Renderer3D): void { r.setBackground('#1A1512'); r.setLight([-0.5, -1, -0.42], 1); r.setFog(26, 60); r.setSky({ zenith: '#C9D6E8', horizon: '#6B5B4C', ground: '#2A211B' }); }

/** Natočení kuličky: skládá se ze skutečně ujetých kousků, ne z polohy. */
export function rollBall(turn: Mat4, dx: number, dy: number): void { const d = Math.hypot(dx, dy); if (d < 1e-5) return; multiply(turn, axisRotation(mat4(), [dy / d, 0, -dx / d], d / BALL_R), turn); }

export interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; age: number; color: string }
export interface Frame { ball: { x: number; y: number; z: number }; tiltX: number; tiltY: number; turn: Mat4; time: number; ghost: { x: number; y: number } | null; sparks: readonly Spark[]; eye: Vec3; aspect: number; lowQuality: boolean }

export function cameraEye(game: NaklonGame): Vec3 { const size = Math.max(game.state.width, game.state.height * 1.4); return [0, size * 0.94, size * 0.6]; }

export function drawScene(r: Renderer3D, m: Meshes, game: NaklonGame, f: Frame): void {
  const s = game.state, t = f.time, ox = -s.width / 2, oz = -s.height / 2, board = compose(mat4(), [0, 0, 0], [f.tiltY, 0, -f.tiltX]), local = mat4();
  const at = (p: Vec3, rot: Vec3 = [0, 0, 0], k: number | Vec3 = 1): Mat4 => multiply(mat4(), board, compose(local, p, rot, k));
  const list: Record<'floor' | 'hole' | 'wall', number[]> = { floor: [], hole: [], wall: [] };
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) { const c = s.rows[y]![x]!, p: Vec3 = [ox + x + 0.5, 0, oz + y + 0.5]; if (c === '#') list.wall.push(...at([p[0], 0.175, p[2]])); else if (c === ' ') list.hole.push(...at(p)); else list.floor.push(...at([p[0], -0.1, p[2]])); }
  const F = (a: number[]): Float32Array => new Float32Array(a), span = Math.max(s.width, s.height);
  r.renderScene({ eye: f.eye, target: [0, 0, 0.5], fov: 50 }, f.aspect, f.lowQuality ? {} : { shadows: { center: [0, 0, 0], radius: span * 0.72, size: 2048 } }, () => {
    // Stůl pod deskou.
    r.draw(m.cube, compose(local, [0, -2.4, 0], [0, 0, 0], [60, 0.4, 44]), { color: '#6E4A30', pattern: 'drevo', gloss: 0.25, shininess: 20 });
    r.draw(m.cube, compose(local, [0, -1.75, 0], [0, 0, 0], [1.4, 1.1, 1.4]), { color: '#8A6239', pattern: 'drevo' });
    r.drawInstanced(m.floor, F(list.floor), { color: '#D9AE74', pattern: 'drevo', gloss: 0.35, shininess: 30 }); r.drawInstanced(m.hole, F(list.hole), { color: '#CFA268' });
    r.drawInstanced(m.wall, F(list.wall), { color: '#8E5530', pattern: 'drevo', gloss: 0.4, shininess: 30 });
    r.draw(m.cube, at([0, -0.62, 0], [0, 0, 0], [s.width, 0.3, s.height]), { color: '#241811' });
    for (const [x, z, w, d] of [[0, s.height / 2 + 0.12, s.width + 0.48, 0.24], [0, -s.height / 2 - 0.12, s.width + 0.48, 0.24], [s.width / 2 + 0.12, 0, 0.24, s.height], [-s.width / 2 - 0.12, 0, 0.24, s.height]] as const) r.draw(m.cube, at([x, -0.12, z], [0, 0, 0], [w, 1.3, d]), { color: '#5C3620', pattern: 'drevo', gloss: 0.5, shininess: 40 });
    for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) {
      const c = s.rows[y]![x]!, px = ox + x + 0.5, pz = oz + y + 0.5;
      if (c === 'o') { r.draw(m.cup, at([px, 0.012, pz]), { castShadow: false }); r.draw(m.glow, at([px, 0.05, pz], [0, 0, 0], 1.7 + 0.15 * Math.sin(t * 3)), { color: '#1E7A42', additive: true, emissive: true }); r.draw(m.flag, at([px + 0.36, 0, pz - 0.36], [0, Math.sin(t * 2) * 0.12, 0]), {}); }
      else if ('<>^v'.includes(c)) { const turn = { '>': -Math.PI / 2, '<': Math.PI / 2, '^': 0, v: Math.PI }[c as '>' | '<' | '^' | 'v']; r.draw(m.floor, at([px, -0.094, pz]), { color: '#A9CBD0', pattern: 'kov', castShadow: false }); for (const k of [0, 0.5]) { const p = (t * 1.6 + k) % 1, dx = c === '>' ? p - 0.5 : c === '<' ? 0.5 - p : 0, dz = c === 'v' ? p - 0.5 : c === '^' ? 0.5 - p : 0; r.draw(m.arrow, at([px + dx * 0.7, 0.025, pz + dz * 0.7], [0, turn, 0], 0.75), { color: '#0EA5B7', emissive: true, alpha: Math.sin(p * Math.PI) }); } }
      if (s.gems.has(y * s.width + x)) { r.draw(m.gem, at([px, 0.36 + Math.sin(t * 3 + x) * 0.05, pz], [0, t * 1.8, 0]), { color: '#FFC83D', gloss: 1, shininess: 60, reflect: 0.35 }); r.draw(m.glow, at([px, 0.03, pz], [0, 0, 0], 0.9), { color: '#6B4A08', additive: true, emissive: true }); }
    }
    const b = f.ball, ball = at([ox + b.x, BALL_R + b.z, oz + b.y]); r.draw(m.ball, multiply(mat4(), ball, f.turn), { gloss: 1, shininess: 70, reflect: 0.45 });
    if (b.z > -0.05) r.draw(m.glow, at([ox + b.x, 0.014, oz + b.y], [0, 0, 0], BALL_R * 2.2), { color: '#000000', alpha: 0.4, emissive: true });
    if (f.ghost) r.draw(m.ball, at([ox + f.ghost.x, BALL_R, oz + f.ghost.y]), { color: '#38BDF8', alpha: 0.32, emissive: true, castShadow: false });
    for (const q of f.sparks) r.draw(m.spark, at([ox + q.x, q.z, oz + q.y], [0, 0, 0], 0.13 * (1 - q.age)), { color: q.color, emissive: true, castShadow: false });
  });
}
