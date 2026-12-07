import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'skladnik',
  title: { cs: 'Skladník', en: 'Warehouse' },
  tagline: {
    cs: 'Natlač bedny na vyznačená místa. Táhnout je neumíš — jeden špatný posun a bedna uvízne.',
    en: 'Push every crate onto a marked spot. You cannot pull — one bad push and a crate is stuck.',
  },
  category: 'logika',
  tags: ['bedny', 'úrovně', 'přemýšlení'],
  modes: [{ id: 'klasik', name: { cs: 'Úrovně', en: 'Levels' }, ranked: false, scoring: 'low', unit: 'moves' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 560, height: 560 },
  orientation: 'any',
  avgSessionMin: 6,
  difficulty: 3,
  rulesVersion: 1,
  // Počet hlídá apps/portal/src/__tests__/levels.test.ts.
  levels: { count: 30 },
};
