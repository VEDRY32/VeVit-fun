import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'ozvena',
  title: { cs: 'Ozvěna', en: 'Echo Loop' },
  tagline: {
    cs: 'Čas se točí dokola a každý tvůj pokus se vrací jako ozvěna. Spolupracuj sám se sebou.',
    en: 'Time loops and every attempt returns as an echo. Team up with your past selves.',
  },
  category: 'original',
  tags: ['časová smyčka', 'hlavolam', 'úrovně'],
  modes: [{ id: 'postup', name: { cs: 'Smyčky', en: 'Loops' }, ranked: false, scoring: 'low', unit: 'moves' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 520 },
  orientation: 'landscape',
  avgSessionMin: 10,
  difficulty: 3,
  rulesVersion: 1,
  levels: { count: 8 },
};
