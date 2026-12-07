import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'prsi',
  title: { cs: 'Prší', en: 'Prší' },
  tagline: {
    cs: 'Česká klasika s mariášovými kartami. Sedma bere dvě, eso stojí, svršek mění barvu.',
    en: 'The Czech card classic. Seven makes you draw two, ace skips, the upper knave changes suit.',
  },
  category: 'karty',
  tags: ['mariášky', 'proti počítači', 'česká hra'],
  modes: [
    { id: 'stredni', name: { cs: 'Proti jednomu', en: 'One opponent' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'lehka', name: { cs: 'Lehký soupeř', en: 'Easy' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'tezka', name: { cs: 'Těžký soupeř', en: 'Hard' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'ctyri', name: { cs: 'Ve čtyřech', en: 'Four players' }, ranked: false, scoring: 'high', unit: 'points' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 720, height: 540 },
  orientation: 'landscape',
  avgSessionMin: 5,
  difficulty: 1,
  rulesVersion: 1,
};
