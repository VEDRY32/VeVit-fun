import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'zoliky',
  title: { cs: 'Žolíky', en: 'Jokers Rummy' },
  tagline: {
    cs: 'Skládej postupky a skupiny, žolík zastoupí cokoliv. Poprvé vylož aspoň 42 bodů.',
    en: 'Build runs and sets, jokers stand in for anything. Open with at least 42 points.',
  },
  category: 'karty',
  tags: ['karty', 'proti počítači'],
  modes: [{ id: 'klasik', name: { cs: 'Proti počítači', en: 'Vs computer' }, ranked: false, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 800, height: 580 },
  orientation: 'landscape',
  avgSessionMin: 12,
  difficulty: 2,
  rulesVersion: 1,
};
