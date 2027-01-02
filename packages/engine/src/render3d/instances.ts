/**
 * Seznam matic pro `drawInstanced`, který se používá každý snímek znovu.
 * `clear()` nechá paměť být, takže za běhu nevznikají žádná pole.
 */

import { mat4, multiplyAt, placeAt, type Mat4 } from './math3d.js';

const local = mat4();

export class InstanceList {
  data: Float32Array;
  count = 0;

  constructor(capacity = 16) { this.data = new Float32Array(capacity * 16); }

  clear(): this { this.count = 0; return this; }

  private slot(): number {
    if ((this.count + 1) * 16 > this.data.length) { const wider = new Float32Array(this.data.length * 2); wider.set(this.data); this.data = wider; }
    return this.count++ * 16;
  }

  /** Posun, otočení (jako `compose`) a měřítko; jedno číslo měřítka platí pro všechny osy. */
  add(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): void {
    const o = this.slot();
    placeAt(this.data, o, x, y, z, rx, ry, rz, sx, sy, sz);
  }

  /** Totéž uvnitř rodičovské matice: `parent` × místní. */
  addIn(parent: Mat4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): void {
    const o = this.slot();
    placeAt(local, 0, x, y, z, rx, ry, rz, sx, sy, sz);
    multiplyAt(this.data, o, parent, local);
  }

  /** Hotové matice za sebou (n × 16 čísel). */
  addAll(models: ArrayLike<number>): void {
    for (let i = 0; i + 16 <= models.length; i += 16) { const o = this.slot(); for (let q = 0; q < 16; q++) this.data[o + q] = models[i + q]!; }
  }

  addMatrix(m: Mat4): void { const o = this.slot(); for (let i = 0; i < 16; i++) this.data[o + i] = m[i]!; }
}
