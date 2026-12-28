/**
 * Výškové pole jamky.
 *
 * Mapa říká jen „tady to klesá doprava". Aby byl svah opravdový kopec
 * (co kulička vyjede, to zase sjede), dopočítá se z těch šipek hladký povrch:
 * hledá se výška, jejíž sklon je všude co nejblíž žádanému. Počítá se
 * pevným počtem kroků obyčejného sčítání, takže vychází všude stejně.
 */

/** Uzly na jedno pole. */
export const NODES = 4;
/** Sklon, o který si šipka na mapě říká. */
const TILT = 0.2;
/** Kolikrát víc na šipkách záleží než na okolní rovině. */
const FIRM = 9;
const ROUNDS = 500;

export interface Field {
  /** Počet uzlů na šířku a na výšku. */
  w: number;
  h: number;
  /** Výška v uzlech; po poli je `NODES` uzlů. */
  height: Float64Array;
}

export function createField(rows: readonly string[]): Field {
  const w = rows[0]!.length * NODES + 1, h = rows.length * NODES + 1;
  const height = new Float64Array(w * h);
  if (!rows.some((row) => /[<>^v]/.test(row))) return { w, h, height };
  const cell = (i: number, j: number): string => rows[Math.floor(j)]?.[Math.floor(i)] ?? ' ';
  // Žádaný rozdíl výšky mezi sousedními uzly (doprava a dolů po mapě).
  const right = new Float64Array(w * h), down = new Float64Array(w * h);
  const firmR = new Float64Array(w * h).fill(1), firmD = new Float64Array(w * h).fill(1), step = TILT / NODES;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    for (const o of [-0.5, 0.5]) {
      const a = cell((i + 0.5) / NODES, (j + o) / NODES), b = cell((i + o) / NODES, (j + 0.5) / NODES);
      right[j * w + i]! += a === '>' ? -step / 2 : a === '<' ? step / 2 : 0;
      down[j * w + i]! += b === 'v' ? -step / 2 : b === '^' ? step / 2 : 0;
      if ('<>^v'.includes(a)) firmR[j * w + i] = FIRM;
      if ('<>^v'.includes(b)) firmD[j * w + i] = FIRM;
    }
  }
  for (let n = 0; n < ROUNDS; n++) for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const at = j * w + i;
    let sum = 0, count = 0;
    if (i > 0) { const k = firmR[at - 1]!; sum += k * (height[at - 1]! + right[at - 1]!); count += k; }
    if (i < w - 1) { const k = firmR[at]!; sum += k * (height[at + 1]! - right[at]!); count += k; }
    if (j > 0) { const k = firmD[at - w]!; sum += k * (height[at - w]! + down[at - w]!); count += k; }
    if (j < h - 1) { const k = firmD[at]!; sum += k * (height[at + w]! - down[at]!); count += k; }
    height[at]! += (sum / count - height[at]!) * 1.7;
  }
  // Nejnižší místo leží v nule, ať kopce jen vystupují.
  let low = Infinity;
  for (const v of height) low = Math.min(low, v);
  for (let k = 0; k < height.length; k++) height[k]! -= low;
  return { w, h, height };
}

const pick = (f: Field, i: number, j: number): number => f.height[Math.max(0, Math.min(f.h - 1, j)) * f.w + Math.max(0, Math.min(f.w - 1, i))]!;

export function heightAt(f: Field, x: number, z: number): number {
  const u = x * NODES, v = z * NODES, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  return (pick(f, i, j) * (1 - a) + pick(f, i + 1, j) * a) * (1 - b) + (pick(f, i, j + 1) * (1 - a) + pick(f, i + 1, j + 1) * a) * b;
}

/** Sklon povrchu v obou osách, spojitý i přes hranice uzlů. */
export function slopeAt(f: Field, x: number, z: number): [number, number] {
  const e = 1 / NODES;
  return [(heightAt(f, x + e, z) - heightAt(f, x - e, z)) / (2 * e), (heightAt(f, x, z + e) - heightAt(f, x, z - e)) / (2 * e)];
}
