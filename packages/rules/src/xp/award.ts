/**
 * Výpočet XP za jeden hodnocený běh.
 *
 * Čistá funkce bez přístupu k databázi: stav (kolik už hráč dnes dostal,
 * jestli hru už zná) přijde zvenku a výsledek se zapíše zase venku. Díky
 * tomu jde celá ekonomika ověřit simulací v testech.
 *
 * Denní strop neexistuje. Farmení brání:
 *  1. čas měří server, ne klient (`elapsedMs`);
 *  2. běh se nepočítá, dokud není dost dlouhý a bez bodů — pokud je
 *     skóre pro hru měřítkem aktivity (`minSeconds`, `minScore`);
 *  3. jeden běh je započítán nejvýš `maxRunMinutes`;
 *  4. čas, který už byl hráči započítán jinde, se nepočítá znovu (`overlapMs`)
 *     — deset otevřených karet nevydělá desetkrát víc;
 *  5. každý další level je o 10 % dražší (viz `curve.ts`), takže tempo
 *     nonstop hraní s rostoucím levelem klesá.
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
}

export interface RunXpResult {
  qualifies: boolean;
  /** Proč běh XP nedává (jen když `qualifies` je `false`). */
  reason?: 'neznama-hra' | 'rezim-bez-xp' | 'neplatny-vstup' | 'kratky-beh' | 'bez-bodu';
  /** Započítaná doba hry v ms. */
  creditedMs: number;
  parts: { time: number; firstPlay: number; dailyMode: number };
  /** Součet částí před zaokrouhlením. */
  raw: number;
  /** Co se hráči skutečně připíše (celé číslo). */
  awarded: number;
  consumed: { firstPlay: boolean; dailyMode: boolean };
}

const ZERO: Omit<RunXpResult, 'qualifies' | 'reason'> = {
  creditedMs: 0,
  parts: { time: 0, firstPlay: 0, dailyMode: 0 },
  raw: 0,
  awarded: 0,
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

  const awarded = Math.floor(raw);

  return {
    qualifies: true,
    creditedMs,
    parts,
    raw,
    awarded,
    consumed: { firstPlay: parts.firstPlay > 0, dailyMode: parts.dailyMode > 0 },
  };
}
