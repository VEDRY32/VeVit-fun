import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { CategoryShelf, categoryColors, categoryNames } from '@vevit-games/ui';
import { catalog, byCategory, bySlug, categoriesInOrder, nonEmptyCategories } from '../lib/catalog.js';
import { loadFavorites, toggleFavorite, loadRecent, type PortalSettings } from '../lib/settings.js';
import {
  EMPTY_MENU, clearReturn, filterGames, gameCount, isFiltered, loadReturn, saveReturn,
  type MenuState,
} from '../lib/menu.js';
import { warmUpGames } from '../lib/attract.js';
import { navigate } from '../lib/router.js';
import { DailyPanel } from '../components/DailyPanel.js';
import { HeroGame } from '../components/HeroGame.js';
import { LazyTile } from '../components/LazyTile.js';
import { MenuFilters } from '../components/MenuFilters.js';
import type { I18n } from '../lib/i18n.js';

/** Hra dne se mění o půlnoci a je pro všechny stejná. */
function gameOfTheDay(): string {
  const today = new Date();
  const days = Math.floor(
    Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) / 86_400_000,
  );
  return catalog[days % catalog.length]!.manifest.slug;
}

export function HomePage({ i18n, settings }: { i18n: I18n; settings: PortalSettings }): JSX.Element {
  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [recent] = useState<string[]>(loadRecent);
  const [returned] = useState(() => loadReturn(categoriesInOrder));
  const [menu, setMenu] = useState<MenuState>(() =>
    returned ? { category: returned.category, quick: returned.quick } : EMPTY_MENU);
  const catalogRef = useRef<HTMLElement>(null);

  const heroSlug = useMemo(gameOfTheDay, []);
  const hero = bySlug(heroSlug)!;
  const games = useMemo(() => filterGames(catalog, menu, favorites), [menu, favorites]);

  // Návrat ze hry: stejné filtry a stejné místo na stránce.
  useLayoutEffect(() => {
    if (returned) window.scrollTo(0, returned.scrollY);
  }, [returned]);
  useEffect(clearReturn, []);
  useEffect(warmUpGames, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.code !== 'Space') return;
      const target = event.target as HTMLElement;
      if (target.matches('input, textarea, button, a, select')) return;
      event.preventDefault();
      navigate(`/${i18n.locale}/${heroSlug}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [heroSlug, i18n.locale]);

  const remember = (): void => saveReturn({ ...menu, scrollY: window.scrollY });

  const onLinkClick = (event: MouseEvent): void => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const href = (event.target as HTMLElement).closest('a')?.getAttribute('href');
    const slug = href?.split('?')[0]!.split('/')[2];
    if (slug && bySlug(slug)) remember();
  };

  const changeMenu = (next: MenuState): void => {
    setMenu(next);
    // Kdo filtruje hluboko v seznamu, má vidět začátek nového výběru.
    const section = catalogRef.current;
    if (section && section.getBoundingClientRect().top < 0) section.scrollIntoView();
  };

  const playRandom = (): void => {
    const pool = games.length > 0 ? games : catalog;
    remember();
    navigate(`/${i18n.locale}/${pool[Math.floor(Math.random() * pool.length)]!.manifest.slug}`);
  };

  const renderTile = (slug: string, showCategory: boolean): JSX.Element | null => {
    const entry = bySlug(slug);
    if (!entry) return null;
    return (
      <LazyTile
        key={slug}
        entry={entry}
        i18n={i18n}
        favorite={favorites.includes(slug)}
        onToggleFavorite={(s) => setFavorites(toggleFavorite(s))}
        showCategory={showCategory}
      />
    );
  };

  return (
    <div className="domu" onClickCapture={onLinkClick}>
      <section className="hero">
        <HeroGame entry={hero} i18n={i18n} reducedMotion={settings.reducedMotion} />
        <DailyPanel i18n={i18n} />
      </section>

      {recent.length > 0 && (
        <CategoryShelf title={i18n.t('home.continue')} locale={i18n.locale}>
          {recent.map((slug) => renderTile(slug, true))}
        </CategoryShelf>
      )}

      <section className="katalog" ref={catalogRef} aria-label={i18n.t('nav.allGames')}>
        <MenuFilters
          i18n={i18n}
          state={menu}
          favorites={favorites}
          onChange={changeMenu}
          onRandom={playRandom}
        />

        <p className="vizualne-skryte" role="status">{gameCount(games.length, i18n.locale)}</p>

        {!isFiltered(menu) && (
          <>
            {favorites.length > 0 && (
              <CategoryShelf title={i18n.t('home.favorites')} locale={i18n.locale}>
                {favorites.map((slug) => renderTile(slug, true))}
              </CategoryShelf>
            )}
            {nonEmptyCategories().map((category) => (
              <CategoryShelf
                key={category}
                title={categoryNames[category][i18n.locale]}
                accent={categoryColors[category]}
                locale={i18n.locale}
                moreHref={`/${i18n.locale}/kategorie/${category}`}
                moreLabel={`${i18n.t('menu.showAll')} (${byCategory(category).length})`}
              >
                {byCategory(category).map((entry) => renderTile(entry.manifest.slug, false))}
              </CategoryShelf>
            ))}
          </>
        )}

        {isFiltered(menu) && (games.length > 0 ? (
          <div className="mrizka">
            {games.map((entry) => renderTile(entry.manifest.slug, menu.category === 'vse'))}
          </div>
        ) : (
          <div className="katalog__prazdno">
            <p>{i18n.t('menu.empty')}</p>
            <button type="button" className="tlacitko" onClick={() => changeMenu(EMPTY_MENU)}>
              {i18n.t('menu.clear')}
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
