import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'buchtarna',
  title: { cs: 'Buchtárna', en: 'Bun Bakery' },
  tagline: {
    cs: 'Upeč první buchtu kliknutím. Pak najmi babičky, postav trouby a mlýny… až k buchtám z vesmíru.',
    en: 'Bake the first bun with a click. Then hire grannies, build ovens and mills… all the way to space buns.',
  },
  category: 'arkady',
  tags: ['klikací', 'vylepšování', 'ukládá postup'],
  modes: [{ id: 'pekarna', name: { cs: 'Pekárna', en: 'Bakery' }, ranked: false, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: false, mouse: true },
  aspect: { width: 760, height: 540 },
  orientation: 'landscape',
  avgSessionMin: 10,
  difficulty: 1,
  rulesVersion: 1,
};
