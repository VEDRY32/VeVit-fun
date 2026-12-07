import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'obrana-mesta',
  title: { cs: 'Obrana města', en: 'City Shield' },
  tagline: {
    cs: 'Na město padají rakety. Klikni do jejich dráhy — výbuch je smete. Šetři náboje.',
    en: 'Rockets rain on the city. Click into their path — the blast sweeps them away. Save ammo.',
  },
  category: 'arkady',
  tags: ['obrana', 'míření', 'vlny'],
  modes: [{ id: 'klasik', name: { cs: 'Klasika', en: 'Classic' }, ranked: true, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 540 },
  orientation: 'landscape',
  avgSessionMin: 5,
  difficulty: 2,
  rulesVersion: 1,
};
