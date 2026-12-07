import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'mlyn',
  title: { cs: 'Mlýn', en: 'Mill' },
  tagline: {
    cs: 'Polož devět kamenů, posouvej je a skládej trojice. Každý mlýn sebere soupeři kámen.',
    en: 'Place nine stones, slide them and form rows of three. Every mill takes an enemy stone.',
  },
  category: 'spolu',
  tags: ['deskovka', 'proti počítači', 'pro dva'],
  modes: [
    { id: 'stredni', name: { cs: 'Proti počítači', en: 'Vs computer' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'lehka', name: { cs: 'Lehký počítač', en: 'Easy' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'tezka', name: { cs: 'Těžký počítač', en: 'Hard' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'dva', name: { cs: 'Dva hráči', en: 'Two players' }, ranked: false, scoring: 'high', unit: 'points' },
  ],
  players: { min: 1, max: 2, local: true, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 520, height: 600 },
  orientation: 'portrait',
  avgSessionMin: 8,
  difficulty: 2,
  rulesVersion: 1,
};
