import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'jezci-delostrelci',
  title: { cs: 'Ježčí dělostřelci', en: 'Hedgehog Artillery' },
  tagline: {
    cs: 'Ježci, jablka a granáty. Zamiř, odhadni vítr a vykousni soupeři kopec pod nohama.',
    en: 'Hedgehogs, apples and grenades. Aim, read the wind and blow the hill from under your rival.',
  },
  category: 'spolu',
  tags: ['tahová', 'dělostřelba', 'hot-seat'],
  modes: [
    { id: 'pocitac', name: { cs: 'Proti počítači', en: 'Versus computer' }, ranked: true, scoring: 'high', unit: 'points' },
    { id: 'pocitace3', name: { cs: 'Proti třem', en: 'Versus three' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'lide2', name: { cs: 'Dva hráči', en: 'Two players' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'lide4', name: { cs: 'Čtyři hráči', en: 'Four players' }, ranked: false, scoring: 'high', unit: 'points' },
  ],
  players: { min: 1, max: 4, local: true, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 520 },
  orientation: 'landscape',
  avgSessionMin: 8,
  difficulty: 2,
  rulesVersion: 1,
};
