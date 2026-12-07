import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'naklon',
  title: { cs: 'Náklon', en: 'Tilt' },
  tagline: {
    cs: 'Nakláněj desku s bludištěm a dokutálej kuličku do jamky. Díry neodpouštějí.',
    en: 'Tilt the maze board and roll the ball into the hole. Holes do not forgive.',
  },
  category: 'logika',
  tags: ['3D', 'bludiště', 'fyzika', 'úrovně'],
  modes: [
    { id: 'klasik', name: { cs: 'Úrovně', en: 'Levels' }, ranked: false, scoring: 'high', unit: 'points' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: false },
  aspect: { width: 720, height: 480 },
  orientation: 'landscape',
  avgSessionMin: 6,
  difficulty: 2,
  rulesVersion: 1,
  levels: { count: 12 },
};
