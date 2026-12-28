/**
 * Obrana věže — nepřátelé jdou po cestě, hráč staví a vylepšuje věže.
 *
 * Mřížka 16 × 10 polí. Nepřátelé se pohybují spojitě po lomené čáře
 * (souřadnice v polích). Střely letí a zasáhnou až při dopadu; blesk je
 * okamžitý. Vše deterministické.
 */

export const OBRANA_VEZE_RULES_VERSION = 2;
export const GW = 16;
export const GH = 10;
export const WAVES = 10;
export const START_LIVES = 20;

export type TowerKind = 'sip' | 'kanon' | 'mraz' | 'blesk';
export type EnemyKind = 'slizak' | 'bezec' | 'stit' | 'obr' | 'kral';

export const TOWERS: Record<TowerKind, { name: string; cost: number; range: number; cooldown: number; damage: number; splash?: number; slow?: number; chain?: number }> = {
  sip: { name: 'Lučištník', cost: 50, range: 2.6, cooldown: 30, damage: 10 },
  kanon: { name: 'Kanón', cost: 90, range: 2.2, cooldown: 75, damage: 24, splash: 1.1 },
  mraz: { name: 'Mrazík', cost: 70, range: 2.0, cooldown: 45, damage: 4, slow: 80 },
  blesk: { name: 'Blesk', cost: 140, range: 2.4, cooldown: 60, damage: 20, chain: 3 },
};

export const ENEMIES: Record<EnemyKind, { hp: number; speed: number; bounty: number; armor: number; size: number }> = {
  slizak: { hp: 30, speed: 0.025, bounty: 4, armor: 0, size: 0.28 },
  bezec: { hp: 18, speed: 0.045, bounty: 3, armor: 0, size: 0.22 },
  stit: { hp: 50, speed: 0.022, bounty: 7, armor: 4, size: 0.3 },
  obr: { hp: 130, speed: 0.016, bounty: 12, armor: 1, size: 0.38 },
  kral: { hp: 1000, speed: 0.012, bounty: 80, armor: 3, size: 0.46 },
};

export interface MapDef { name: string; path: [number, number][] }
export const MAPS: MapDef[] = [
  { name: 'Louka', path: [[-1, 2], [4, 2], [4, 7], [10, 7], [10, 3], [16, 3]] },
  { name: 'Had', path: [[-1, 1], [13, 1], [13, 4], [2, 4], [2, 8], [16, 8]] },
  { name: 'Kříž', path: [[7, -1], [7, 4], [2, 4], [2, 8], [12, 8], [12, 2], [16, 2]] },
  { name: 'Spirála', path: [[-1, 0], [14, 0], [14, 9], [1, 9], [1, 2], [12, 2], [12, 7], [4, 7], [4, 5], [9, 5]] },
];

/** Koho věž vybírá z těch, na které dosáhne. */
export type TargetMode = 'prvni' | 'posledni' | 'nejsilnejsi' | 'nejblizsi';
export const TARGET_MODES: TargetMode[] = ['prvni', 'posledni', 'nejsilnejsi', 'nejblizsi'];

export interface Tower { x: number; y: number; kind: TowerKind; level: number; cd: number; spent: number; mode: TargetMode; aim: number }
/** Letící střela. Šíp a mráz sledují cíl, koule kanónu míří s předstihem na místo. */
export interface Shot { id: number; kind: TowerKind; x: number; y: number; fromX: number; fromY: number; toX: number; toY: number; target: number; damage: number }
/** Rychlost střely v polích za krok. */
const SHOT_SPEED: Record<TowerKind, number> = { sip: 0.24, kanon: 0.13, mraz: 0.18, blesk: 1 };
export interface Enemy { id: number; kind: EnemyKind; d: number; hp: number; maxHp: number; slow: number }
export type ObranaEvent =
  | { type: 'strela'; kind: TowerKind; from: [number, number]; to: [number, number][] }
  | { type: 'dopad'; kind: TowerKind; at: [number, number]; hits: number }
  | { type: 'zabit'; at: [number, number]; bounty: number; kind: EnemyKind }
  | { type: 'unik'; kind: EnemyKind }
  | { type: 'vlnaKonec'; wave: number; bonus: number }
  | { type: 'vyhra' } | { type: 'prohra' };

