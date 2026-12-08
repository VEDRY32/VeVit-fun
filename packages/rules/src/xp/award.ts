/**
 * Výpočet XP za jeden hodnocený běh.
 *
 * Čistá funkce bez přístupu k databázi: stav (kolik už hráč dnes dostal,
 * jestli hru už zná) přijde zvenku a výsledek se zapíše zase venku. Díky
 * tomu jde celá ekonomika ověřit simulací v testech.
 *
 * Proti farmení tu pracuje šest vrstev, každá zastaví jiný způsob:
 *  1. čas měří server, ne klient (`elapsedMs`);
 *  2. běh se nepočítá, dokud není dost dlouhý a bez bodů — pokud je
 *     skóre pro hru měřítkem aktivity (`minSeconds`, `minScore`);
 *  3. jeden běh je započítán nejvýš `maxRunMinutes`;
 *  4. čas, který už byl hráči započítán jinde, se nepočítá znovu (`overlapMs`)
 *     — deset otevřených karet nevydělá desetkrát víc;
 *  5. denní strop na hru: po vyčerpání sazba klesne a pak je nulová;
 *  6. denní strop celkem, stejného tvaru.
 */

import { GAME_XP, NO_XP_MODES } from './games.js';

/** XP za minutu hry s váhou 1. */
export const BASE_XP_PER_MINUTE = 10;
/** Jednorázová odměna za první hodnocený běh v nové hře. */
export const FIRST_PLAY_BONUS = 100;
/** Odměna za denní výzvu; jednou za hru a den. */
export const DAILY_MODE_BONUS = 50;
export const DAILY_MODE_ID = 'denni';

/** Rezerva na zpoždění sítě mezi skutečným koncem hry a odesláním. */
export const TIME_TOLERANCE_MS = 3000;

export interface DailyTier {
  /** Horní hranice pásma (v surových XP za den). */
  upTo: number;
  /** Jaký díl z XP v tomhle pásmu se vyplatí. */
  rate: number;
}

/** Strop na jednu hru: 300 naplno, dalších 200 za 15 %, pak nic. */
export const GAME_DAILY_TIERS: readonly DailyTier[] = [
  { upTo: 300, rate: 1 },
  { upTo: 500, rate: 0.15 },
  { upTo: Number.POSITIVE_INFINITY, rate: 0 },
];

/** Strop přes všechny hry: 600 naplno, dalších 500 za 20 %, pak nic. */
export const GLOBAL_DAILY_TIERS: readonly DailyTier[] = [
  { upTo: 600, rate: 1 },
  { upTo: 1100, rate: 0.2 },
  { upTo: Number.POSITIVE_INFINITY, rate: 0 },
];

/** Nejvíc XP, které jde za jeden den vydělat. */
export const MAX_XP_PER_DAY = 600 + 0.2 * (1100 - 600);

/**
 * Kolik z `amount` XP se vyplatí, když hráč už stojí na pozici `from`
 * a pásma se řídí `tiers` (hranice se násobí `scale`).
 */
export function throughTiers(
  tiers: readonly DailyTier[], from: number, amount: number, scale = 1,
): number {
  let position = from;
  let left = amount;
  let paid = 0;
  for (const tier of tiers) {
    const upTo = tier.upTo * scale;
    if (position >= upTo) continue;
    const take = Math.min(left, upTo - position);
    paid += take * tier.rate;
    position += take;
    left -= take;
    if (left <= 0) break;
  }
  return paid;
}

export interface RunXpInput {
  gameSlug: string;
  mode: string;
  score: number;
  /** Délka běhu, jak ji tvrdí klient. */
  claimedMs: number;
  /** Doba od `runs/start` do `runs/submit` podle serveru. */
  elapsedMs: number;
  /** Kolik začátku běhu už hráči bylo započítáno jiným během. */
  overlapMs: number;
}

export interface RunXpState {
  /** Už hráč dostal odměnu za první běh v téhle hře? */
  firstPlayDone: boolean;
  /** Už dostal dnes odměnu za denní výzvu v téhle hře? */
  dailyModeDone: boolean;
  /** Surová XP, která mu dnes v téhle hře už naskočila. */
  gameRawToday: number;
  /** Součet XP po herních stropech přes všechny dnešní hry. */
  globalPositionToday: number;
}

export interface RunXpResult {
  qualifies: boolean;
  /** Proč běh XP nedává (jen když `qualifies` je `false`). */
  reason?: 'neznama-hra' | 'rezim-bez-xp' | 'neplatny-vstup' | 'kratky-beh' | 'bez-bodu';
  /** Započítaná doba hry v ms. */
  creditedMs: number;
  parts: { time: number; firstPlay: number; dailyMode: number };
  /** Součet částí před stropy. */
  raw: number;
  /** Po stropu hry. */
  afterGameCap: number;
  /** Co se hráči skutečně připíše (celé číslo). */
  awarded: number;
  /** Utnul denní strop něco z toho, co hráč vydělal? */
  capped: boolean;
  consumed: { firstPlay: boolean; dailyMode: boolean };
}

const ZERO: Omit<RunXpResult, 'qualifies' | 'reason'> = {
  creditedMs: 0,
  parts: { time: 0, firstPlay: 0, dailyMode: 0 },
  raw: 0,
  afterGameCap: 0,
  awarded: 0,
  capped: false,
  consumed: { firstPlay: false, dailyMode: false },
};

const reject = (reason: NonNullable<RunXpResult['reason']>): RunXpResult => ({
  qualifies: false, reason, ...ZERO,
});

export function computeRunXp(input: RunXpInput, state: RunXpState): RunXpResult {
  const profile = GAME_XP[input.gameSlug];
  if (!profile) return reject('neznama-hra');
  if (NO_XP_MODES.has(input.mode)) return reject('rezim-bez-xp');

  const numbers = [input.score, input.claimedMs, input.elapsedMs, input.overlapMs];
  if (numbers.some((n) => !Number.isFinite(n)) || input.claimedMs <= 0 || input.elapsedMs <= 0
    || input.overlapMs < 0 || input.score < 0) {
    return reject('neplatny-vstup');
  }

  if (input.claimedMs < profile.minSeconds * 1000) return reject('kratky-beh');
  if (profile.minScore > 0 && input.score < profile.minScore) return reject('bez-bodu');

  // Klient nemůže hrát déle, než od startu uplynulo (plus rezerva na síť).
  const playedMs = Math.min(input.claimedMs, input.elapsedMs + TIME_TOLERANCE_MS, profile.maxRunMinutes * 60_000);
  const creditedMs = Math.max(0, playedMs - input.overlapMs);

  const parts = {
    time: profile.weight * BASE_XP_PER_MINUTE * (creditedMs / 60_000),
    firstPlay: state.firstPlayDone ? 0 : FIRST_PLAY_BONUS,
    dailyMode: input.mode === DAILY_MODE_ID && !state.dailyModeDone ? DAILY_MODE_BONUS : 0,
  };
  const raw = parts.time + parts.firstPlay + parts.dailyMode;

  const afterGameCap = throughTiers(GAME_DAILY_TIERS, state.gameRawToday, raw, profile.capFactor ?? 1);
  const paid = throughTiers(GLOBAL_DAILY_TIERS, state.globalPositionToday, afterGameCap);
  const awarded = Math.floor(paid);

  return {
    qualifies: true,
    creditedMs,
    parts,
    raw,
    afterGameCap,
    awarded,
    capped: awarded < Math.floor(raw),
    consumed: { firstPlay: parts.firstPlay > 0, dailyMode: parts.dailyMode > 0 },
  };
}
