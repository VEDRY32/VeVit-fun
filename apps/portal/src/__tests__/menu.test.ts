import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { catalog, categoriesInOrder } from '../lib/catalog.js';
import {
  EMPTY_MENU, SHORT_SESSION_MIN, clearReturn, filterGames, gameCount, isFiltered,
  loadReturn, saveReturn,
} from '../lib/menu.js';

const slugs = (...args: Parameters<typeof filterGames>): string[] =>
  filterGames(...args).map((entry) => entry.manifest.slug);

describe('filtry menu', () => {
  it('bez filtrů vrátí celý katalog', () => {
    expect(filterGames(catalog, EMPTY_MENU)).toHaveLength(catalog.length);
    expect(isFiltered(EMPTY_MENU)).toBe(false);
  });

  it('kategorie dohromady dají celý katalog', () => {
    const total = categoriesInOrder.reduce(
      (sum, category) => sum + filterGames(catalog, { category, quick: [] }).length, 0);
    expect(total).toBe(catalog.length);
  });

  it('filtry se sčítají', () => {
    const both = filterGames(catalog, { category: 'spolu', quick: ['kratke', 'vic-hracu'] });
    expect(both.length).toBeGreaterThan(0);
    for (const { manifest } of both) {
      expect(manifest.category).toBe('spolu');
      expect(manifest.avgSessionMin).toBeLessThanOrEqual(SHORT_SESSION_MIN);
      expect(manifest.players.local).toBe(true);
      expect(manifest.players.max).toBeGreaterThan(1);
    }
  });

  it('každý rychlý filtr něco najde a něco vyřadí', () => {
    for (const filter of ['kratke', 'vic-hracu', 'urovne', 'denni'] as const) {
      const found = filterGames(catalog, { category: 'vse', quick: [filter] });
      expect(found.length, filter).toBeGreaterThan(0);
      expect(found.length, filter).toBeLessThan(catalog.length);
    }
  });

  it('oblíbené bere ze seznamu hráče', () => {
    expect(slugs(catalog, { category: 'vse', quick: ['oblibene'] }, ['had'])).toEqual(['had']);
    expect(slugs(catalog, { category: 'vse', quick: ['oblibene'] })).toEqual([]);
  });
});

describe('gameCount', () => {
  it('skloňuje česky', () => {
    expect([1, 2, 4, 5, 0, 68].map((n) => gameCount(n, 'cs')))
      .toEqual(['1 hra', '2 hry', '4 hry', '5 her', '0 her', '68 her']);
  });
});

describe('návrat ze hry', () => {
  beforeEach(() => {
    const map = new Map<string, string>();
    (globalThis as { sessionStorage?: unknown }).sessionStorage = {
      getItem: (key: string) => map.get(key) ?? null,
      setItem: (key: string, value: string) => void map.set(key, value),
      removeItem: (key: string) => void map.delete(key),
    };
  });
  afterEach(() => {
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  });

  it('vrátí uložené filtry i místo a po smazání nic', () => {
    saveReturn({ category: 'karty', quick: ['kratke'], scrollY: 420 });
    expect(loadReturn(categoriesInOrder)).toEqual({ category: 'karty', quick: ['kratke'], scrollY: 420 });
    clearReturn();
    expect(loadReturn(categoriesInOrder)).toBeNull();
  });

  it('neznámé hodnoty zahodí', () => {
    sessionStorage.setItem('vevit.games.menu', '{"category":"xx","quick":["yy"],"scrollY":"a"}');
    expect(loadReturn(categoriesInOrder)).toEqual({ category: 'vse', quick: [], scrollY: 0 });
    sessionStorage.setItem('vevit.games.menu', 'rozbité');
    expect(loadReturn(categoriesInOrder)).toBeNull();
  });
});
