import { describe, expect, it } from 'vitest';
import { compose, lookAt, mat4, multiply, perspective, project, screenRay } from '../render3d/math3d.js';
import { box, sphere, cylinder } from '../render3d/geometry.js';

describe('3D matematika', () => {
  it('bod před kamerou se promítne doprostřed', () => {
    const p = perspective(mat4(), Math.PI / 3, 1, 0.1, 100);
    const v = lookAt(mat4(), [0, 0, 10], [0, 0, 0]);
    const vp = multiply(mat4(), p, v);
    const s = project(vp, [0, 0, 0], 200, 100)!;
    expect(s.x).toBeCloseTo(100);
    expect(s.y).toBeCloseTo(50);
    expect(project(vp, [0, 0, 20], 200, 100)).toBeNull();
  });

  it('paprsek ze středu plátna míří na cíl kamery', () => {
    const p = perspective(mat4(), Math.PI / 3, 2, 0.1, 100);
    const v = lookAt(mat4(), [3, 4, 5], [0, 0, 0]);
    const ray = screenRay(multiply(mat4(), p, v), 100, 50, 200, 100)!;
    const len = Math.hypot(3, 4, 5);
    expect(ray.dir[0]).toBeCloseTo(-3 / len, 3);
    expect(ray.dir[1]).toBeCloseTo(-4 / len, 3);
  });

  it('compose bez rotace je posun a měřítko', () => {
    const m = compose(mat4(), [1, 2, 3], [0, 0, 0], 2);
    expect([m[0], m[5], m[10], m[12], m[13], m[14]]).toEqual([2, 2, 2, 1, 2, 3]);
  });

  it('rotace o 90° kolem y otočí osu x na −z', () => {
    const m = compose(mat4(), [0, 0, 0], [0, Math.PI / 2, 0]);
    // obraz jednotkového vektoru x je první sloupec
    expect(m[0]).toBeCloseTo(0);
    expect(m[2]).toBeCloseTo(-1);
  });

  it('sítě mají normály délky 1 a celé trojúhelníky', () => {
    for (const g of [box(1, 2, 3), sphere(1, 1), cylinder(0.5, 1, 8)]) {
      expect(g.positions.length % 9).toBe(0);
      for (let i = 0; i < g.normals.length; i += 3) {
        expect(Math.hypot(g.normals[i]!, g.normals[i + 1]!, g.normals[i + 2]!)).toBeCloseTo(1, 4);
      }
    }
  });

  it('stěny kvádru míří ven (pro ořez zadních stěn)', () => {
    const g = box(2, 2, 2);
    for (let i = 0; i < g.positions.length; i += 9) {
      const cx = (g.positions[i]! + g.positions[i + 3]! + g.positions[i + 6]!) / 3;
      const cy = (g.positions[i + 1]! + g.positions[i + 4]! + g.positions[i + 7]!) / 3;
      const cz = (g.positions[i + 2]! + g.positions[i + 5]! + g.positions[i + 8]!) / 3;
      expect(cx * g.normals[i]! + cy * g.normals[i + 1]! + cz * g.normals[i + 2]!).toBeGreaterThan(0);
    }
  });

  it('stěny koule a válce míří ven', () => {
    for (const g of [sphere(1, 1), cylinder(1, 1, 8)]) {
      for (let i = 0; i < g.positions.length; i += 9) {
        const cx = (g.positions[i]! + g.positions[i + 3]! + g.positions[i + 6]!) / 3;
        const cy = (g.positions[i + 1]! + g.positions[i + 4]! + g.positions[i + 7]!) / 3;
        const cz = (g.positions[i + 2]! + g.positions[i + 5]! + g.positions[i + 8]!) / 3;
        expect(cx * g.normals[i]! + cy * g.normals[i + 1]! + cz * g.normals[i + 2]!).toBeGreaterThan(-1e-6);
      }
    }
  });
});
