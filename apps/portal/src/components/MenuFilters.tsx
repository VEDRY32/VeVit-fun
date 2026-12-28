import { categoryColors, categoryNames } from '@vevit-games/ui';
import type { GameCategory } from '@vevit-games/engine';
import { catalog, nonEmptyCategories } from '../lib/catalog.js';
import {
  EMPTY_MENU, QUICK_FILTERS, filterGames, isFiltered,
  type MenuState, type QuickFilter,
} from '../lib/menu.js';
import type { I18n } from '../lib/i18n.js';

export interface MenuFiltersProps {
  i18n: I18n;
  state: MenuState;
  favorites: string[];
  onChange: (next: MenuState) => void;
  onRandom: () => void;
}

/** Lišta nad katalogem: kategorie s počty, rychlé filtry a náhodná hra. */
export function MenuFilters({
  i18n, state, favorites, onChange, onRandom,
}: MenuFiltersProps): JSX.Element {
  const countIn = (category: GameCategory | 'vse'): number =>
    filterGames(catalog, { ...state, category }, favorites).length;

  const toggle = (filter: QuickFilter): void => onChange({
    ...state,
    quick: state.quick.includes(filter)
      ? state.quick.filter((f) => f !== filter)
      : [...state.quick, filter],
  });

  const categoryButton = (category: GameCategory | 'vse', label: string, color?: string): JSX.Element => (
    <button
      key={category}
      type="button"
      className="filtr filtr--kategorie"
      aria-pressed={state.category === category}
      style={color ? { ['--akcent' as string]: color } : undefined}
      onClick={() => onChange({ ...state, category })}
    >
      {label}
      <span className="filtr__pocet tabular">{countIn(category)}</span>
    </button>
  );

  // Oblíbené nemá smysl nabízet, dokud žádné nejsou.
  const quick = QUICK_FILTERS.filter((filter) =>
    filter !== 'oblibene' || favorites.length > 0 || state.quick.includes(filter));

  return (
    <div className="filtry">
      <div className="filtry__rada" role="group" aria-label={i18n.t('nav.categories')}>
        {categoryButton('vse', i18n.t('nav.allGames'))}
        {nonEmptyCategories().map((category) =>
          categoryButton(category, categoryNames[category][i18n.locale], categoryColors[category]))}
      </div>
      <div className="filtry__rada" role="group" aria-label={i18n.t('menu.filters')}>
        <button type="button" className="filtr filtr--nahodna" onClick={onRandom}>
          {i18n.t('menu.random')}
        </button>
        {quick.map((filter) => (
          <button
            key={filter}
            type="button"
            className="filtr"
            aria-pressed={state.quick.includes(filter)}
            onClick={() => toggle(filter)}
          >
            {i18n.t(`menu.filter.${filter}`)}
          </button>
        ))}
        {isFiltered(state) && (
          <button type="button" className="filtr filtr--zrusit" onClick={() => onChange(EMPTY_MENU)}>
            {i18n.t('menu.clear')}
          </button>
        )}
      </div>
    </div>
  );
}
