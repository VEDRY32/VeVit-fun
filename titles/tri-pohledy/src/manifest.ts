import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'tri-pohledy',
  title: { cs: 'Tři pohledy', en: 'Three Views' },
  tagline: {
    cs: 'Postav z kostek stavbu, která shora, zepředu i zboku vypadá přesně jako na výkresech.',
    en: 'Build a block structure that looks exactly like the drawings from above, the front and the side.',
  },
  category: 'logika',
  tags: ['3D', 'prostorová představivost', 'úrovně'],
  modes: [{ id: 'postup', name: { cs: 'Výkresy', en: 'Blueprints' }, ranked: false, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: false, mouse: true },
  aspect: { width: 820, height: 540 },
  orientation: 'landscape',
  avgSessionMin: 8,
  difficulty: 3,
  rulesVersion: 1,
  levels: { count: 24 },
};
