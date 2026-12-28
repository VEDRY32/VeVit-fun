import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { GameManifest, Locale } from '@vevit-games/engine';
import { categoryColors, categoryNames } from '../tokens.js';

export interface GameTileProps {
  manifest: GameManifest;
  locale: Locale;
  href: string;
  /** Počet hráčů online — jen u multiplayeru. */
  onlineCount?: number;
  favorite?: boolean;
  onToggleFavorite?: (slug: string) => void;
  /** Vykreslí samohrající ukázku při najetí myší (desktop). */
  renderAttract?: (canvas: HTMLCanvasElement, t: number) => void;
  size?: 'normal' | 'large';
  /** Název kategorie nad názvem hry — tam, kde se kategorie míchají. */
  showCategory?: boolean;
}

/** „1 hráč", „1–2 hráči", „1–5 hráčů". */
export function playersLabel({ players }: GameManifest, locale: Locale): string {
  // Online souboje zatím nejsou spuštěné: bez hry u jedné obrazovky hraje jeden.
  const max = players.local ? players.max : 1;
  const min = Math.min(players.min, max);
  const range = min === max ? `${max}` : `${min}–${max}`;
  if (locale === 'en') return `${range} ${max === 1 ? 'player' : 'players'}`;
  return `${range} ${max === 1 ? 'hráč' : max <= 4 ? 'hráči' : 'hráčů'}`;
}

function levelsLabel(count: number, locale: Locale): string {
  if (locale === 'en') return `${count} ${count === 1 ? 'level' : 'levels'}`;
  return `${count} ${count === 1 ? 'úroveň' : count <= 4 ? 'úrovně' : 'úrovní'}`;
}

function favoriteLabel(title: string, favorite: boolean, locale: Locale): string {
  if (locale === 'en') return favorite ? `Remove ${title} from favorites` : `Add ${title} to favorites`;
  return favorite ? `Odebrat ${title} z oblíbených` : `Přidat ${title} do oblíbených`;
}

/**
 * Dlaždice hry — tvar herní kazety se zkoseným rohem a spodním pruhem
 * v barvě kategorie. Na desktopu při najetí rozběhne attract smyčku,
 * jinak drží statický obrázek. Bez plošných šedých stínů; zvýraznění
 * je rozsvícený okraj v barvě hry.
 */
export function GameTile({
  manifest, locale, href, onlineCount, favorite = false,
  onToggleFavorite, renderAttract, size = 'normal', showCategory = false,
}: GameTileProps): JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hovered, setHovered] = useState(false);
  const accent = categoryColors[manifest.category];

  // Statický snímek se nekreslí v čase 0: většina ukázek tam teprve začíná
  // a dlaždice by zůstala prázdná. Tohle je okamžik, kdy už je co vidět.
  const STATIC_FRAME_SECONDS = 1.8;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !renderAttract) return;

    // Bez najetí stačí jeden statický snímek — smyčka v každé dlaždici
    // by na stránce s padesáti hrami sežrala celý procesor.
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!hovered || reduced) {
      renderAttract(canvas, STATIC_FRAME_SECONDS);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const frame = (now: number): void => {
      renderAttract(canvas, (now - start) / 1000);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [hovered, renderAttract]);

  const style = {
    '--akcent': accent,
  } as CSSProperties;

  return (
    <article
      className={`dlazdice ${size === 'large' ? 'dlazdice--velka' : ''}`}
      style={style}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <a className="dlazdice__odkaz" href={href}>
        <span className="dlazdice__plocha">
          <canvas ref={canvasRef} width={480} height={300} aria-hidden="true" />
        </span>
        <span className="dlazdice__telo">
          {showCategory && (
            <span className="dlazdice__kategorie">{categoryNames[manifest.category][locale]}</span>
          )}
          <span className="dlazdice__nazev">{manifest.title[locale]}</span>
          <span className="dlazdice__popis">{manifest.tagline[locale]}</span>
          <span className="dlazdice__udaje tabular">
            <span>{manifest.avgSessionMin} min</span>
            {manifest.players.local && <span>{playersLabel(manifest, locale)}</span>}
            {manifest.levels && (
              <span>{levelsLabel(manifest.levels.count, locale)}</span>
            )}
            {!manifest.controls.touch && (
              <span className="dlazdice__klavesnice">
                {locale === 'cs' ? 'Jen s klávesnicí' : 'Keyboard only'}
              </span>
            )}
            {onlineCount != null && (
              <span className="dlazdice__online">{onlineCount} online</span>
            )}
          </span>
        </span>
        <span className="dlazdice__pruh" aria-hidden="true" />
      </a>

      {onToggleFavorite && (
        <button
          type="button"
          className="dlazdice__srdce"
          aria-pressed={favorite}
          onClick={() => onToggleFavorite(manifest.slug)}
        >
          <span aria-hidden="true">{favorite ? '♥' : '♡'}</span>
          <span className="vizualne-skryte">
            {favoriteLabel(manifest.title[locale], favorite, locale)}
          </span>
        </button>
      )}
    </article>
  );
}
