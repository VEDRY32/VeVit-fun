import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'reversi',
  title: { cs: 'Reversi', en: 'Reversi' },
  tagline: {
    cs: 'Obklič soupeřovy kameny a otoč je na svou barvu. Rohy jsou zlato.',
    en: 'Outflank your opponent’s stones and flip them to your colour. Corners are gold.',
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
  aspect: { width: 520, height: 580 },
  orientation: 'portrait',
  avgSessionMin: 8,
  difficulty: 2,
  rulesVersion: 1,
};
