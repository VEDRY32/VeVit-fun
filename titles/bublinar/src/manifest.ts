import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'bublinar',
  title: { cs: 'Bublinář', en: 'Bubbler' },
  tagline: {
    cs: 'Vystřel bublinu ke dvěma stejným — praskne celá trojice a s ní všechno, co na ní viselo.',
    en: 'Shoot a bubble next to two of the same colour — the trio pops, and everything hanging from it falls.',
  },
  category: 'arkady',
  tags: ['míření', 'barvy', 'odraz od stěny'],
  modes: [{ id: 'klasik', name: { cs: 'Klasika', en: 'Classic' }, ranked: true, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 520, height: 680 },
  orientation: 'portrait',
  avgSessionMin: 6,
  difficulty: 2,
  rulesVersion: 1,
};
