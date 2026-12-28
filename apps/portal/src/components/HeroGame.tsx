import { useEffect, useRef } from 'react';
import { categoryColors, categoryNames, playersLabel } from '@vevit-games/ui';
import type { CatalogEntry } from '../lib/catalog.js';
import { useAttract, useOnScreen } from '../lib/attract.js';
import type { I18n } from '../lib/i18n.js';

/** Hra dne: běžící ukázka, o co ve hře jde, a tlačítko, které ji spustí. */
export function HeroGame({
  entry, i18n, reducedMotion,
}: { entry: CatalogEntry; i18n: I18n; reducedMotion: boolean }): JSX.Element {
  const { manifest } = entry;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const render = useAttract(manifest.slug, true);
  const visible = useOnScreen(canvasRef);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !render || !visible) return;

    if (reducedMotion) {
      // Stejně jako u dlaždic: v čase 0 většina ukázek ještě nic nenakreslí.
      render(canvas, 1.8);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const frame = (now: number): void => {
      render(canvas, (now - start) / 1000);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [render, visible, reducedMotion]);

  return (
    <a
      className="hero__plocha"
      href={`/${i18n.locale}/${manifest.slug}`}
      style={{ ['--akcent' as string]: categoryColors[manifest.category] }}
    >
      <span className="hero__popisek">
        <span className="hero__stitek">{i18n.t('home.gameOfDay')}</span>
        <span className="hero__nazev">{manifest.title[i18n.locale]}</span>
        <span className="hero__text">{manifest.tagline[i18n.locale]}</span>
        <span className="hero__udaje tabular">
          <span>{categoryNames[manifest.category][i18n.locale]}</span>
          <span>{manifest.avgSessionMin} min</span>
          <span>{playersLabel(manifest, i18n.locale)}</span>
        </span>
        <span className="hero__akce">
          <span className="tlacitko tlacitko--hlavni hero__hrat">{i18n.t('game.play')}</span>
          <span className="hero__vyzva">{i18n.t('home.heroHint')}</span>
        </span>
      </span>
      <span className="hero__ukazka">
        <canvas ref={canvasRef} width={960} height={540} aria-hidden="true" />
      </span>
    </a>
  );
}
