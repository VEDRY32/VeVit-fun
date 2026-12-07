/**
 * Podzemí — tahový průzkum kobky z pohledu první osoby.
 *
 * Každý krok (ne otočka) je tah: potom se pohnou příšery. Vstup do
 * příšery = útok. Schody `>` vedou o patro níž; patra jsou čím dál
 * větší a příšery silnější. Bludiště vzniká z backtrackeru, do kterého se
 * prorazí smyčky a místnosti — ať se dá příšerám utéct oklikou.
 */

import { createRng, type Rng } from '@vevit-games/engine/core';

export const PODZEMI_RULES_VERSION = 1;

export const DIRS: [number, number][] = [[0, -1], [1, 0], [0, 1], [-1, 0]];
export type Action = 'vpred' | 'vzad' | 'vlevo' | 'vpravo' | 'otocL' | 'otocP' | 'cekat';

export interface Monster { id: number; x: number; y: number; hp: number; maxHp: number; atk: number; kind: 'slizak' | 'netopyr' | 'kostlivec' | 'golem' }
export type Item = 'lektvar' | 'zlato' | 'mec' | 'stit';

export interface PodzemiState {
  map: string[];
  w: number;
  h: number;
  px: number;
  py: number;
  dir: number;
  hp: number;
  maxHp: number;
  atk: number;
  def: number;
  floor: number;
  gold: number;
  kills: number;
  monsters: Monster[];
  items: Map<number, Item>;
  seen: Set<number>;
  over: boolean;
  turn: number;
}

export type PodzemiEvent =
  | { type: 'krok' } | { type: 'naraz' } | { type: 'utok'; id: number; dmg: number; kill: boolean }
  | { type: 'zraneni'; dmg: number; id: number } | { type: 'predmet'; item: Item } | { type: 'schody' } | { type: 'smrt' } | { type: 'uroven' };

const KINDS: Record<Monster['kind'], { hp: number; atk: number }> = {
  slizak: { hp: 4, atk: 1 }, netopyr: { hp: 3, atk: 2 }, kostlivec: { hp: 7, atk: 3 }, golem: { hp: 14, atk: 4 },
};

export function generateFloor(rng: Rng, floor: number): { map: string[]; start: [number, number]; stairs: [number, number]; free: [number, number][] } {
  const cells = Math.min(10, 5 + Math.floor(floor / 2));
  const w = cells * 2 + 1, h = cells * 2 + 1;
  const g = Array.from({ length: h }, () => Array<string>(w).fill('#'));
  const stack: [number, number][] = [[1, 1]];
  g[1]![1] = '.';
  while (stack.length) {
    const [x, y] = stack[stack.length - 1]!;
    const opts = DIRS.map(([dx, dy]) => [x + dx * 2, y + dy * 2, dx, dy] as const).filter(([nx, ny]) => nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && g[ny]![nx] === '#');
    if (!opts.length) { stack.pop(); continue; }
    const [nx, ny, dx, dy] = rng.pick(opts);
    g[y + dy]![x + dx] = '.';
    g[ny]![nx] = '.';
    stack.push([nx, ny]);
  }
  // Smyčky.
  for (let k = 0; k < cells * 2; k++) {
    const x = rng.int(1, w - 1), y = rng.int(1, h - 1);
    if (g[y]![x] === '#' && ((g[y]![x - 1] === '.' && g[y]![x + 1] === '.') || (g[y - 1]?.[x] === '.' && g[y + 1]?.[x] === '.'))) g[y]![x] = '.';
  }
  // Místnosti.
  for (let k = 0; k < 2 + Math.floor(cells / 3); k++) {
    const rw = rng.int(1, 3) * 2 + 1, rh = rng.int(1, 3) * 2 + 1;
    const x0 = rng.int(0, Math.max(1, (w - rw - 1) / 2)) * 2 + 1, y0 = rng.int(0, Math.max(1, (h - rh - 1) / 2)) * 2 + 1;
    for (let y = y0; y < Math.min(h - 1, y0 + rh); y++) for (let x = x0; x < Math.min(w - 1, x0 + rw); x++) g[y]![x] = '.';
  }
  const start: [number, number] = [1, 1];
  // Schody na nejvzdálenější pole.
  const dist = bfs(g.map((r) => r.join('')), start[0], start[1]);
  let far: [number, number] = start;
  let best = -1;
  dist.forEach((d, i) => { if (d > best) { best = d; far = [i % w, Math.floor(i / w)]; } });
  g[far[1]]![far[0]] = '>';
  const map = g.map((r) => r.join(''));
  const free: [number, number][] = [];
  dist.forEach((d, i) => { if (d >= 4 && map[Math.floor(i / w)]![i % w] === '.') free.push([i % w, Math.floor(i / w)]); });
  return { map, start, stairs: far, free };
}

