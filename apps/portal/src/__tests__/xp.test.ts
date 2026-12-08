import { describe, expect, it } from 'vitest';
import {
  GAME_XP, computeRunXp, levelForXp, xpForLevel,
  type RunXpState,
} from '@vevit-games/rules/xp';
import { catalog } from '../lib/catalog.js';

/** Malý deterministický generátor jen pro simulaci. */
function lcg(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

interface Player {
  /** Kolik dní v týdnu hraje. */
  daysPerWeek: number;
  /** Kolik minut čisté hry za hrající den. */
  minutesPerDay: number;
  /** Kolik her z celého katalogu si střídá (menší = víc stejné hry dokola). */
  gamesPool: number;
  /** Podíl běhů v denní výzvě, když ji hra má. */
  dailyShare: number;
  /** Délka jednoho běhu v minutách; `null` = podle manifestu hry. */
  runMinutes: number | null;
}

/** Hráč, na kterého je křivka cílená: pět dní v týdnu po čtyřiceti minutách. */
const AVERAGE: Player = { daysPerWeek: 5, minutesPerDay: 40, gamesPool: 64, dailyShare: 0.3, runMinutes: null };

const GAMES = catalog.map((entry) => ({
  slug: entry.manifest.slug,
  avgMinutes: entry.manifest.avgSessionMin,
  hasDaily: entry.manifest.modes.some((m) => m.id === 'denni'),
}));

/** Kolik XP hráč nasbírá za `days` dní. */
function xpAfterDays(player: Player, seed: number, days: number): number {
  const rng = lcg(seed);
  const pool = GAMES.slice(0, player.gamesPool);
  const known = new Set<string>();
  const dailyDone = new Set<string>();
  let total = 0;

  for (let day = 0; day < days; day++) {
    if (rng() >= player.daysPerWeek / 7) continue;
    let left = player.minutesPerDay;

    while (left > 0.25) {
      const game = pool[Math.floor(rng() * pool.length)]!;
      const planned = player.runMinutes ?? game.avgMinutes * (0.7 + 0.6 * rng());
      const minutes = Math.min(left, planned);
      left -= minutes;

      const mode = game.hasDaily && rng() < player.dailyShare ? 'denni' : 'klasik';
      const state: RunXpState = {
        firstPlayDone: known.has(game.slug),
        dailyModeDone: dailyDone.has(`${day}:${game.slug}`),
      };
      const ms = minutes * 60_000;
      const result = computeRunXp(
        { gameSlug: game.slug, mode, score: 1_000_000, claimedMs: ms, elapsedMs: ms, overlapMs: 0 },
        state,
      );
      if (!result.qualifies) continue;
      if (result.consumed.firstPlay) known.add(game.slug);
      if (result.consumed.dailyMode) dailyDone.add(`${day}:${game.slug}`);
      total += result.awarded;
    }
  }
  return total;
}

const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const levelAfter = (player: Player, days: number): number =>
  levelForXp(mean(SEEDS.map((seed) => xpAfterDays(player, seed, days))));

describe('tabulka her', () => {
  it('pokrývá každou hru katalogu a nic navíc', () => {
    const slugs = catalog.map((entry) => entry.manifest.slug).sort();
    expect(Object.keys(GAME_XP).sort()).toEqual(slugs);
  });

  it('práh skóre sedí s tím, jak hra skóre počítá', () => {
    for (const { manifest } of catalog) {
      const profile = GAME_XP[manifest.slug]!;
      const hasLow = manifest.modes.some((m) => m.scoring === 'low');
      // Čas/tahy jako skóre: „nula bodů" nic neříká o nečinnosti.
      if (hasLow) expect(profile.minScore, manifest.slug).toBe(0);
      else expect(profile.minScore, manifest.slug).toBeGreaterThan(0);
    }
  });

  it('váhy jsou rozumné a krátký běh není delší než jeho strop', () => {
    for (const [slug, profile] of Object.entries(GAME_XP)) {
      expect(profile.weight, slug).toBeGreaterThanOrEqual(0.4);
      expect(profile.weight, slug).toBeLessThanOrEqual(1.5);
      expect(profile.minSeconds, slug).toBeLessThan(profile.maxRunMinutes * 60);
    }
  });

  it('každá hra se dá odehrát tak, aby XP dala', () => {
    // Typický běh podle manifestu musí projít všemi prahy.
    for (const { manifest } of catalog) {
      const ms = manifest.avgSessionMin * 60_000;
      const result = computeRunXp(
        { gameSlug: manifest.slug, mode: 'klasik', score: 1_000_000, claimedMs: ms, elapsedMs: ms, overlapMs: 0 },
        { firstPlayDone: true, dailyModeDone: true },
      );
      expect(result.qualifies, `${manifest.slug}: ${result.reason}`).toBe(true);
      expect(result.awarded, manifest.slug).toBeGreaterThan(0);
    }
  });
});

describe('ekonomika XP', () => {
  it('průměrný hráč za měsíc nasbírá desítky levelů, za rok kolem padesátého', () => {
    expect(levelAfter(AVERAGE, 30)).toBeGreaterThanOrEqual(15);
    expect(levelAfter(AVERAGE, 30)).toBeLessThanOrEqual(30);
    const year = levelAfter(AVERAGE, 365);
    expect(year).toBeGreaterThanOrEqual(45);
    expect(year).toBeLessThanOrEqual(58);
  }, 60_000);

  it('postup se zpomaluje: druhý rok přidá míň levelů než první', () => {
    const first = levelAfter(AVERAGE, 365);
    const second = levelAfter(AVERAGE, 730) - first;
    expect(second).toBeGreaterThan(0);
    expect(second).toBeLessThan(first);
  }, 60_000);

  it('víc hraní je rychlejší, ale ne násobně: levely jsou geometrické', () => {
    const heavy = levelAfter({ daysPerWeek: 7, minutesPerDay: 120, gamesPool: 64, dailyShare: 0.5, runMinutes: null }, 365);
    const average = levelAfter(AVERAGE, 365);
    expect(heavy).toBeGreaterThan(average);
    // Čtyřnásobek hraní není čtyřnásobek levelů.
    expect(heavy).toBeLessThan(average * 2);
  }, 60_000);

  it('hraní nonstop má fyzikální strop: žádný limit, ale nejde to víc než čas', () => {
    const everyMinute = xpAfterDays(
      { daysPerWeek: 7, minutesPerDay: 1440, gamesPool: 64, dailyShare: 1, runMinutes: 20 }, 1, 1,
    );
    // Nejvyšší váha hry je 1,3: 1440 min × 10 XP × 1,3 plus jednorázové bonusy za 64 her.
    const maxWeight = Math.max(...Object.values(GAME_XP).map((g) => g.weight));
    expect(everyMinute).toBeLessThanOrEqual(1440 * 10 * maxWeight + 64 * 100 + 64 * 50);
    // Za rok nonstop to nedá level 100 (13,8 milionu XP).
    expect(levelAfter({ daysPerWeek: 7, minutesPerDay: 1440, gamesPool: 64, dailyShare: 1, runMinutes: 20 }, 365))
      .toBeLessThan(100);
  }, 60_000);

  it('nový hráč má level 1 hned první den, když si vyzkouší pár her', () => {
    let total = 0;
    // Čtyři nové hry po deseti minutách.
    for (const slug of ['sudoku', 'had', 'zdvojka', 'naklon']) {
      const ms = 10 * 60_000;
      const result = computeRunXp(
        { gameSlug: slug, mode: 'klasik', score: 50, claimedMs: ms, elapsedMs: ms, overlapMs: 0 },
        { firstPlayDone: false, dailyModeDone: true },
      );
      total += result.awarded;
    }
    expect(total).toBeGreaterThan(xpForLevel(5));
    expect(levelForXp(total)).toBeGreaterThanOrEqual(5);
  });
});
