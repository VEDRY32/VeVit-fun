import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'dama',
  title: { cs: 'Dáma', en: 'Draughts' },
  tagline: {
    cs: 'Česká pravidla: braní je povinné, dáma létá přes celou úhlopříčku.',
    en: 'Czech rules: capturing is compulsory and the king flies along the whole diagonal.',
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
  avgSessionMin: 10,
  difficulty: 3,
  rulesVersion: 1,
};
