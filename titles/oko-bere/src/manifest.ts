import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'oko-bere',
  title: { cs: 'Oko bere', en: 'Twenty-One' },
  tagline: {
    cs: 'Sbírej karty k 21 proti bankéři. Dvě esa jsou oko a berou dvojnásob.',
    en: 'Collect cards towards 21 against the banker. Two aces pay double.',
  },
  category: 'karty',
  tags: ['mariášky', 'riziko', 'žetony'],
  modes: [{ id: 'klasik', name: { cs: '10 kol', en: '10 rounds' }, ranked: false, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: false, mouse: true },
  aspect: { width: 640, height: 500 },
  orientation: 'landscape',
  avgSessionMin: 4,
  difficulty: 1,
  rulesVersion: 1,
};
