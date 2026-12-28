import { useMemo, useRef, useEffect } from 'react';
import { bySlug } from '../lib/catalog.js';
import { useAttract } from '../lib/attract.js';
import { challengesFor, currentStreak, progressToday, dayNumber } from '../lib/daily.js';
import type { I18n } from '../lib/i18n.js';

/** Malý obrázek hry vedle názvu výzvy. */
function Thumbnail({ slug }: { slug: string }): JSX.Element {
  const ref = useRef<HTMLCanvasElement>(null);
  const render = useAttract(slug, true);
  useEffect(() => {
    // Stejný okamžik jako u dlaždic: v čase 0 bývá ukázka prázdná.
    if (ref.current && render) render(ref.current, 1.8);
  }, [render]);
  return <canvas ref={ref} className="vyzvy__obrazek" width={320} height={200} aria-hidden="true" />;
}

/**
 * Panel denních výzev na domovské stránce.
 *
 * Ukazuje tři dnešní hry, které jsou hotové, a sérii dní. Série je to
 * hlavní, co vrací hráče zpátky, takže má vlastní místo, ne poznámku pod čarou.
 */
export function DailyPanel({ i18n }: { i18n: I18n }): JSX.Element {
  const challenges = useMemo(() => challengesFor(), []);
  const streak = useMemo(() => currentStreak(), []);
  const progress = useMemo(() => progressToday(), []);
  const day = useMemo(() => dayNumber(), []);

  return (
    <aside className="vyzvy">
      <header className="vyzvy__hlavicka">
        <h2 className="vyzvy__nazev">{i18n.t('home.daily')}</h2>
        <span className="vyzvy__cislo tabular">#{day}</span>
      </header>

      <p className="vyzvy__popis">{i18n.t('home.dailyBody')}</p>

      {challenges.length === 0 ? (
        <p className="vyzvy__popis">{i18n.t('home.dailyEmpty')}</p>
      ) : (
        <ul className="vyzvy__seznam">
          {challenges.map((challenge) => (
            <li key={challenge.slug}>
              <a
                href={`/${i18n.locale}/${challenge.slug}?rezim=denni`}
                className={challenge.done ? 'je-hotovo' : ''}
              >
                <Thumbnail slug={challenge.slug} />
                <span className="vyzvy__hra">
                  {bySlug(challenge.slug)?.manifest.title[i18n.locale]}
                </span>
                {challenge.score != null && (
                  <span className="vyzvy__skore tabular">{challenge.score}</span>
                )}
                <span className="vyzvy__stav" aria-hidden="true">
                  {challenge.done ? '✓' : ''}
                </span>
              </a>
            </li>
          ))}
        </ul>
      )}

      <footer className="vyzvy__pata">
        <span className="tabular">
          {i18n.t('home.dailyDone', { done: progress.done, total: progress.total })}
        </span>
        {streak > 0 && (
          <span className="vyzvy__serie tabular">
            {i18n.t('home.streak')} {streak} 🔥
          </span>
        )}
      </footer>
    </aside>
  );
}
