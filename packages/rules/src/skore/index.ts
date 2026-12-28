/**
 * Směr skóre: ve kterých režimech vyhrává nižší výsledek (čas, tahy, rány).
 *
 * Server manifesty her nenačítá, proto má seznam tady. Shodu s manifesty
 * hlídá test `apps/api/src/__tests__/zebricky.test.ts`.
 */

export type Scoring = 'high' | 'low';

const LOW_MODES: Readonly<Record<string, readonly string[]>> = {
  cara: ['postup'],
  'hledac-min': ['zacatecnik', 'pokrocily', 'expert', 'bez-hadani', 'denni'],
  kostka: ['klasik'],
  kostkopad: ['sprint40'],
  lode: ['stredni', 'lehka', 'tezka', 'dva'],
  'mahjong-paskovani': ['klasik', 'denni'],
  'malovane-krizovky': ['motivy', 'male', 'stredni', 'velke', 'denni'],
  minigolf: ['hriste'],
  mosty: ['stredni', 'male', 'velke', 'denni'],
  okruh: ['mestsky', 'lesni', 'denni'],
  osmismerka: ['klasik', 'denni'],
  ovcak: ['postup'],
  ozvena: ['postup'],
  paprsek: ['klasik'],
  pasiansy: ['freecell'],
  petipismenka: ['denni', 'nekonecny', 'tezky'],
  pexeso: ['mala', 'stredni', 'velka'],
  skladnik: ['klasik'],
  spojovacka: ['stredni', 'male', 'velke', 'denni'],
  sudoku: ['velmi-lehka', 'lehka', 'stredni', 'tezka', 'velmi-tezka', 'soucty-lehke', 'soucty', 'denni'],
  tocenka: ['tri', 'dva', 'ctyri', 'denni'],
};

/** Neznámá hra nebo režim se řadí jako body, tedy od nejvyššího. */
export function scoringFor(gameSlug: string, mode: string): Scoring {
  return Object.hasOwn(LOW_MODES, gameSlug) && LOW_MODES[gameSlug]!.includes(mode) ? 'low' : 'high';
}

/**
 * Režimy bez žebříčku (D-028): každá úroveň je jinak těžká, takže by ve
 * společném pořadí vedla nejlehčí. Hodnotí se hvězdičkami, XP zůstává.
 */
const NO_LEADERBOARD: Readonly<Record<string, readonly string[]>> = {
  'malovane-krizovky': ['motivy'],
  paprsek: ['klasik'],
  skladnik: ['klasik'],
};

export function hasLeaderboard(gameSlug: string, mode: string): boolean {
  return !(Object.hasOwn(NO_LEADERBOARD, gameSlug) && NO_LEADERBOARD[gameSlug]!.includes(mode));
}
