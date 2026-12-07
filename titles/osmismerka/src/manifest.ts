import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'osmismerka',
  title: { cs: 'Osmisměrka', en: 'Word Search' },
  tagline: {
    cs: 'Najdi schovaná slova v osmi směrech. Co zbyde, je tajenka.',
    en: 'Find hidden words in eight directions. The leftover letters spell the secret.',
  },
  category: 'logika',
  tags: ['slova', 'čeština', 'tajenka'],
  modes: [
    { id: 'klasik', name: { cs: 'Klasika', en: 'Classic' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'denni', name: { cs: 'Denní výzva', en: 'Daily' }, ranked: false, scoring: 'low', unit: 'ms' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 640, height: 500 },
  orientation: 'any',
  avgSessionMin: 6,
  difficulty: 1,
  rulesVersion: 1,
};
