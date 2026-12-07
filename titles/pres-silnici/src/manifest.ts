import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'pres-silnici',
  title: { cs: 'Přes silnici', en: 'Lane Hopper' },
  tagline: {
    cs: 'Ježek se vydal na výlet: silnice, řeky po kládách a koleje. Jak daleko dojde?',
    en: 'A hedgehog on a trip: roads, rivers on logs and railway tracks. How far will it get?',
  },
  category: 'arkady',
  tags: ['nekonečná', 'načasování', 'skákání'],
  modes: [{ id: 'klasik', name: { cs: 'Klasika', en: 'Classic' }, ranked: true, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 540, height: 660 },
  orientation: 'portrait',
  avgSessionMin: 4,
  difficulty: 2,
  rulesVersion: 1,
};
