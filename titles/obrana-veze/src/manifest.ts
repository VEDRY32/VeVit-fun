import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'obrana-veze',
  title: { cs: 'Obrana věže', en: 'Tower Watch' },
  tagline: {
    cs: 'Slizáci, běžci i obři míří k hradu. Postav lučištníky, kanóny, mrazíky a blesky — a vydrž deset vln.',
    en: 'Slimes, runners and giants march on the castle. Build archers, cannons, frost and lightning — and last ten waves.',
  },
  category: 'akce',
  tags: ['strategie', 'věže', 'vlny'],
  modes: [{ id: 'mapy', name: { cs: 'Mapy', en: 'Maps' }, ranked: false, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 720, height: 540 },
  orientation: 'landscape',
  avgSessionMin: 12,
  difficulty: 3,
  rulesVersion: 1,
  levels: { count: 4 },
};
