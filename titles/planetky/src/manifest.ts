import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'planetky',
  title: { cs: 'Planetky', en: 'Rockfield' },
  tagline: {
    cs: 'Loď bez brzd v poli balvanů. Každý zásah je rozštípne na menší — a rychlejší.',
    en: 'A ship without brakes in a field of rocks. Every hit splits them into smaller, faster ones.',
  },
  category: 'arkady',
  tags: ['vesmír', 'střílečka', 'setrvačnost'],
  modes: [{ id: 'klasik', name: { cs: 'Klasika', en: 'Classic' }, ranked: true, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 540 },
  orientation: 'landscape',
  avgSessionMin: 5,
  difficulty: 2,
  rulesVersion: 1,
};
