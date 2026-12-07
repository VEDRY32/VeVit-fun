import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'semafor',
  title: { cs: 'Semafor', en: 'Signal' },
  tagline: {
    cs: 'Řídíš světla na křižovatce. Auta nesmí bourat — a řidiči v koloně dlouho nevydrží.',
    en: 'You run the lights at a crossroads. No crashes — and drivers in a queue lose patience fast.',
  },
  category: 'original',
  tags: ['načasování', 'doprava', 'nekonečná'],
  modes: [{ id: 'klasik', name: { cs: 'Křižovatka', en: 'Crossroads' }, ranked: true, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 540 },
  orientation: 'landscape',
  avgSessionMin: 5,
  difficulty: 2,
  rulesVersion: 1,
};
