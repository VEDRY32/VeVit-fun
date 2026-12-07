import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'cara',
  title: { cs: 'Čára', en: 'Ink Line' },
  tagline: {
    cs: 'Nakresli čáru, pusť kuličku a doufej. Inkoustu je málo — každá čárka se počítá.',
    en: 'Draw a line, drop the ball and hope. Ink is scarce — every stroke counts.',
  },
  category: 'original',
  tags: ['kreslení', 'fyzika', 'úrovně'],
  modes: [{ id: 'postup', name: { cs: 'Úrovně', en: 'Levels' }, ranked: false, scoring: 'low', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 720, height: 520 },
  orientation: 'landscape',
  avgSessionMin: 6,
  difficulty: 2,
  rulesVersion: 1,
  levels: { count: 8 },
};
