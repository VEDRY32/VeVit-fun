/**
 * Výběr her na úvodní stránce: kategorie, rychlé filtry a návrat na stejné
 * místo po odchodu ze hry.
 */

import type { GameCategory, Locale } from '@vevit-games/engine';
import type { CatalogEntry } from './catalog.js';

export const QUICK_FILTERS = ['kratke', 'vic-hracu', 'urovne', 'denni', 'oblibene'] as const;
export type QuickFilter = (typeof QUICK_FILTERS)[number];

/** Partie do téhle délky se počítá jako krátká. */
export const SHORT_SESSION_MIN = 4;

export interface MenuState {
  category: GameCategory | 'vse';
  quick: QuickFilter[];
}

export const EMPTY_MENU: MenuState = { category: 'vse', quick: [] };

export const isFiltered = (state: MenuState): boolean =>
  state.category !== 'vse' || state.quick.length > 0;

function matchesQuick({ manifest }: CatalogEntry, filter: QuickFilter, favorites: string[]): boolean {
  switch (filter) {
    case 'kratke': return manifest.avgSessionMin <= SHORT_SESSION_MIN;
    // Online souboje zatím nejsou spuštěné, počítají se jen hry u jedné obrazovky.
    case 'vic-hracu': return manifest.players.local && manifest.players.max > 1;
    case 'urovne': return manifest.levels != null;
    case 'denni': return manifest.modes.some((mode) => mode.id === 'denni');
    case 'oblibene': return favorites.includes(manifest.slug);
  }
}

/** Filtry se sčítají: hra musí vyhovět všem zapnutým. */
export function filterGames(
  entries: CatalogEntry[], state: MenuState, favorites: string[] = [],
): CatalogEntry[] {
  return entries.filter((entry) =>
    (state.category === 'vse' || entry.manifest.category === state.category)
    && state.quick.every((filter) => matchesQuick(entry, filter, favorites)));
}

/** „1 hra", „3 hry", „68 her". */
export function gameCount(count: number, locale: Locale): string {
  if (locale === 'en') return `${count} ${count === 1 ? 'game' : 'games'}`;
  if (count === 1) return '1 hra';
  return `${count} ${count >= 2 && count <= 4 ? 'hry' : 'her'}`;
}

// --- Návrat ze hry ----------------------------------------------------------

const RETURN_KEY = 'vevit.games.menu';

export interface MenuReturn extends MenuState {
  scrollY: number;
}

/** Uloží výběr před odchodem do hry; platí jen pro tuhle kartu prohlížeče. */
export function saveReturn(value: MenuReturn): void {
  try {
    sessionStorage.setItem(RETURN_KEY, JSON.stringify(value));
  } catch {
    // Bez úložiště začne menu po návratu nahoře a bez filtrů.
  }
}

export function loadReturn(categories: GameCategory[]): MenuReturn | null {
  try {
    const raw = sessionStorage.getItem(RETURN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<MenuReturn>;
    return {
      category: categories.includes(parsed.category as GameCategory) ? parsed.category! : 'vse',
      quick: QUICK_FILTERS.filter((filter) => parsed.quick?.includes(filter)),
      scrollY: typeof parsed.scrollY === 'number' ? parsed.scrollY : 0,
    };
  } catch {
    return null;
  }
}

export function clearReturn(): void {
  try {
    sessionStorage.removeItem(RETURN_KEY);
  } catch {
    // nedostupné úložiště
  }
}