export interface ObranaState {
  map: number;
  gold: number;
  lives: number;
  wave: number;
  waveActive: boolean;
  queue: { kind: EnemyKind; at: number }[];
  enemies: Enemy[];
  towers: Tower[];
  shots: Shot[];
  tick: number;
  waveTick: number;
  over: null | 'vyhra' | 'prohra';
  nextId: number;
}

/** Délky úseků cesty a celková délka. */
function pathInfo(path: [number, number][]): { lens: number[]; total: number } {
  const lens: number[] = [];
  for (let i = 1; i < path.length; i++) lens.push(Math.abs(path[i]![0] - path[i - 1]![0]) + Math.abs(path[i]![1] - path[i - 1]![1]));
  return { lens, total: lens.reduce((a, b) => a + b, 0) };
}

export function pointAt(path: [number, number][], d: number): [number, number] {
  let rest = d;
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1]!, [x1, y1] = path[i]!;
    const len = Math.abs(x1 - x0) + Math.abs(y1 - y0);
    if (rest <= len || i === path.length - 1) {
      const t = len ? Math.min(1, rest / len) : 0;
      return [x0 + (x1 - x0) * t + 0.5, y0 + (y1 - y0) * t + 0.5];
    }
    rest -= len;
  }
  return [path[0]![0] + 0.5, path[0]![1] + 0.5];
}

/** Pole, kudy vede cesta (nedá se na ně stavět). */
export function pathCells(path: [number, number][]): Set<number> {
  const out = new Set<number>();
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1]!, [x1, y1] = path[i]!;
    const n = Math.abs(x1 - x0) + Math.abs(y1 - y0);
    for (let k = 0; k <= n; k++) {
      const x = x0 + Math.sign(x1 - x0) * k, y = y0 + Math.sign(y1 - y0) * k;
      if (x >= 0 && y >= 0 && x < GW && y < GH) out.add(y * GW + x);
    }
  }
  return out;
}

export function waveSpec(wave: number): { kind: EnemyKind; gap: number }[] {
  const out: { kind: EnemyKind; gap: number }[] = [];
  const count = 6 + wave * 2;
  for (let i = 0; i < count; i++) {
    let kind: EnemyKind = 'slizak';
    if (wave >= 2 && i % 3 === 1) kind = 'bezec';
    if (wave >= 4 && i % 4 === 2) kind = 'stit';
    if (wave >= 5 && i % 6 === 5) kind = 'obr';
    if (wave >= 8 && i % 5 === 0) kind = 'obr';
    out.push({ kind, gap: kind === 'bezec' ? 22 : kind === 'obr' ? 55 : 38 });
  }
  if (wave === WAVES) out.push({ kind: 'kral', gap: 60 });
  return out;
}

export const upgradeCost = (t: Tower): number => Math.round(TOWERS[t.kind].cost * 0.8 * t.level);
export const sellValue = (t: Tower): number => Math.floor(t.spent * 0.6);
export function towerStats(t: Tower): { range: number; damage: number; cooldown: number } {
  const b = TOWERS[t.kind];
  return { range: b.range + (t.level - 1) * 0.3, damage: b.damage * 1.6 ** (t.level - 1), cooldown: Math.round(b.cooldown * (1 - (t.level - 1) * 0.1)) };
}

