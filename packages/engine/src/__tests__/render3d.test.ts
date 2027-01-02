import { describe, expect, it } from 'vitest';
import { createPlanes, frustumPlanes, geometryBounds, isOutside } from '../render3d/cull.js';
import { createMaterial, createQueue, type Material } from '../render3d/queue.js';
import { InstanceList } from '../render3d/instances.js';
import { box, sphere, type Geometry } from '../render3d/geometry.js';
import { axisRotation, compose, lookAt, mat4, multiply, orthographic, perspective, type Mat4, type Vec3 } from '../render3d/math3d.js';
import { createRng } from '../rng.js';

const camera = (eye: Vec3, target: Vec3): Mat4 => multiply(mat4(), perspective(mat4(), 1, 1.5, 0.1, 50), lookAt(mat4(), eye, target));
const culled = (view: Mat4, g: Geometry, model: Mat4): boolean => { const p = createPlanes(); frustumPlanes(p, view); return isOutside(p, 6, geometryBounds(g.positions), model, 0); };

/** Má některý trojúhelník všechny vrcholy uvnitř jedné a téže poloroviny? Když ne, může být vidět. */
function maybeVisible(view: Mat4, g: Geometry, model: Mat4): boolean {
  const m = multiply(mat4(), view, model), clip: number[][] = [];
  for (let i = 0; i < g.positions.length; i += 3) clip.push([0, 1, 2, 3].map((r) => m[r]! * g.positions[i]! + m[4 + r]! * g.positions[i + 1]! + m[8 + r]! * g.positions[i + 2]! + m[12 + r]!));
  return [0, 1, 2].every((a) => clip.some((c) => c[a]! <= c[3]!) && clip.some((c) => c[a]! >= -c[3]!));
}

describe('ořez podle záběru', () => {
  const view = camera([0, 0, 10], [0, 0, 0]);

  it('zahodí, co je celé mimo, a nechá, co do záběru zasahuje', () => {
    const at = (x: number, y: number, z: number): boolean => culled(view, box(1, 1, 1), compose(mat4(), [x, y, z]));
    expect(at(0, 0, 0)).toBe(false);
    expect(at(0, 0, 20)).toBe(true); // za kamerou
    expect(at(0, 0, -60)).toBe(true); // za koncem záběru
    expect(at(30, 0, 0)).toBe(true);
    expect(at(0, -30, 0)).toBe(true);
    const edge = Math.tan(0.5) * 1.5 * 10;
    expect(at(edge + 0.3, 0, 0)).toBe(false);
  });

  it('nikdy nezahodí síť, která může být vidět, ani zešikmenou', () => {
    const rng = createRng('orez');
    let thrown = 0;
    for (let i = 0; i < 4000; i++) {
      const g = i % 2 ? box(1, 0.2, 2) : sphere(0.5, 1);
      const around = (): number => rng.range(-14, 14);
      const stretched = compose(mat4(), [around(), around(), around()], [around(), around(), around()], [rng.range(0.1, 6), rng.range(0.1, 2), rng.range(0.1, 3)]);
      const model = multiply(mat4(), stretched, axisRotation(mat4(), [0.6, 0, 0.8], around()));
      const from = camera([around(), around(), around()], [0, 0, 0]);
      if (culled(from, g, model)) { thrown++; expect(maybeVisible(from, g, model)).toBe(false); }
    }
    expect(thrown).toBeGreaterThan(1000);
  });

  it('objekt mimo kameru zůstane v záběru světla', () => {
    const light = multiply(mat4(), orthographic(mat4(), -10, 10, -10, 10, 0, 40), lookAt(mat4(), [0, 20, 0.01], [0, 0, 0]));
    const behind = compose(mat4(), [0, 2, 9]);
    const near = camera([0, 2, 5], [0, 0, 0]);
    expect(culled(near, box(1, 1, 1), behind)).toBe(true);
    expect(culled(light, box(1, 1, 1), behind)).toBe(false);
  });
});

