/**
 * Mahjong páskování — odebírej dvojice stejných kamenů z hromady.
 *
 * Kámen je volný, když na něm nic neleží a vlevo nebo vpravo od něj je
 * volno. Rozdání vzniká simulací odebírání: z plné hromady se opakovaně
 * vezmou dva volné kameny a dostanou stejný motiv — takové rozdání má
 * vždy aspoň jedno řešení. Souřadnice jsou v polovinách kamene.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const MAHJONG_PASKOVANI_RULES_VERSION = 1;

export interface Slot { x: number; y: number; z: number }
export interface Tile extends Slot { type: number; removed: boolean }

/** Počet různých motivů kamenů. */
export const TILE_TYPES = 34;

const LAYERS: { rows: string[]; ox: number; oy: number }[] = [
  { ox: 0, oy: 0, rows: ['..########..', '.##########.', '############', '############', '.##########.', '..########..'] },
  { ox: 6, oy: 2, rows: ['######', '######', '######', '######'] },
  { ox: 8, oy: 4, rows: ['####', '####'] },
  { ox: 10, oy: 5, rows: ['##'] },
];

export function layout(): Slot[] {
  const out: Slot[] = [];
  LAYERS.forEach((layer, z) => {
    layer.rows.forEach((row, r) => {
      [...row].forEach((ch, col) => { if (ch === '#') out.push({ x: layer.ox + col * 2, y: layer.oy + r * 2, z }); });
    });
  });
  return out;
}

const overlaps = (a: Slot, b: Slot): boolean => Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2;

/** Je kámen (index) volný mezi kameny, které ještě leží (`present`)? */
export function isFree(slots: readonly Slot[], present: readonly boolean[], i: number): boolean {
  const t = slots[i]!;
  let left = false, right = false;
  for (let j = 0; j < slots.length; j++) {
    if (j === i || !present[j]) continue;
    const o = slots[j]!;
    if (o.z === t.z + 1 && overlaps(o, t)) return false;
    if (o.z === t.z && Math.abs(o.y - t.y) < 2) {
      if (o.x === t.x - 2) left = true;
      if (o.x === t.x + 2) right = true;
    }
  }
  return !(left && right);
}

/** Přiřadí motivy volným pozicím simulací odebírání. Vrací null, když se zasekne. */
function deal(rng: Rng, slots: readonly Slot[], present: boolean[], types: number[]): number[] | null {
  const result = Array<number>(slots.length).fill(-1);
  const left = [...present];
  let pair = 0;
  const pairTypes = rng.shuffle(types);
  for (;;) {
    const free = slots.map((_, i) => i).filter((i) => left[i] && isFree(slots, left, i));
    const remaining = left.filter(Boolean).length;
    if (remaining === 0) return result;
    if (free.length < 2) return null;
    const a = rng.pick(free);
    const b = rng.pick(free.filter((i) => i !== a));
    result[a] = pairTypes[pair]!;
    result[b] = pairTypes[pair]!;
    pair++;
    left[a] = false;
    left[b] = false;
  }
}

export interface MahjongGame {
  readonly tiles: Tile[];
  readonly history: [number, number][];
  free(i: number): boolean;
  /** Zkusí odebrat dvojici. */
  match(a: number, b: number): boolean;
  undo(): boolean;
  /** Dvojice, které jde právě odebrat. */
  moves(): [number, number][];
  /** Přerozdá zbylé kameny tak, aby šly dohrát. */
  shuffle(seed: string): void;
  cleared(): boolean;
}

export function createMahjong(seed: string): MahjongGame {
  const slots = layout();
  const pairs = slots.length / 2;
  const types = Array.from({ length: pairs }, (_, k) => k % TILE_TYPES);
  const present = slots.map(() => true);
  let assignment: number[] | null = null;
  for (let round = 0; !assignment && round < 100; round++) assignment = deal(createRng(`mahjong:${seed}:${round}`), slots, present, types);
  if (!assignment) throw new Error('Rozdání se nepodařilo');
  const tiles: Tile[] = slots.map((s, i) => ({ ...s, type: assignment![i]!, removed: false }));
  const history: [number, number][] = [];
  const presentNow = (): boolean[] => tiles.map((t) => !t.removed);

  const game: MahjongGame = {
    tiles,
    history,
    free: (i) => !tiles[i]!.removed && isFree(tiles, presentNow(), i),
    match(a, b) {
      if (a === b || tiles[a]!.type !== tiles[b]!.type) return false;
      if (!game.free(a) || !game.free(b)) return false;
      tiles[a]!.removed = true;
      tiles[b]!.removed = true;
      history.push([a, b]);
      return true;
    },
    undo() {
      const last = history.pop();
      if (!last) return false;
      tiles[last[0]]!.removed = false;
      tiles[last[1]]!.removed = false;
      return true;
    },
    moves() {
      const p = presentNow();
      const free = tiles.map((_, i) => i).filter((i) => p[i] && isFree(tiles, p, i));
      const out: [number, number][] = [];
      for (let x = 0; x < free.length; x++) for (let y = x + 1; y < free.length; y++) {
        if (tiles[free[x]!]!.type === tiles[free[y]!]!.type) out.push([free[x]!, free[y]!]);
      }
      return out;
    },
    shuffle(s) {
      const p = presentNow();
      const remainingTypes: number[] = [];
      const seen = new Map<number, number>();
      tiles.forEach((t) => { if (!t.removed) seen.set(t.type, (seen.get(t.type) ?? 0) + 1); });
      seen.forEach((n, type) => { for (let k = 0; k < n / 2; k++) remainingTypes.push(type); });
      for (let round = 0; round < 100; round++) {
        const a = deal(createRng(`mahjong-michani:${s}:${round}`), tiles, p, remainingTypes);
        if (a) { tiles.forEach((t, i) => { if (!t.removed) t.type = a[i]!; }); history.length = 0; return; }
      }
      // Zbylé kameny leží na sobě a rozdat je nejde: přeskládají se do spodního patra.
      const count = p.filter(Boolean).length;
      tiles.forEach((t, i) => { t.removed = i >= count; });
      const q = presentNow();
      for (let round = 0; round < 100; round++) {
        const a = deal(createRng(`mahjong-prelozeni:${s}:${round}`), tiles, q, remainingTypes);
        if (a) { tiles.forEach((t, i) => { if (!t.removed) t.type = a[i]!; }); break; }
      }
      history.length = 0;
    },
    cleared: () => tiles.every((t) => t.removed),
  };
  return game;
}
