/**
 * Generátory low-poly sítí s plochým stínováním: každý trojúhelník má
 * vlastní vrcholy a normálu plochy, takže hrany zůstanou ostré.
 * Žádné modely zvenku — všechno vzniká kódem, stejně jako 2D grafika.
 */

import type { Vec3 } from './math3d.js';

export interface Geometry {
  positions: Float32Array;
  normals: Float32Array;
  /** Nepovinné barvy vrcholů (RGB); jinak se bere barva při kreslení. */
  colors?: Float32Array;
}

class Builder {
  p: number[] = [];
  n: number[] = [];
  c: number[] = [];
  colored = false;

  tri(a: Vec3, b: Vec3, c: Vec3, color?: Vec3): void {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    for (const v of [a, b, c]) {
      this.p.push(v[0], v[1], v[2]);
      this.n.push(nx, ny, nz);
      if (color) { this.colored = true; this.c.push(color[0], color[1], color[2]); } else this.c.push(1, 1, 1);
    }
  }

  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color?: Vec3): void {
    this.tri(a, b, c, color);
    this.tri(a, c, d, color);
  }

  build(): Geometry {
    const g: Geometry = { positions: new Float32Array(this.p), normals: new Float32Array(this.n) };
    if (this.colored) g.colors = new Float32Array(this.c);
    return g;
  }
}

/** Kvádr se středem v počátku. `faceColors` v pořadí +x, −x, +y, −y, +z, −z. */
export function box(w = 1, h = 1, d = 1, faceColors?: Vec3[]): Geometry {
  const x = w / 2, y = h / 2, z = d / 2;
  const b = new Builder();
  const fc = (i: number): Vec3 | undefined => faceColors?.[i];
  b.quad([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z], fc(0));
  b.quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z], fc(1));
  b.quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z], fc(2));
  b.quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z], fc(3));
  b.quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z], fc(4));
  b.quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z], fc(5));
  return b.build();
}

/** Válec podél osy y, střed v počátku. */
export function cylinder(radius = 0.5, height = 1, segments = 12, radiusTop = radius): Geometry {
  const b = new Builder();
  const h = height / 2;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    const p0: Vec3 = [Math.cos(a0) * radius, -h, Math.sin(a0) * radius];
    const p1: Vec3 = [Math.cos(a1) * radius, -h, Math.sin(a1) * radius];
    const q0: Vec3 = [Math.cos(a0) * radiusTop, h, Math.sin(a0) * radiusTop];
    const q1: Vec3 = [Math.cos(a1) * radiusTop, h, Math.sin(a1) * radiusTop];
    b.quad(p1, p0, q0, q1);
    if (radiusTop > 0) b.tri([0, h, 0], q1, q0);
    if (radius > 0) b.tri([0, -h, 0], p0, p1);
  }
  return b.build();
}

/** Kužel (válec s nulovým horním poloměrem). */
export const cone = (radius = 0.5, height = 1, segments = 12): Geometry => cylinder(radius, height, segments, 0);

/** Koule z dělené dvacetistěnu — low-poly vzhled už při 1 dělení. */
export function sphere(radius = 0.5, detail = 1): Geometry {
  const t = (1 + Math.sqrt(5)) / 2;
  let verts: Vec3[] = [
    [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t],
    [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
  ];
  let faces: Array<[number, number, number]> = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  const norm = (v: Vec3): Vec3 => { const l = Math.hypot(...v); return [v[0] / l, v[1] / l, v[2] / l]; };
  verts = verts.map(norm);
  for (let d = 0; d < detail; d++) {
    const next: typeof faces = [];
    const cache = new Map<string, number>();
    const mid = (a: number, b: number): number => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const hit = cache.get(key);
      if (hit != null) return hit;
      const va = verts[a]!, vb = verts[b]!;
      verts.push(norm([(va[0] + vb[0]) / 2, (va[1] + vb[1]) / 2, (va[2] + vb[2]) / 2]));
      cache.set(key, verts.length - 1);
      return verts.length - 1;
    };
    for (const [a, b, c] of faces) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  const b = new Builder();
  const s = (v: Vec3): Vec3 => [v[0] * radius, v[1] * radius, v[2] * radius];
  for (const [a, c, d] of faces) b.tri(s(verts[a]!), s(verts[c]!), s(verts[d]!));
  return b.build();
}

/**
 * Hladká koule z poledníků a rovnoběžek, normály po vrcholech. Barva podle
 * dílku, takže je na ní vidět, jak se valí.
 */
export function globe(radius: number, segments: number, rings: number, colorAt: (segment: number, ring: number) => Vec3): Geometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const point = (i: number, j: number): Vec3 => {
    const a = (i / segments) * Math.PI * 2;
    const b = (j / rings) * Math.PI;
    return [Math.cos(a) * Math.sin(b), Math.cos(b), Math.sin(a) * Math.sin(b)];
  };
  for (let j = 0; j < rings; j++) for (let i = 0; i < segments; i++) {
    const color = colorAt(i, j);
    const a = point(i, j), b = point(i + 1, j), c = point(i + 1, j + 1), d = point(i, j + 1);
    const corners = j === 0 ? [a, c, d] : j === rings - 1 ? [a, b, c] : [a, b, c, a, c, d];
    for (const v of corners) {
      positions.push(v[0] * radius, v[1] * radius, v[2] * radius);
      normals.push(...v);
      colors.push(...color);
    }
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), colors: new Float32Array(colors) };
}

