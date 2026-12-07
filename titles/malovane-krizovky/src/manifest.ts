import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'malovane-krizovky',
  title: { cs: 'Malované křížovky', en: 'Picture Cross' },
  tagline: {
    cs: 'Čísla u řádků a sloupců prozradí, která pole vybarvit. Z nich vyleze obrázek.',
    en: 'Numbers beside each row and column tell which cells to paint. A picture appears.',
  },
  category: 'logika',
  tags: ['obrázky', 'dedukce', 'úrovně'],
  modes: [
    { id: 'motivy', name: { cs: 'Obrázky', en: 'Pictures' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'male', name: { cs: 'Náhodná 8×8', en: 'Random 8×8' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'stredni', name: { cs: 'Náhodná 10×10', en: 'Random 10×10' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'velke', name: { cs: 'Náhodná 15×15', en: 'Random 15×15' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'denni', name: { cs: 'Denní výzva', en: 'Daily' }, ranked: false, scoring: 'low', unit: 'ms' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 560, height: 620 },
  orientation: 'portrait',
  avgSessionMin: 7,
  difficulty: 2,
  rulesVersion: 1,
  // Počet hlídá apps/portal/src/__tests__/levels.test.ts. Manifest nesmí
  // importovat pravidla — skončila by v hlavním balíku katalogu.
  levels: { count: 12, mode: 'motivy' },
};
