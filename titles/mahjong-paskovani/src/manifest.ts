import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'mahjong-paskovani',
  title: { cs: 'Mahjong páskování', en: 'Tile Pairs' },
  tagline: {
    cs: 'Odebírej dvojice stejných volných kamenů, dokud hromada nezmizí.',
    en: 'Remove pairs of matching free tiles until the pile is gone.',
  },
  category: 'logika',
  tags: ['kameny', 'dvojice', 'klidná'],
  modes: [
    { id: 'klasik', name: { cs: 'Klasika', en: 'Classic' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'denni', name: { cs: 'Denní výzva', en: 'Daily' }, ranked: false, scoring: 'low', unit: 'ms' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 560, height: 460 },
  orientation: 'landscape',
  avgSessionMin: 10,
  difficulty: 2,
  rulesVersion: 1,
};
