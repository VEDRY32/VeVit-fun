/**
 * Minimální 3D matematika pro renderer. Jen float a jen pro kreslení —
 * herní logika si počítá vlastní (u hodnocených her fixed-point, D-010).
 *
 * Matice jsou 4×4 v pořadí sloupců (column-major), jak je chce WebGL.
 */

export type Vec3 = [number, number, number];
export type Mat4 = Float32Array;

export const mat4 = (): Mat4 => {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
};

const product = new Float32Array(16);

export const multiply = (out: Mat4, a: Mat4, b: Mat4): Mat4 => multiplyAt(out, 0, a, b);

/** `out[o…]` = a × b; `out` smí být i jeden z činitelů. */
export function multiplyAt(out: Float32Array, o: number, a: Mat4, b: Mat4): Float32Array {
  const r = product;
  for (let c = 0; c < 4; c++) {
    for (let rI = 0; rI < 4; rI++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + rI]! * b[c * 4 + k]!;
      r[c * 4 + rI] = s;
    }
  }
  out.set(r, o);
  return out;
}

export function perspective(out: Mat4, fovY: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovY / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

/** Rovnoběžné promítání (pohled světla pro stíny); `near` a `far` jsou vzdálenosti před kamerou. */
export function orthographic(out: Mat4, left: number, right: number, bottom: number, top: number, near: number, far: number): Mat4 {
  out.fill(0);
  out[0] = 2 / (right - left);
  out[5] = 2 / (top - bottom);
  out[10] = -2 / (far - near);
  out[12] = -(right + left) / (right - left);
  out[13] = -(top + bottom) / (top - bottom);
  out[14] = -(far + near) / (far - near);
  out[15] = 1;
  return out;
}

export function lookAt(out: Mat4, eye: Vec3, target: Vec3, up: Vec3 = [0, 1, 0]): Mat4 {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

/** Model matice z posunu, rotací (Eulerovy úhly Y→X→Z) a měřítka. */
export function compose(
  out: Mat4,
  pos: Vec3,
  rot?: Vec3,
  scale: Vec3 | number = 1,
): Mat4 {
  const one = typeof scale === 'number';
  return placeAt(out, 0, pos[0], pos[1], pos[2], rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0, one ? scale : scale[0], one ? scale : scale[1], one ? scale : scale[2]);
}

/** Totéž co `compose`, jen z čísel, aby v kreslicí smyčce nevznikala pole. */
export const place = (out: Mat4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): Mat4 => placeAt(out, 0, x, y, z, rx, ry, rz, sx, sy, sz);

export function placeAt(out: Float32Array, o: number, x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number, sz: number): Float32Array {
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);
  // R = Ry * Rx * Rz
  const m00 = cy * cz + syr * sxr * szr, m01 = -cy * szr + syr * sxr * cz, m02 = syr * cx;
  const m10 = cx * szr, m11 = cx * cz, m12 = -sxr;
  const m20 = -syr * cz + cy * sxr * szr, m21 = syr * szr + cy * sxr * cz, m22 = cy * cx;
  out[o] = m00 * sx; out[o + 1] = m10 * sx; out[o + 2] = m20 * sx; out[o + 3] = 0;
  out[o + 4] = m01 * sy; out[o + 5] = m11 * sy; out[o + 6] = m21 * sy; out[o + 7] = 0;
  out[o + 8] = m02 * sz; out[o + 9] = m12 * sz; out[o + 10] = m22 * sz; out[o + 11] = 0;
  out[o + 12] = x; out[o + 13] = y; out[o + 14] = z; out[o + 15] = 1;
  return out;
}

/** Rotace kolem libovolné osy (pro otáčení vrstev kostky). */
export function axisRotation(out: Mat4, axis: Vec3, angle: number): Mat4 {
  const [x, y, z] = axis;
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  out[0] = t * x * x + c; out[1] = t * x * y + s * z; out[2] = t * x * z - s * y; out[3] = 0;
  out[4] = t * x * y - s * z; out[5] = t * y * y + c; out[6] = t * y * z + s * x; out[7] = 0;
  out[8] = t * x * z + s * y; out[9] = t * y * z - s * x; out[10] = t * z * z + c; out[11] = 0;
  out[12] = 0; out[13] = 0; out[14] = 0; out[15] = 1;
  return out;
}

/** Promítne bod světa do souřadnic plátna (0..width, 0..height); `null` za kamerou. */
export function project(viewProj: Mat4, p: Vec3, width: number, height: number): { x: number; y: number; depth: number } | null {
  const x = viewProj[0]! * p[0] + viewProj[4]! * p[1] + viewProj[8]! * p[2] + viewProj[12]!;
  const y = viewProj[1]! * p[0] + viewProj[5]! * p[1] + viewProj[9]! * p[2] + viewProj[13]!;
  const z = viewProj[2]! * p[0] + viewProj[6]! * p[1] + viewProj[10]! * p[2] + viewProj[14]!;
  const w = viewProj[3]! * p[0] + viewProj[7]! * p[1] + viewProj[11]! * p[2] + viewProj[15]!;
  if (w <= 0.0001) return null;
  return { x: (x / w * 0.5 + 0.5) * width, y: (1 - (y / w * 0.5 + 0.5)) * height, depth: z / w };
}

export function invert(out: Mat4, m: Mat4): Mat4 | null {
  const a = m;
  const b00 = a[0]! * a[5]! - a[1]! * a[4]!, b01 = a[0]! * a[6]! - a[2]! * a[4]!;
  const b02 = a[0]! * a[7]! - a[3]! * a[4]!, b03 = a[1]! * a[6]! - a[2]! * a[5]!;
  const b04 = a[1]! * a[7]! - a[3]! * a[5]!, b05 = a[2]! * a[7]! - a[3]! * a[6]!;
  const b06 = a[8]! * a[13]! - a[9]! * a[12]!, b07 = a[8]! * a[14]! - a[10]! * a[12]!;
  const b08 = a[8]! * a[15]! - a[11]! * a[12]!, b09 = a[9]! * a[14]! - a[10]! * a[13]!;
  const b10 = a[9]! * a[15]! - a[11]! * a[13]!, b11 = a[10]! * a[15]! - a[11]! * a[14]!;
  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (!det) return null;
  det = 1 / det;
  const r = product;
  r[0] = (a[5]! * b11 - a[6]! * b10 + a[7]! * b09) * det;
  r[1] = (a[2]! * b10 - a[1]! * b11 - a[3]! * b09) * det;
  r[2] = (a[13]! * b05 - a[14]! * b04 + a[15]! * b03) * det;
  r[3] = (a[10]! * b04 - a[9]! * b05 - a[11]! * b03) * det;
  r[4] = (a[6]! * b08 - a[4]! * b11 - a[7]! * b07) * det;
  r[5] = (a[0]! * b11 - a[2]! * b08 + a[3]! * b07) * det;
  r[6] = (a[14]! * b02 - a[12]! * b05 - a[15]! * b01) * det;
  r[7] = (a[8]! * b05 - a[10]! * b02 + a[11]! * b01) * det;
  r[8] = (a[4]! * b10 - a[5]! * b08 + a[7]! * b06) * det;
  r[9] = (a[1]! * b08 - a[0]! * b10 - a[3]! * b06) * det;
  r[10] = (a[12]! * b04 - a[13]! * b02 + a[15]! * b00) * det;
  r[11] = (a[9]! * b02 - a[8]! * b04 - a[11]! * b00) * det;
  r[12] = (a[5]! * b07 - a[4]! * b09 - a[6]! * b06) * det;
  r[13] = (a[0]! * b09 - a[1]! * b07 + a[2]! * b06) * det;
  r[14] = (a[13]! * b01 - a[12]! * b03 - a[14]! * b00) * det;
  r[15] = (a[8]! * b03 - a[9]! * b01 + a[10]! * b00) * det;
  out.set(r);
  return out;
}

/** Paprsek z kamery skrz bod plátna (pro výběr myší). */
export function screenRay(viewProj: Mat4, sx: number, sy: number, width: number, height: number): { origin: Vec3; dir: Vec3 } | null {
  const inv = invert(mat4(), viewProj);
  if (!inv) return null;
  const nx = (sx / width) * 2 - 1;
  const ny = 1 - (sy / height) * 2;
  const unproject = (z: number): Vec3 => {
    const x = inv[0]! * nx + inv[4]! * ny + inv[8]! * z + inv[12]!;
    const y = inv[1]! * nx + inv[5]! * ny + inv[9]! * z + inv[13]!;
    const zz = inv[2]! * nx + inv[6]! * ny + inv[10]! * z + inv[14]!;
    const w = inv[3]! * nx + inv[7]! * ny + inv[11]! * z + inv[15]!;
    return [x / w, y / w, zz / w];
  };
  const a = unproject(-1);
  const b = unproject(1);
  const d: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d) || 1;
  return { origin: a, dir: [d[0] / len, d[1] / len, d[2] / len] };
}

/** Hex barva → [r, g, b] v 0..1. */
export function rgb(hex: string): Vec3 {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
