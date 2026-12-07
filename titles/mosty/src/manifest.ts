import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'mosty',
  title: { cs: 'Mosty', en: 'Bridges' },
  tagline: {
    cs: 'Spoj ostrovy mosty. Číslo říká, kolik jich z ostrova vede; křížit se nesmí.',
    en: 'Connect the islands. Each number says how many bridges leave it; no crossings.',
  },
  category: 'logika',
  tags: ['čísla', 'dedukce', 'jediné řešení'],
  modes: [
    { id: 'stredni', name: { cs: 'Střední', en: 'Medium' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'male', name: { cs: 'Malé', en: 'Small' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'velke', name: { cs: 'Velké', en: 'Large' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'denni', name: { cs: 'Denní výzva', en: 'Daily' }, ranked: false, scoring: 'low', unit: 'ms' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 540, height: 600 },
  orientation: 'portrait',
  avgSessionMin: 6,
  difficulty: 3,
  rulesVersion: 1,
};