describe('fronta kreslení', () => {
  interface Call { mesh: string; material: Material; z: number[] }
  const mesh = (name: string) => ({ name, bounds: geometryBounds(box(1, 1, 1).positions) });
  const setup = () => {
    const calls: Call[] = [];
    const queue = createQueue<ReturnType<typeof mesh>>((m, material, models, count) => calls.push({ mesh: m.name, material: { ...material }, z: Array.from({ length: count }, (_, i) => models[i * 16 + 14]!) }));
    const put = (m: ReturnType<typeof mesh>, z: number, o: Partial<Material> = {}): void => queue.add(m, { ...createMaterial(), ...o }, compose(mat4(), [0, 0, z]), 0);
    return { calls, queue, put };
  };
  const view = camera([0, 0, 10], [0, 0, 0]), a = mesh('a'), b = mesh('b');

  it('stejnou síť a materiál spojí a dávky seřadí odpředu', () => {
    const { calls, queue, put } = setup();
    queue.start(view, true);
    put(a, -5); put(b, 2); put(a, 1); put(a, -2); put(a, 0, { r: 0 });
    queue.flush();
    expect(calls.map((c) => [c.mesh, c.z])).toEqual([['b', [2]], ['a', [0]], ['a', [-5, 1, -2]]]);
  });

  it('`after` drží dávku hned za tou, na které leží', () => {
    const { calls, queue } = setup(), add = (m: ReturnType<typeof mesh>, z: number, r: number, after = false): void => queue.add(m, { ...createMaterial(), r }, compose(mat4(), [0, 0, z]), 0, after);
    queue.start(view, true);
    add(a, -5, 0); add(b, 5, 0, true); add(a, 5, 1, true); add(b, 0, 1); add(a, 3, 0.5);
    queue.flush();
    expect(calls.map((c) => [c.mesh, c.z])).toEqual([['a', [3]], ['b', [0]], ['a', [-5]], ['b', [5]], ['a', [5]]]);
  });

  it('průhledné objekty drží pořadí a nic se přes ně nepřesune', () => {
    const { calls, queue, put } = setup();
    queue.start(view, true);
    put(a, -5); put(b, -4, { alpha: 0.5 }); put(b, 3, { alpha: 0.5 }); put(b, 1, { additive: true }); put(a, 4); put(b, 0, { alpha: 0.5 });
    queue.flush();
    expect(calls.map((c) => [c.mesh, c.z])).toEqual([['a', [-5]], ['b', [-4, 3]], ['b', [1]], ['a', [4]], ['b', [0]]]);
  });

  it('bez pohledu nechá pořadí a ve stínech nehledí na materiál', () => {
    const { calls, queue, put } = setup();
    queue.start(null, false);
    put(a, -5, { r: 0 }); put(a, 2, { r: 1 }); put(b, 0);
    queue.flush();
    expect(calls.map((c) => [c.mesh, c.z])).toEqual([['a', [-5, 2]], ['b', [0]]]);
  });

  it('zvládne víc objektů, než má na začátku místa', () => {
    const { calls, queue, put } = setup();
    queue.start(view, true);
    for (let i = 0; i < 700; i++) put(a, -i);
    queue.flush();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.z).toEqual(Array.from({ length: 700 }, (_, i) => -i));
    queue.flush();
    expect(calls).toHaveLength(1);
  });
});

describe('seznam instancí', () => {
  it('dá stejné matice jako compose a multiply', () => {
    const list = new InstanceList(1), parent = compose(mat4(), [1, 2, 3], [0.3, 1, 0.2], 1.5);
    list.add(1, 2, 3, 0.4, 0.5, 0.6, 2, 3, 4); list.add(4, 5, 6, 0, 0, 0, 0.5); list.addIn(parent, 1, 0, 2, 0.1, 0, 0, 2); list.addMatrix(parent);
    expect(list.count).toBe(4);
    const expected = [compose(mat4(), [1, 2, 3], [0.4, 0.5, 0.6], [2, 3, 4]), compose(mat4(), [4, 5, 6], [0, 0, 0], 0.5), multiply(mat4(), parent, compose(mat4(), [1, 0, 2], [0.1, 0, 0], 2)), parent];
    expected.forEach((m, i) => expect([...list.data.subarray(i * 16, i * 16 + 16)]).toEqual([...m]));
    const before = list.data;
    expect(list.clear().count).toBe(0);
    list.add(0, 0, 0);
    expect(list.data).toBe(before);
  });
});
