import { useEffect, useState, type FormEvent } from 'react';
import type { Locale } from '@vevit-games/engine';
import { categoryNames } from '@vevit-games/ui';
import { loginHref, navigate } from '../lib/router.js';
import { nonEmptyCategories } from '../lib/catalog.js';
import type { I18n } from '../lib/i18n.js';
import { fetchXpMe, type XpMe } from '../lib/api.js';

export function Header({
  i18n, locale, searchQuery,
}: {
  i18n: I18n;
  locale: Locale;
  /** Dotaz ze stránky hledání; jinde `null`. */
  searchQuery: string | null;
}): JSX.Element {
  const [query, setQuery] = useState(searchQuery ?? '');
  const [menuOpen, setMenuOpen] = useState(false);
  // `null` = nepřihlášen; dokud se neví, tlačítko se neukazuje (neproblikne přihlášeným).
  const [me, setMe] = useState<XpMe | null | undefined>(undefined);
  useEffect(() => { void fetchXpMe().then(setMe); }, []);

  // Adresa je pravda (tlačítko zpět), ale rozepsanou mezeru na konci nemaže.
  useEffect(() => {
    setQuery((current) => (current.trim() === (searchQuery ?? '') ? current : searchQuery ?? ''));
  }, [searchQuery]);

  const searchHref = (text: string): string => `/${locale}/hledat?q=${encodeURIComponent(text)}`;

  /** Výsledky se ukazují už při psaní; do historie se zapíše jen první písmeno. */
  const type = (value: string): void => {
    setQuery(value);
    const text = value.trim();
    const searching = searchQuery !== null;
    if (text === (searchQuery ?? '')) return;
    if (text.length > 0) navigate(searchHref(text), { replace: searching });
    else if (searching) navigate(`/${locale}/`, { replace: true });
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    // Výsledky už jsou na stránce; na telefonu stačí schovat klávesnici.
    if (query.trim().length > 0) (document.activeElement as HTMLElement | null)?.blur();
  };

  return (
    <header className="hlavicka">
      <a className="hlavicka__znacka" href={`/${locale}/`}>
        <span className="hlavicka__logo" aria-hidden="true">
          <span /><span /><span /><span />
        </span>
        VeVit Games
      </a>

      <form className="hlavicka__hledani" role="search" onSubmit={submit}>
        <label className="vizualne-skryte" htmlFor="hledat">{i18n.t('nav.search')}</label>
        <input
          id="hledat"
          type="search"
          placeholder={i18n.t('nav.search')}
          value={query}
          onChange={(e) => type(e.target.value)}
        />
      </form>

      <nav className="hlavicka__nav">
        <div className="hlavicka__kategorie">
          <button
            type="button"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {i18n.t('nav.categories')}
          </button>
          {menuOpen && (
            <ul className="hlavicka__rozbal" onMouseLeave={() => setMenuOpen(false)}>
              {nonEmptyCategories().map((category) => (
                <li key={category}>
                  <a href={`/${locale}/kategorie/${category}`} onClick={() => setMenuOpen(false)}>
                    {categoryNames[category][locale]}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        {!me && <a href={`/${locale}/profil`}>{i18n.t('nav.profile')}</a>}
        <a href={`/${locale}/nastaveni`}>{i18n.t('nav.settings')}</a>
        {me && (
          <a
            className="hlavicka__ucet"
            href={`/${locale}/profil`}
            aria-label={`${i18n.t('nav.profile')}: ${me.nickname}, ${i18n.t('xp.level', { level: me.level })}`}
          >
            <span className="hlavicka__avatar" aria-hidden="true">
              {([...me.nickname][0] ?? '?').toUpperCase()}
            </span>
            <span className="hlavicka__jmeno">{me.nickname}</span>
            <span className="hlavicka__level tabular">{i18n.t('xp.level', { level: me.level })}</span>
          </a>
        )}
        {me === null && (
          <a
            className="hlavicka__prihlasit"
            // Ve vývoji není vevit.cz, přihlášení je na profilu; v produkci rovnou na SSO.
            href={import.meta.env.DEV ? `/${locale}/profil` : loginHref()}
          >
            {i18n.t('nav.login')}
          </a>
        )}
      </nav>
    </header>
  );
}
