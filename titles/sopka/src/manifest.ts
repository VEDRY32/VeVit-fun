import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'sopka',
  title: { cs: 'Sopka', en: 'Lava Flow' },
  tagline: {
    cs: 'Sopka se probouzí. Než vybuchne, vykopej koryta a postav hráze, ať láva obteče vesnici.',
    en: 'The volcano is waking. Before it erupts, dig channels and raise dams so the lava flows around the village.',
  },
  category: 'original',
  tags: ['simulace', 'plánování', 'úrovně'],
  modes: [{ id: 'postup', name: { cs: 'Vesnice', en: 'Villages' }, ranked: false, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: false, mouse: true },
  aspect: { width: 760, height: 580 },
  orientation: 'landscape',
  avgSessionMin: 8,
  difficulty: 3,
  rulesVersion: 1,
  levels: { count: 12 },
};
