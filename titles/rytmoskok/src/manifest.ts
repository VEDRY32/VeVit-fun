import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'rytmoskok',
  title: { cs: 'Rytmoskok', en: 'Beat Hop' },
  tagline: {
    cs: 'Skákej do rytmu. Kdo skočí přesně na dobu, přeletí ostny i díry — a kombo roste.',
    en: 'Jump to the beat. Land on the beat to clear spikes and gaps — and grow your combo.',
  },
  category: 'akce',
  tags: ['rytmus', 'hudba', 'nekonečná'],
  modes: [{ id: 'beh', name: { cs: 'Běh', en: 'Run' }, ranked: true, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 405 },
  orientation: 'landscape',
  avgSessionMin: 4,
  difficulty: 3,
  rulesVersion: 1,
};
