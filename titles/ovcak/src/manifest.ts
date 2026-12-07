import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'ovcak',
  title: { cs: 'Ovčák', en: 'Shepherd' },
  tagline: {
    cs: 'Jsi pes. Ovce se drží v hejnu a před tebou utíkají — nažeň je všechny do ohrady.',
    en: 'You are the dog. Sheep stick together and run from you — herd them all into the pen.',
  },
  category: 'original',
  tags: ['hejno', 'nahánění', 'úrovně'],
  modes: [{ id: 'postup', name: { cs: 'Pastviny', en: 'Pastures' }, ranked: false, scoring: 'low', unit: 'ms' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 760, height: 520 },
  orientation: 'landscape',
  avgSessionMin: 8,
  difficulty: 2,
  rulesVersion: 1,
  levels: { count: 10 },
};
