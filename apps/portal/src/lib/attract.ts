/**
 * Ukázky her pro menu.
 *
 * Modul hry se stahuje, až když je její dlaždice skoro na obrazovce.
 * Zbytek se dotáhne na pozadí, aby hry po první návštěvě fungovaly offline.
 */

import { useEffect, useState, type RefObject } from 'react';
import type { GameModule } from '@vevit-games/engine';
import { bySlug, catalog } from './catalog.js';

export type Attract = NonNullable<GameModule['renderAttract']>;

const loaded = new Map<string, Attract | undefined>();

export function useAttract(slug: string, wanted: boolean): Attract | undefined {
  const [, refresh] = useState(0);

  useEffect(() => {
    if (!wanted || loaded.has(slug)) return;
    let cancelled = false;
    bySlug(slug)?.load().then(
      (module) => {
        loaded.set(slug, module.renderAttract);
        if (!cancelled) refresh((n) => n + 1);
      },
      () => {
        // Hra, která se nenačte, zůstane bez ukázky; příště to zkusíme znovu.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [slug, wanted]);

  return wanted ? loaded.get(slug) : undefined;
}

/** Jak dlouho po otevření menu začít stahovat zbytek her. */
const WARM_UP_DELAY_MS = 4000;

/**
 * Stáhne zbylé hry po jedné, až je menu vykreslené. Service worker si je
 * uloží, takže jdou pak hrát i bez sítě. Vrací funkci, která to zastaví.
 */
export function warmUpGames(): () => void {
  const connection = (navigator as { connection?: { saveData?: boolean } }).connection;
  if (connection?.saveData) return () => {};

  let stopped = false;
  const timer = setTimeout(() => {
    void (async () => {
      for (const { manifest, load } of catalog) {
        if (stopped) return;
        if (loaded.has(manifest.slug)) continue;
        try {
          loaded.set(manifest.slug, (await load()).renderAttract);
        } catch {
          // Bez sítě se zbytek dotáhne příště.
          return;
        }
      }
    })();
  }, WARM_UP_DELAY_MS);

  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

/** Je prvek na obrazovce, nebo do `margin` od ní? */
export function useOnScreen(ref: RefObject<Element>, margin = '0px'): boolean {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[entries.length - 1]!.isIntersecting),
      { rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, margin]);

  return visible;
}
