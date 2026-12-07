import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'paprsek',
  title: { cs: 'Paprsek', en: 'Beam' },
  tagline: {
    cs: 'Natáčej zrcadla a doveď barevné paprsky do cílů. Sklo paprsek rozdělí, filtr pustí jen svou barvu.',
    en: 'Turn the mirrors to guide coloured beams into their targets. Glass splits, filters only pass their colour.',
  },
  category: 'logika',
  tags: ['světlo', 'zrcadla', 'úrovně', 'VeVit originál'],
  modes: [{ id: 'klasik', name: { cs: 'Úrovně', en: 'Levels' }, ranked: false, scoring: 'low', unit: 'moves' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 540, height: 600 },
  orientation: 'portrait',
  avgSessionMin: 5,
  difficulty: 2,
  rulesVersion: 1,
  // Počet hlídá apps/portal/src/__tests__/levels.test.ts.
  levels: { count: 24 },
};