export function bfs(map: string[], sx: number, sy: number): number[] {
  const w = map[0]!.length, h = map.length;
  const d = Array<number>(w * h).fill(-1);
  d[sy * w + sx] = 0;
  const q = [sy * w + sx];
  for (let i = 0; i < q.length; i++) {
    const c = q[i]!, x = c % w, y = Math.floor(c / w);
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, n = ny * w + nx;
      if (map[ny]?.[nx] === undefined || map[ny]![nx] === '#' || d[n]! >= 0) continue;
      d[n] = d[c]! + 1;
      q.push(n);
    }
  }
  return d;
}

export interface Podzemi {
  readonly state: PodzemiState;
  act(a: Action): PodzemiEvent[];
}

export function createPodzemi(seed: string): Podzemi {
  const rng = createRng(`podzemi:${seed}`);
  let nextId = 1;
  const state: PodzemiState = { map: [], w: 0, h: 0, px: 1, py: 1, dir: 2, hp: 12, maxHp: 12, atk: 2, def: 0, floor: 0, gold: 0, kills: 0, monsters: [], items: new Map(), seen: new Set(), over: false, turn: 0 };

  const reveal = (): void => {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const x = state.px + dx, y = state.py + dy;
      if (x >= 0 && y >= 0 && x < state.w && y < state.h) state.seen.add(y * state.w + x);
    }
  };

  const enterFloor = (): void => {
    state.floor++;
    const f = generateFloor(rng, state.floor);
    state.map = f.map;
    state.w = f.map[0]!.length;
    state.h = f.map.length;
    [state.px, state.py] = f.start;
    state.dir = state.map[state.py + 1]?.[state.px] !== '#' ? 2 : 1;
    state.seen = new Set();
    state.items = new Map();
    state.monsters = [];
    const free = rng.shuffle(f.free);
    const nMon = 2 + state.floor + Math.floor(state.floor / 2);
    const pool: Monster['kind'][] = state.floor < 2 ? ['slizak', 'netopyr'] : state.floor < 4 ? ['slizak', 'netopyr', 'kostlivec'] : ['netopyr', 'kostlivec', 'kostlivec', 'golem'];
    for (let k = 0; k < nMon && free.length; k++) {
      const [x, y] = free.pop()!;
      const kind = rng.pick(pool);
      const base = KINDS[kind];
      const hp = base.hp + Math.floor(state.floor / 3);
      state.monsters.push({ id: nextId++, x, y, hp, maxHp: hp, atk: base.atk + Math.floor(state.floor / 4), kind });
    }
    const loot: Item[] = ['lektvar', 'lektvar', 'zlato', 'zlato', 'zlato'];
    if (state.floor % 2 === 0) loot.push('mec');
    if (state.floor % 3 === 0) loot.push('stit');
    for (const item of loot) { const cell = free.pop(); if (cell) state.items.set(cell[1] * state.w + cell[0], item); }
    reveal();
  };
  enterFloor();

  const walkable = (x: number, y: number): boolean => (state.map[y]?.[x] ?? '#') !== '#';
  const monsterAt = (x: number, y: number): Monster | undefined => state.monsters.find((m) => m.x === x && m.y === y);

  const monstersAct = (events: PodzemiEvent[]): void => {
    const dist = bfs(state.map, state.px, state.py);
    for (const m of state.monsters) {
      const d = dist[m.y * state.w + m.x]!;
      if (d === 1) {
        // Netopýr je rychlý, ale netrefí se vždy.
        if (m.kind === 'netopyr' && rng.chance(0.3)) continue;
        const dmg = Math.max(1, m.atk + rng.int(0, 2) - state.def);
        state.hp -= dmg;
        events.push({ type: 'zraneni', dmg, id: m.id });
        continue;
      }
      // Slizák je pomalý: táhne jen každý druhý tah.
      if (m.kind === 'slizak' && state.turn % 2) continue;
      if (d > 0 && d <= 7) {
        const step = DIRS.map(([dx, dy]) => [m.x + dx, m.y + dy] as const)
          .filter(([nx, ny]) => walkable(nx, ny) && !monsterAt(nx, ny) && !(nx === state.px && ny === state.py))
          .sort((a, b) => dist[a[1] * state.w + a[0]]! - dist[b[1] * state.w + b[0]]!)[0];
        if (step && dist[step[1] * state.w + step[0]]! < d) { m.x = step[0]; m.y = step[1]; }
      } else if (rng.chance(0.3)) {
        const [dx, dy] = rng.pick(DIRS);
        if (walkable(m.x + dx, m.y + dy) && !monsterAt(m.x + dx, m.y + dy) && !(m.x + dx === state.px && m.y + dy === state.py)) { m.x += dx; m.y += dy; }
      }
    }
    if (state.hp <= 0) { state.hp = 0; state.over = true; events.push({ type: 'smrt' }); }
  };

  return {
    state,
    act(a) {
      const events: PodzemiEvent[] = [];
      if (state.over) return events;
      if (a === 'otocL') { state.dir = (state.dir + 3) % 4; return events; }
      if (a === 'otocP') { state.dir = (state.dir + 1) % 4; return events; }
      state.turn++;
      if (a !== 'cekat') {
        const rel = { vpred: 0, vpravo: 1, vzad: 2, vlevo: 3 }[a];
        const [dx, dy] = DIRS[(state.dir + rel) % 4]!;
        const nx = state.px + dx, ny = state.py + dy;
        const m = monsterAt(nx, ny);
        if (m) {
          const dmg = state.atk + rng.int(0, 2);
          m.hp -= dmg;
          const kill = m.hp <= 0;
          events.push({ type: 'utok', id: m.id, dmg, kill });
          if (kill) {
            state.monsters = state.monsters.filter((o) => o !== m);
            state.kills++;
            if (state.kills % 5 === 0) { state.atk++; state.maxHp += 3; state.hp = Math.min(state.maxHp, state.hp + 3); events.push({ type: 'uroven' }); }
          }
        } else if (walkable(nx, ny)) {
          state.px = nx; state.py = ny;
          events.push({ type: 'krok' });
          reveal();
          const key = ny * state.w + nx;
          const item = state.items.get(key);
          if (item) {
            state.items.delete(key);
            if (item === 'lektvar') state.hp = Math.min(state.maxHp, state.hp + 6);
            if (item === 'zlato') state.gold += 10 + state.floor * 5;
            if (item === 'mec') state.atk++;
            if (item === 'stit') state.def++;
            events.push({ type: 'predmet', item });
          }
          if (state.map[ny]![nx] === '>') {
            events.push({ type: 'schody' });
            state.hp = Math.min(state.maxHp, state.hp + Math.ceil(state.maxHp * 0.3));
            enterFloor();
            return events;
          }
        } else {
          events.push({ type: 'naraz' });
          state.turn--;
          return events;
        }
      }
      monstersAct(events);
      return events;
    },
  };
}

export const scoreOf = (s: PodzemiState): number => (s.floor - 1) * 100 + s.gold + s.kills * 20;