export function createObrana(mapIndex: number) {
  const map = MAPS[mapIndex]!;
  const blocked = pathCells(map.path);
  const { total } = pathInfo(map.path);
  const hpMult = (wave: number): number => (1 + 0.3 * (wave - 1)) * (1 + mapIndex * 0.12);
  const state: ObranaState = { map: mapIndex, gold: 160, lives: START_LIVES, wave: 0, waveActive: false, queue: [], enemies: [], towers: [], shots: [], tick: 0, waveTick: 0, over: null, nextId: 1 };

  const towerAt = (x: number, y: number): Tower | undefined => state.towers.find((t) => t.x === x && t.y === y);
  const canBuild = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < GW && y < GH && !blocked.has(y * GW + x) && !towerAt(x, y);

  const damage = (e: Enemy, amount: number): void => { e.hp -= Math.max(1, amount - ENEMIES[e.kind].armor); };

  return {
    state,
    map,
    pathLength: total,
    canBuild,
    towerAt,
    build(x: number, y: number, kind: TowerKind): boolean {
      const cost = TOWERS[kind].cost;
      if (state.over || !canBuild(x, y) || state.gold < cost) return false;
      state.gold -= cost;
      state.towers.push({ x, y, kind, level: 1, cd: 0, spent: cost, mode: 'prvni', aim: -Math.PI / 2 });
      return true;
    },
    upgrade(x: number, y: number): boolean {
      const t = towerAt(x, y);
      if (!t || t.level >= 3 || state.gold < upgradeCost(t)) return false;
      const c = upgradeCost(t);
      state.gold -= c; t.spent += c; t.level++;
      return true;
    },
    /** Přepne věži způsob výběru cíle na další. */
    cycleMode(x: number, y: number): boolean {
      const t = towerAt(x, y);
      if (!t) return false;
      t.mode = TARGET_MODES[(TARGET_MODES.indexOf(t.mode) + 1) % TARGET_MODES.length]!;
      return true;
    },
    sell(x: number, y: number): boolean {
      const t = towerAt(x, y);
      if (!t) return false;
      state.gold += sellValue(t);
      state.towers = state.towers.filter((o) => o !== t);
      return true;
    },
    startWave(): boolean {
      if (state.waveActive || state.over || state.wave >= WAVES) return false;
      state.wave++;
      state.waveActive = true;
      state.waveTick = 0;
      let at = 0;
      state.queue = waveSpec(state.wave).map((s) => { at += s.gap; return { kind: s.kind, at }; });
      return true;
    },
    step(): ObranaEvent[] {
      const ev: ObranaEvent[] = [];
      if (state.over) return ev;
      state.tick++;
      if (!state.waveActive) return ev;
      state.waveTick++;
      while (state.queue.length && state.queue[0]!.at <= state.waveTick) {
        const { kind } = state.queue.shift()!;
        const hp = Math.round(ENEMIES[kind].hp * hpMult(state.wave));
        state.enemies.push({ id: state.nextId++, kind, d: 0, hp, maxHp: hp, slow: 0 });
      }
      for (const e of state.enemies) {
        e.d += ENEMIES[e.kind].speed * (e.slow > 0 ? 0.5 : 1);
        if (e.slow > 0) e.slow--;
      }
      const escaped = state.enemies.filter((e) => e.d >= total);
      for (const e of escaped) { state.lives -= e.kind === 'kral' ? 10 : e.kind === 'obr' ? 2 : 1; ev.push({ type: 'unik', kind: e.kind }); }
      state.enemies = state.enemies.filter((e) => e.d < total);
      if (state.lives <= 0) { state.lives = 0; state.over = 'prohra'; ev.push({ type: 'prohra' }); return ev; }

      const pos = new Map(state.enemies.map((e) => [e.id, pointAt(map.path, e.d)] as const));
      for (const t of state.towers) {
        if (t.cd > 0) { t.cd--; continue; }
        const s = towerStats(t);
        const cx = t.x + 0.5, cy = t.y + 0.5;
        const inRange = state.enemies.filter((e) => { const p = pos.get(e.id)!; return Math.hypot(p[0] - cx, p[1] - cy) <= s.range; });
        if (!inRange.length) continue;
        const rank = (e: Enemy): number => {
          if (t.mode === 'posledni') return -e.d;
          if (t.mode === 'nejsilnejsi') return e.hp * 1000 + e.d;
          if (t.mode === 'nejblizsi') { const p = pos.get(e.id)!; return -Math.hypot(p[0] - cx, p[1] - cy); }
          return e.d;
        };
        const target = inRange.reduce((a, b) => (rank(b) > rank(a) ? b : a));
        const tp = pos.get(target.id)!;
        const base = TOWERS[t.kind];
        if (t.kind !== 'blesk') {
          // Kde cíl bude, až k němu střela doletí.
          let aim = tp;
          const pace = ENEMIES[target.kind].speed * (target.slow > 0 ? 0.5 : 1);
          for (let k = 0; k < 3; k++) aim = pointAt(map.path, Math.min(total, target.d + pace * (Math.hypot(aim[0] - cx, aim[1] - cy) / SHOT_SPEED[t.kind])));
          state.shots.push({ id: state.nextId++, kind: t.kind, x: cx, y: cy, fromX: cx, fromY: cy, toX: aim[0], toY: aim[1], target: target.id, damage: s.damage });
          t.aim = Math.atan2(aim[1] - cy, aim[0] - cx);
          t.cd = s.cooldown;
          ev.push({ type: 'strela', kind: t.kind, from: [cx, cy], to: [aim] });
          continue;
        }
        t.aim = Math.atan2(tp[1] - cy, tp[0] - cx);
        const hits: Enemy[] = [target];
        if (base.chain) {
          let last = tp;
          for (let k = 0; k < base.chain; k++) {
            const next = state.enemies.filter((e) => !hits.includes(e)).map((e) => ({ e, p: pos.get(e.id)! })).filter(({ p }) => Math.hypot(p[0] - last[0], p[1] - last[1]) <= 1.6).sort((a, b) => Math.hypot(a.p[0] - last[0], a.p[1] - last[1]) - Math.hypot(b.p[0] - last[0], b.p[1] - last[1]))[0];
            if (!next) break;
            hits.push(next.e);
            last = next.p;
          }
        }
        for (const e of hits) damage(e, s.damage);
        t.cd = s.cooldown;
        ev.push({ type: 'strela', kind: t.kind, from: [cx, cy], to: hits.map((e) => pos.get(e.id)!) });
      }
      state.shots = state.shots.filter((shot) => {
        const base = TOWERS[shot.kind];
        const chased = pos.get(shot.target);
        if (chased && !base.splash) { shot.toX = chased[0]; shot.toY = chased[1]; }
        const dx = shot.toX - shot.x, dy = shot.toY - shot.y, d = Math.hypot(dx, dy);
        const v = SHOT_SPEED[shot.kind];
        if (d > v) { shot.x += (dx / d) * v; shot.y += (dy / d) * v; return true; }
        // Dopad: když cíl mezitím padl, vezme to nejbližšího kolem místa dopadu.
        const near = state.enemies.map((e) => { const p = pos.get(e.id)!; return { e, r: Math.hypot(p[0] - shot.toX, p[1] - shot.toY) }; }).filter((o) => o.e.hp > 0).sort((a, b) => a.r - b.r);
        const hits = base.splash
          ? near.filter((o) => o.r <= base.splash!)
          : near.filter((o) => o.e.id === shot.target || o.r <= 0.7).sort((a, b) => Number(b.e.id === shot.target) - Number(a.e.id === shot.target)).slice(0, 1);
        for (const { e } of hits) { damage(e, shot.damage); if (base.slow) e.slow = base.slow; }
        ev.push({ type: 'dopad', kind: shot.kind, at: [shot.toX, shot.toY], hits: hits.length });
        return false;
      });
      const dead = state.enemies.filter((e) => e.hp <= 0);
      for (const e of dead) {
        const bounty = ENEMIES[e.kind].bounty;
        state.gold += bounty;
        ev.push({ type: 'zabit', at: pos.get(e.id)!, bounty, kind: e.kind });
      }
      state.enemies = state.enemies.filter((e) => e.hp > 0);
      if (!state.queue.length && !state.enemies.length) {
        state.waveActive = false;
        for (const shot of state.shots) ev.push({ type: 'dopad', kind: shot.kind, at: [shot.x, shot.y], hits: 0 });
        state.shots = [];
        const bonus = 20 + state.wave * 5;
        state.gold += bonus;
        ev.push({ type: 'vlnaKonec', wave: state.wave, bonus });
        if (state.wave >= WAVES) { state.over = 'vyhra'; ev.push({ type: 'vyhra' }); }
      }
      return ev;
    },
  };
}

