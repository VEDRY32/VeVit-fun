import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'minigolf',
  title: { cs: 'Minigolf', en: 'Mini Golf' },
  tagline: {
    cs: 'Devět jamek ve 3D: mantinely, svahy, písek a voda. Natáhni, zamiř a pusť.',
    en: 'Nine holes in 3D: banks, slopes, sand and water. Pull back, aim and release.',
  },
  category: 'spolu',
  tags: ['3D', 'fyzika', 'jamky'],
  modes: [{ id: 'hriste', name: { cs: 'Celé hřiště', en: 'Full course' }, ranked: false, scoring: 'low', unit: 'moves' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 540 },
  orientation: 'landscape',
  avgSessionMin: 10,
  difficulty: 1,
  rulesVersion: 1,
  levels: { count: 9 },
};
