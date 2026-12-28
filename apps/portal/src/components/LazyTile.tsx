import { useEffect, useRef, useState } from 'react';
import { GameTile } from '@vevit-games/ui';
import type { CatalogEntry } from '../lib/catalog.js';
import { useAttract, useOnScreen } from '../lib/attract.js';
import type { I18n } from '../lib/i18n.js';

export interface LazyTileProps {
  entry: CatalogEntry;
  i18n: I18n;
  favorite: boolean;
  onToggleFavorite: (slug: string) => void;
  showCategory?: boolean;
}

/** Dlaždice, která si ukázku hry stáhne, až když se k ní hráč blíží. */
export function LazyTile({
  entry, i18n, favorite, onToggleFavorite, showCategory,
}: LazyTileProps): JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  const near = useOnScreen(ref, '300px');
  const [wanted, setWanted] = useState(false);
  useEffect(() => {
    if (near) setWanted(true);
  }, [near]);

  const { slug } = entry.manifest;
  return (
    <div className="lina-dlazdice" ref={ref}>
      <GameTile
        manifest={entry.manifest}
        locale={i18n.locale}
        href={`/${i18n.locale}/${slug}`}
        favorite={favorite}
        onToggleFavorite={onToggleFavorite}
        renderAttract={useAttract(slug, wanted)}
        showCategory={showCategory}
      />
    </div>
  );
}