export type ObranaGame = ReturnType<typeof createObrana>;

/** Jednoduchá strategie pro testy a ukázku: staví u cesty, pak vylepšuje. */
export function autoPlay(g: ObranaGame, order: TowerKind[] = ['sip', 'sip', 'kanon', 'mraz', 'sip', 'blesk', 'kanon', 'sip']): void {
  const s = g.state;
  for (;;) {
    const kind = order[s.towers.length % order.length]!;
    if (s.towers.length < 12 && s.gold >= TOWERS[kind].cost) {
      let best: [number, number] | null = null;
      let bestScore = -1;
      const cells = pathCells(g.map.path);
      for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        if (!g.canBuild(x, y)) continue;
        let score = 0;
        for (const c of cells) { const cx = c % GW, cy = Math.floor(c / GW); if (Math.hypot(cx - x, cy - y) <= TOWERS[kind].range) score++; }
        if (score > bestScore) { bestScore = score; best = [x, y]; }
      }
      if (best && g.build(best[0], best[1], kind)) continue;
    }
    const cheapest = [...s.towers].filter((t) => t.level < 3).sort((a, b) => upgradeCost(a) - upgradeCost(b))[0];
    if (s.towers.length >= 6 && cheapest && g.upgrade(cheapest.x, cheapest.y)) continue;
    break;
  }
}
