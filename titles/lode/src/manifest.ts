import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'lode',
  title: { cs: 'Lodě', en: 'Fleet' },
  tagline: {
    cs: 'Rozmísti flotilu a střílej naslepo. Zásah = další rána. Lodě se nedotýkají.',
    en: 'Deploy your fleet and fire blind. A hit earns another shot. Ships never touch.',
  },
  category: 'spolu',
  tags: ['proti počítači', 'pro dva', 'papír a tužka'],
  modes: [
    { id: 'stredni', name: { cs: 'Proti počítači', en: 'Vs computer' }, ranked: false, scoring: 'low', unit: 'moves' },
    { id: 'lehka', name: { cs: 'Lehký počítač', en: 'Easy' }, ranked: false, scoring: 'low', unit: 'moves' },
    { id: 'tezka', name: { cs: 'Těžký počítač', en: 'Hard' }, ranked: false, scoring: 'low', unit: 'moves' },
    { id: 'dva', name: { cs: 'Dva hráči', en: 'Two players' }, ranked: false, scoring: 'low', unit: 'moves' },
  ],
  players: { min: 1, max: 2, local: true, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 720, height: 460 },
  orientation: 'landscape',
  avgSessionMin: 8,
  difficulty: 1,
  rulesVersion: 1,
};
