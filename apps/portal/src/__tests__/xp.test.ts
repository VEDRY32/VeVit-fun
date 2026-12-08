import { describe, expect, it } from 'vitest';
import {
  GAME_XP, MAX_LEVEL, MAX_XP_PER_DAY, XP_TO_MAX_LEVEL, computeRunXp, levelForXp,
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

/** Kolik dní hráči trvá dosáhnout levelu 100 (nebo `maxDays`, když ne). */
function daysToMax(player: Player, seed: number, maxDays = 365 * 12): number {
  const rng = lcg(seed);
  const pool = GAMES.slice(0, player.gamesPool);
  const known = new Set<string>();
  const dailyDone = new Set<string>();
  let total = 0;

  for (let day = 0; day < maxDays; day++) {
    if (rng() >= player.daysPerWeek / 7) continue;

    const gameRaw: Record<string, number> = {};
    let globalPosition = 0;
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
        gameRawToday: gameRaw[game.slug] ?? 0,
        globalPositionToday: globalPosition,
      };
      const ms = minutes * 60_000;
      const result = computeRunXp(
        { gameSlug: game.slug, mode, score: 1_000_000, claimedMs: ms, elapsedMs: ms, overlapMs: 0 },
        state,
      );
      if (!result.qualifies) continue;
      if (result.consumed.firstPlay) known.add(game.slug);
      if (result.consumed.dailyMode) dailyDone.add(`${day}:${game.slug}`);
      gameRaw[game.slug] = state.gameRawToday + result.raw;
      globalPosition += result.afterGameCap;
      total += result.awarded;
    }
    if (total >= XP_TO_MAX_LEVEL) return day + 1;
  }
  return maxDays;
}

const years = (days: number): number => days / 365;
const mean = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length;

const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
const meanYears = (player: Player): number => years(mean(SEEDS.map((seed) => daysToMax(player, seed))));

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
        { firstPlayDone: true, dailyModeDone: true, gameRawToday: 0, globalPositionToday: 0 },
      );
      expect(result.qualifies, `${manifest.slug}: ${result.reason}`).toBe(true);
      expect(result.awarded, manifest.slug).toBeGreaterThan(0);
    }
  });
});

describe('ekonomika XP', () => {
  it('průměrný hráč dojde na level 100 za zhruba sedm let', () => {
    const result = meanYears(AVERAGE);
    expect(result).toBeGreaterThan(6.5);
    expect(result).toBeLessThan(7.5);
  }, 120_000);

  it('víc hraní zrychlí, ale ne násobně: denní strop to omezí', () => {
    const heavy = meanYears({ daysPerWeek: 7, minutesPerDay: 120, gamesPool: 64, dailyShare: 0.5, runMinutes: null });
    // I při dvou hodinách denně každý den to nejde pod tři roky.
    expect(heavy).toBeGreaterThan(3);
    expect(heavy).toBeLessThan(meanYears(AVERAGE));
  }, 120_000);

  it('farmení celý den přes všechny hry nejde pod tři roky', () => {
    const farmer = meanYears({ daysPerWeek: 7, minutesPerDay: 1440, gamesPool: 64, dailyShare: 1, runMinutes: 20 });
    expect(farmer).toBeGreaterThan(MAX_XP_PER_DAY > 0 ? XP_TO_MAX_LEVEL / MAX_XP_PER_DAY / 365 - 0.01 : 0);
    expect(farmer).toBeGreaterThan(3);
  }, 120_000);

  it('farmení jedné hry nepomůže: denní strop hry je nižší než celkový', () => {
    const singleGame = meanYears({ daysPerWeek: 7, minutesPerDay: 1440, gamesPool: 1, dailyShare: 1, runMinutes: 20 });
    const allGames = meanYears({ daysPerWeek: 7, minutesPerDay: 1440, gamesPool: 64, dailyShare: 1, runMinutes: 20 });
    expect(singleGame).toBeGreaterThan(allGames);
    // Nonstop jedna hra vyjde zhruba stejně jako průměrný hráč (a ten spí).
    expect(singleGame).toBeGreaterThan(6);
  }, 120_000);

  it('nejvíc XP za den je 700 a nic ho nepřekročí', () => {
    expect(MAX_XP_PER_DAY).toBe(700);
  });

  it('nový hráč má level 2 hned první den, když si vyzkouší pár her', () => {
    let total = 0;
    let globalPosition = 0;
    // Čtyři nové hry po deseti minutách.
    for (const slug of ['sudoku', 'had', 'zdvojka', 'naklon']) {
      const ms = 10 * 60_000;
      const result = computeRunXp(
        { gameSlug: slug, mode: 'klasik', score: 50, claimedMs: ms, elapsedMs: ms, overlapMs: 0 },
        { firstPlayDone: false, dailyModeDone: true, gameRawToday: 0, globalPositionToday: globalPosition },
      );
      globalPosition += result.afterGameCap;
      total += result.awarded;
    }
    expect(levelForXp(total)).toBeGreaterThanOrEqual(2);
  });

  it('maximální level je 100', () => {
    expect(levelForXp(XP_TO_MAX_LEVEL)).toBe(MAX_LEVEL);
  });
});
