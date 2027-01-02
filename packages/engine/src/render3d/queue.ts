/**
 * Fronta kreslení jednoho průchodu. Neprůhledné objekty se stejnou sítí
 * a materiálem spojí do jednoho volání a dávky kreslí odpředu dozadu, ať se
 * nepočítají body, které pak něco zakryje. Uvnitř dávky zůstává pořadí hry:
 * jeho řazení na HD 630 nic nepřineslo.
 *
 * Průhledné objekty drží pořadí, v jakém je hra poslala, a frontu dělí na
 * úseky: nic se přes ně nepřesune, takže obraz vyjde stejně jako bez fronty.
 * Pole se používají pořád dokola, za běhu se nic nealokuje.
 */

import { farDepth, type Bounds } from './cull.js';
import type { Mat4 } from './math3d.js';

export interface Material {
  r: number; g: number; b: number;
  alpha: number;
  emissive: boolean;
  additive: boolean;
  gloss: number; shininess: number; reflect: number; mirror: number;
  pattern: number;
}

export const createMaterial = (): Material => ({ r: 1, g: 1, b: 1, alpha: 1, emissive: false, additive: false, gloss: 0, shininess: 40, reflect: 0, mirror: 0, pattern: 0 });

const same = (a: Material, b: Material): boolean => a.r === b.r && a.g === b.g && a.b === b.b && a.alpha === b.alpha && a.emissive === b.emissive && a.additive === b.additive
  && a.gloss === b.gloss && a.shininess === b.shininess && a.reflect === b.reflect && a.mirror === b.mirror && a.pattern === b.pattern;

interface Batch<M> { mesh: M; material: Material; count: number; first: number; last: number; depth: number; lead: Batch<M> | null }

export interface Queue<M> {
  /** `view` zapne řazení odpředu; `null` nechá pořadí. `materials = false` spojuje jen podle sítě (stíny). */
  start(view: Mat4 | null, materials: boolean): void;
  /** `after`: nová dávka se kreslí hned po té předchozí, řadí se s ní společně. */
  add(mesh: M, material: Material, models: Float32Array, offset: number, after?: boolean): void;
  flush(): void;
}

export function createQueue<M extends { bounds: Bounds }>(submit: (mesh: M, material: Material, models: Float32Array, count: number) => void): Queue<M> {
  let models = new Float32Array(16 * 256);
  let packed = new Float32Array(16 * 256);
  let next = new Int32Array(256);
  let total = 0;
  const batches: Batch<M>[] = [];
  let used = 0;
  let latest: Batch<M> | null = null;
  let blended = false;
  let view: Mat4 | null = null;
  let byMaterial = true;

  const grow = (): void => {
    const size = next.length * 2;
    const wider = new Float32Array(size * 16); wider.set(models); models = wider;
    packed = new Float32Array(size * 16);
    const n = new Int32Array(size); n.set(next); next = n;
  };

  const open = (mesh: M, material: Material, after: boolean): Batch<M> => {
    for (let i = blended ? Math.max(0, used - 1) : 0; i < used; i++) {
      const b = batches[i]!;
      if (b.mesh === mesh && (!byMaterial || same(b.material, material))) return b;
    }
    // Různé průhledné objekty se nesmí prohodit, každý druh má vlastní úsek.
    if (blended && used) flush();
    const b = (batches[used] ??= { mesh, material: createMaterial(), count: 0, first: -1, last: -1, depth: 0, lead: null });
    used++;
    b.mesh = mesh; b.count = 0; b.first = -1; b.last = -1; b.depth = 0; b.lead = after ? latest : null;
    Object.assign(b.material, material);
    return b;
  };

  const flush = (): void => {
    if (view && !blended) {
      // Nejdřív průměrná hloubka dávky, kdo leží na jiné, převezme její.
      for (let i = 0; i < used; i++) { const b = batches[i]!; b.depth = b.lead ? b.lead.depth : b.depth / b.count; }
      // Dávek jsou jednotky až desítky, stačí vkládání; stejná hloubka drží pořadí hry.
      for (let i = 1; i < used; i++) {
        const b = batches[i]!;
        let j = i - 1;
        while (j >= 0 && batches[j]!.depth > b.depth) { batches[j + 1] = batches[j]!; j--; }
        batches[j + 1] = b;
      }
    }
    for (let i = 0; i < used; i++) {
      const b = batches[i]!;
      let n = 0;
      for (let k = b.first; k >= 0; k = next[k]!, n++) for (let q = 0; q < 16; q++) packed[n * 16 + q] = models[k * 16 + q]!;
      submit(b.mesh, b.material, packed, n);
    }
    used = 0;
    total = 0;
    latest = null;
  };

  return {
    start(nextView, materials) { used = 0; total = 0; latest = null; blended = false; view = nextView; byMaterial = materials; },
    add(mesh, material, source, offset, after = false) {
      const transparent = material.alpha < 1 || material.additive;
      if (transparent !== blended) { if (used) flush(); blended = transparent; }
      const b = open(mesh, material, after);
      latest = b;
      if (total === next.length) grow();
      const k = total++;
      for (let q = 0; q < 16; q++) models[k * 16 + q] = source[offset + q]!;
      next[k] = -1;
      if (b.last >= 0) next[b.last] = k; else b.first = k;
      b.last = k;
      b.count++;
      if (view) b.depth += farDepth(view, mesh.bounds, source, offset);
    },
    flush,
  };
}
