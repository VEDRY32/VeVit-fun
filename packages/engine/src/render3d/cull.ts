/**
 * Ořez podle záběru. Roviny se berou z matice právě kresleného průchodu
 * (kamera, světlo, zrcadlo), takže se zahodí jen to, co by grafika stejně
 * ořízla. Objekt mimo záběr kamery proto dál vrhá stín i odraz do záběru.
 */

import type { Mat4 } from './math3d.js';

/** Kvádr kolem sítě: střed a poloviční rozměry. */
export type Bounds = Float64Array;

/** Nejvýš sedm rovin po čtyřech číslech: šest stěn záběru a vodní hladina. */
export const createPlanes = (): Float64Array => new Float64Array(28);

/** Rezerva ve světových jednotkách na zaokrouhlení mezi procesorem a grafikou. */
const SLACK = 0.01;

export function geometryBounds(positions: Float32Array): Bounds {
  const out = new Float64Array(6);
  for (let a = 0; a < 3; a++) {
    let min = Infinity, max = -Infinity;
    for (let i = a; i < positions.length; i += 3) { const v = positions[i]!; if (v < min) min = v; if (v > max) max = v; }
    if (min <= max) { out[a] = (min + max) / 2; out[a + 3] = (max - min) / 2; }
  }
  return out;
}

/** Šest rovin záběru z matice view × projection; kladná strana je uvnitř. */
export function frustumPlanes(out: Float64Array, m: Mat4): void {
  for (let i = 0; i < 6; i++) {
    const row = i >> 1, sign = i & 1 ? -1 : 1, o = i * 4;
    const x = m[3]! + sign * m[row]!, y = m[7]! + sign * m[4 + row]!, z = m[11]! + sign * m[8 + row]!;
    const length = Math.sqrt(x * x + y * y + z * z) || 1;
    out[o] = x / length; out[o + 1] = y / length; out[o + 2] = z / length;
    out[o + 3] = (m[15]! + sign * m[12 + row]!) / length;
  }
}

/** Leží kvádr sítě s maticí na pozici `o` celý za některou z rovin? */
export function isOutside(planes: Float64Array, count: number, b: Bounds, m: Float32Array, o: number): boolean {
  const bx = b[0]!, by = b[1]!, bz = b[2]!, hx = b[3]!, hy = b[4]!, hz = b[5]!;
  const m0 = m[o]!, m1 = m[o + 1]!, m2 = m[o + 2]!, m4 = m[o + 4]!, m5 = m[o + 5]!, m6 = m[o + 6]!, m8 = m[o + 8]!, m9 = m[o + 9]!, m10 = m[o + 10]!;
  const cx = m0 * bx + m4 * by + m8 * bz + m[o + 12]!, cy = m1 * bx + m5 * by + m9 * bz + m[o + 13]!, cz = m2 * bx + m6 * by + m10 * bz + m[o + 14]!;
  for (let i = 0; i < count * 4; i += 4) {
    const x = planes[i]!, y = planes[i + 1]!, z = planes[i + 2]!;
    // Kam až kvádr dosáhne ve směru normály; platí i pro natočené a zešikmené matice.
    const reach = Math.abs(x * m0 + y * m1 + z * m2) * hx + Math.abs(x * m4 + y * m5 + z * m6) * hy + Math.abs(x * m8 + y * m9 + z * m10) * hz;
    if (x * cx + y * cy + z * cz + planes[i + 3]! + reach < -SLACK) return true;
  }
  return false;
}

/** Hloubka vzdálenějšího konce kvádru před kamerou, `view` je matice view × projection. */
export function farDepth(view: Mat4, b: Bounds, m: Float32Array, o: number): number {
  const x = view[3]!, y = view[7]!, z = view[11]!;
  const a0 = x * m[o]! + y * m[o + 1]! + z * m[o + 2]!, a1 = x * m[o + 4]! + y * m[o + 5]! + z * m[o + 6]!, a2 = x * m[o + 8]! + y * m[o + 9]! + z * m[o + 10]!;
  return a0 * b[0]! + a1 * b[1]! + a2 * b[2]! + x * m[o + 12]! + y * m[o + 13]! + z * m[o + 14]! + view[15]!
    + Math.abs(a0) * b[3]! + Math.abs(a1) * b[4]! + Math.abs(a2) * b[5]!;
}