/** Kruh se světlým středem a tmavým okrajem; při sčítání světla vypadá jako záře. */
export function glowDisc(radius = 0.5, segments = 24): Geometry {
  const g = disc(radius, segments);
  const colors = new Float32Array(g.positions.length);
  for (let i = 0; i < colors.length; i += 9) colors[i] = colors[i + 1] = colors[i + 2] = 1;
  return { ...g, colors };
}

/** Vodorovná rovina v rovině xz, normála nahoru. */
export function plane(w = 1, d = 1): Geometry {
  const b = new Builder();
  const x = w / 2, z = d / 2;
  b.quad([-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z]);
  return b.build();
}

/** Plochý kruh (např. stín pod objektem) v rovině xz. */
export function disc(radius = 0.5, segments = 16): Geometry {
  const b = new Builder();
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1) / segments) * Math.PI * 2;
    b.tri([0, 0, 0], [Math.cos(a1) * radius, 0, Math.sin(a1) * radius], [Math.cos(a0) * radius, 0, Math.sin(a0) * radius]);
  }
  return b.build();
}

/** Vytažení 2D obrysu (v rovině xz, proti směru hodinových ručiček) do výšky. */
export function extrude(outline: Array<[number, number]>, height = 1): Geometry {
  const b = new Builder();
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const [x0, z0] = outline[i]!;
    const [x1, z1] = outline[(i + 1) % n]!;
    b.quad([x0, 0, z0], [x1, 0, z1], [x1, height, z1], [x0, height, z0]);
  }
  // Víko jako vějíř — stačí pro konvexní tvary.
  for (let i = 1; i < n - 1; i++) {
    const a = outline[0]!, c = outline[i]!, d = outline[i + 1]!;
    b.tri([a[0], height, a[1]], [d[0], height, d[1]], [c[0], height, c[1]]);
    b.tri([a[0], 0, a[1]], [c[0], 0, c[1]], [d[0], 0, d[1]]);
  }
  return b.build();
}

/** Sloučí několik geometrií (s posunem) do jedné — méně volání kreslení. */
export function merge(parts: Array<{ geometry: Geometry; offset?: Vec3; color?: Vec3 }>): Geometry {
  const total = parts.reduce((s, p) => s + p.geometry.positions.length, 0);
  const positions = new Float32Array(total);
  const normals = new Float32Array(total);
  const colors = new Float32Array(total);
  let o = 0;
  for (const { geometry, offset = [0, 0, 0], color } of parts) {
    const len = geometry.positions.length;
    for (let i = 0; i < len; i += 3) {
      positions[o + i] = geometry.positions[i]! + offset[0];
      positions[o + i + 1] = geometry.positions[i + 1]! + offset[1];
      positions[o + i + 2] = geometry.positions[i + 2]! + offset[2];
      normals[o + i] = geometry.normals[i]!;
      normals[o + i + 1] = geometry.normals[i + 1]!;
      normals[o + i + 2] = geometry.normals[i + 2]!;
      const src = geometry.colors;
      colors[o + i] = color ? color[0] : src ? src[i]! : 1;
      colors[o + i + 1] = color ? color[1] : src ? src[i + 1]! : 1;
      colors[o + i + 2] = color ? color[2] : src ? src[i + 2]! : 1;
    }
    o += len;
  }
  return { positions, normals, colors };
}

/** Síť z volných trojúhelníků; oboustranná pro tenké plochy (papír, plachta). */
export function triangles(tris: Array<[Vec3, Vec3, Vec3]>, doubleSided = true): Geometry {
  const b = new Builder();
  for (const [a, c, d] of tris) {
    b.tri(a, c, d);
    if (doubleSided) b.tri(a, d, c);
  }
  return b.build();
}
