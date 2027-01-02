/** 3D scéna Náklonu: dřevěná deska v rámu, vyřezané díry, ocelová kulička a pracovní stůl pod nimi. */

import {
  axisRotation, box, compose, cone, cylinder, glowDisc, globe, mat4, merge, multiply, rgb, sphere, triangles,
  InstanceList, place, type DrawOptions, type Geometry, type Mat4, type Mesh, type Renderer3D, type Vec3,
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

/** Seznamy a matice kreslicí smyčky, používají se každý snímek znovu. */
const list = { floor: new InstanceList(128), hole: new InstanceList(32), wall: new InstanceList(128) };
const board = mat4(), local = mat4(), spot = mat4(), rolled = mat4();
const TABLE = compose(mat4(), [0, -2.4, 0], [0, 0, 0], [60, 0.4, 44]), FOOT = compose(mat4(), [0, -1.75, 0], [0, 0, 0], [1.4, 1.1, 1.4]);
const SIDES = [-1, 1], PHASES = [0, 0.5], TURNS: Record<string, number> = { '>': -Math.PI / 2, '<': Math.PI / 2, '^': 0, v: Math.PI };
const arrowLook = { color: '#0EA5B7', emissive: true, alpha: 1 }, sparkLook = { color: '', emissive: true, castShadow: false };
const LOOK = {
  table: { color: '#6E4A30', pattern: 'drevo', gloss: 0.25, shininess: 20 }, foot: { color: '#8A6239', pattern: 'drevo' },
  floor: { color: '#D9AE74', pattern: 'drevo', gloss: 0.35, shininess: 30 }, hole: { color: '#CFA268' }, wall: { color: '#8E5530', pattern: 'drevo', gloss: 0.4, shininess: 30 },
  under: { color: '#241811' }, frame: { color: '#5C3620', pattern: 'drevo', gloss: 0.5, shininess: 40 },
  cup: { castShadow: false }, goal: { color: '#1E7A42', additive: true, emissive: true }, flag: {}, belt: { color: '#A9CBD0', pattern: 'kov', castShadow: false },
  gem: { color: '#FFC83D', gloss: 1, shininess: 60, reflect: 0.35 }, gemGlow: { color: '#6B4A08', additive: true, emissive: true },
  ball: { gloss: 1, shininess: 70, reflect: 0.45 }, under2: { color: '#000000', alpha: 0.4, emissive: true }, ghost: { color: '#38BDF8', alpha: 0.32, emissive: true, castShadow: false },
} satisfies Record<string, DrawOptions>;

/** Místo na nakloněné desce; vrací sdílenou matici, platí do dalšího volání. */
const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): Mat4 => multiply(spot, board, place(local, x, y, z, rx, ry, rz, sx, sy, sz));

export function drawScene(r: Renderer3D, m: Meshes, game: NaklonGame, f: Frame): void {
  const s = game.state, t = f.time, ox = -s.width / 2, oz = -s.height / 2, span = Math.max(s.width, s.height);
  place(board, 0, 0, 0, f.tiltY, 0, -f.tiltX);
  list.floor.clear(); list.hole.clear(); list.wall.clear();
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) { const c = s.rows[y]![x]!, px = ox + x + 0.5, pz = oz + y + 0.5; if (c === '#') list.wall.addIn(board, px, 0.175, pz); else if (c === ' ') list.hole.addIn(board, px, 0, pz); else list.floor.addIn(board, px, -0.1, pz); }
  r.renderScene({ eye: f.eye, target: [0, 0, 0.5], fov: 50 }, f.aspect, f.lowQuality ? {} : { shadows: { center: [0, 0, 0], radius: span * 0.72, size: 2048 } }, () => {
    // Stůl pod deskou.
    r.draw(m.cube, TABLE, LOOK.table);
    r.draw(m.cube, FOOT, LOOK.foot);
    r.drawInstanced(m.floor, list.floor, LOOK.floor); r.drawInstanced(m.hole, list.hole, LOOK.hole);
    r.drawInstanced(m.wall, list.wall, LOOK.wall);
    r.draw(m.cube, at(0, -0.62, 0, 0, 0, 0, s.width, 0.3, s.height), LOOK.under);
    for (const k of SIDES) r.draw(m.cube, at(0, -0.12, -k * (s.height / 2 + 0.12), 0, 0, 0, s.width + 0.48, 1.3, 0.24), LOOK.frame);
    for (const k of SIDES) r.draw(m.cube, at(-k * (s.width / 2 + 0.12), -0.12, 0, 0, 0, 0, 0.24, 1.3, s.height), LOOK.frame);
    for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) {
      const c = s.rows[y]![x]!, px = ox + x + 0.5, pz = oz + y + 0.5;
      if (c === 'o') { r.draw(m.cup, at(px, 0.012, pz), LOOK.cup); r.draw(m.glow, at(px, 0.05, pz, 0, 0, 0, 1.7 + 0.15 * Math.sin(t * 3)), LOOK.goal); r.draw(m.flag, at(px + 0.36, 0, pz - 0.36, 0, Math.sin(t * 2) * 0.12, 0), LOOK.flag); }
      else if (c in TURNS) {
        r.draw(m.floor, at(px, -0.094, pz), LOOK.belt);
        for (const k of PHASES) { const p = (t * 1.6 + k) % 1, dx = c === '>' ? p - 0.5 : c === '<' ? 0.5 - p : 0, dz = c === 'v' ? p - 0.5 : c === '^' ? 0.5 - p : 0; arrowLook.alpha = Math.sin(p * Math.PI); r.draw(m.arrow, at(px + dx * 0.7, 0.025, pz + dz * 0.7, 0, TURNS[c]!, 0, 0.75), arrowLook); }
      }
      if (s.gems.has(y * s.width + x)) { r.draw(m.gem, at(px, 0.36 + Math.sin(t * 3 + x) * 0.05, pz, 0, t * 1.8, 0), LOOK.gem); r.draw(m.glow, at(px, 0.03, pz, 0, 0, 0, 0.9), LOOK.gemGlow); }
    }
    const b = f.ball;
    r.draw(m.ball, multiply(rolled, at(ox + b.x, BALL_R + b.z, oz + b.y), f.turn), LOOK.ball);
    if (b.z > -0.05) r.draw(m.glow, at(ox + b.x, 0.014, oz + b.y, 0, 0, 0, BALL_R * 2.2), LOOK.under2);
    if (f.ghost) r.draw(m.ball, at(ox + f.ghost.x, BALL_R, oz + f.ghost.y), LOOK.ghost);
    for (const q of f.sparks) { sparkLook.color = q.color; r.draw(m.spark, at(ox + q.x, q.z, oz + q.y, 0, 0, 0, 0.13 * (1 - q.age)), sparkLook); }
  });
}
