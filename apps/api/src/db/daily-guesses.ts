/**
 * Pravidla pro tipy denní slovní hry (D-027).
 *
 * Čistá funkce bez databáze: obě úložiště ji volají pod zámkem hráče, takže
 * se limit a převod tipů po přihlášení chovají všude stejně.
 */

import type { LetterResult } from '@vevit-games/rules/petipismenka';

export interface DailyGuess {
  guess: string;
  results: LetterResult[];
  /** Kdy tip padl (ms od epochy). */
  at: number;
}

/** Uložený tip hosta; `movedTo` je účet, který ho převzal. */
export interface GuestGuess extends DailyGuess { movedTo: string | null }

export interface DailyPlayer {
  /** Id účtu, nebo `null` u hosta. */
  userId: string | null;
  /** Id z podepsané cookie hosta. Přihlášenému se z něj převezmou dřívější tipy. */
  guestId: string | null;
}

export interface DailyPlay {
  guesses: DailyGuess[];
  /**
   * `ok`: tip je uložený (i dřív, opakovaný požadavek); nebo se jen četlo.
   * `konec`: hra je dohraná a tip se nezapočítal.
   * `prevedeno`: host už tipy předal účtu a bez přihlášení nehraje.
   */
  status: 'ok' | 'konec' | 'prevedeno';
}

export interface DailyPlan extends DailyPlay {
  /** Kolik tipů z konce `guesses` je nových a má se uložit. */
  append: number;
  /** Označit tipy hosta jako převzaté účtem. */
  claimGuest: boolean;
}

export const isWin = (guess: Pick<DailyGuess, 'results'>): boolean =>
  guess.results.every((r) => r === 'correct');

export const isFinished = (guesses: readonly DailyGuess[], max: number): boolean =>
  guesses.length >= max || guesses.some(isWin);

export function planDaily(input: {
  isUser: boolean;
  /** Tipy účtu v pořadí; u hosta prázdné. */
  user: readonly DailyGuess[];
  guest: readonly GuestGuess[];
  next?: DailyGuess;
  max: number;
}): DailyPlan {
  const { isUser, guest, next, max } = input;
  const moved = guest.some((g) => g.movedTo !== null);
  if (!isUser && moved) return { guesses: [], status: 'prevedeno', append: 0, claimGuest: false };

  const guesses: DailyGuess[] = [...(isUser ? input.user : guest)];
  const before = guesses.length;
  const add = (g: DailyGuess): void => {
    if (isFinished(guesses, max) || guesses.some((old) => old.guess === g.guess)) return;
    guesses.push({ guess: g.guess, results: g.results, at: g.at });
  };

  // Tipy účtu mají přednost a nemění se; hostovy se přidají za ně do limitu.
  const claimGuest = isUser && guest.length > 0 && !moved;
  if (claimGuest) guest.forEach(add);
  if (next) add(next);

  const stored = !next || guesses.some((g) => g.guess === next.guess);
  return { guesses, status: stored ? 'ok' : 'konec', append: guesses.length - before, claimGuest };
}
