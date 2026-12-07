import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'vodovod',
  title: { cs: 'Vodovod', en: 'Waterworks' },
  tagline: {
    cs: 'Otáčej trubky, voda už teče. Stihni spojit přítok s odtokem dřív, než vyteče.',
    en: 'Rotate the pipes, the water is coming. Connect the inlet to the drain before it spills.',
  },
  category: 'logika',
  tags: ['trubky', 'na čas', 'úrovně'],
  modes: [
    { id: 'klasik', name: { cs: 'Klasika', en: 'Classic' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'denni', name: { cs: 'Denní výzva', en: 'Daily' }, ranked: false, scoring: 'high', unit: 'points' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 640, height: 520 },
  orientation: 'any',
  avgSessionMin: 5,
  difficulty: 2,
  rulesVersion: 1,
};
