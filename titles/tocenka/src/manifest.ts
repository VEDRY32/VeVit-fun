import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'tocenka',
  title: { cs: 'Točenka', en: 'Twister' },
  tagline: {
    cs: 'Otočná kostka 2×2 až 4×4. Táhni po nálepkách, vrať každé straně jednu barvu.',
    en: 'A twisty cube from 2×2 to 4×4. Drag the stickers until every face has one colour.',
  },
  category: 'logika',
  tags: ['3D', 'hlavolam', 'kostka', 'na čas'],
  modes: [
    { id: 'tri', name: { cs: '3×3', en: '3×3' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'dva', name: { cs: '2×2', en: '2×2' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'ctyri', name: { cs: '4×4', en: '4×4' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'denni', name: { cs: 'Denní zamíchání', en: 'Daily scramble' }, ranked: false, scoring: 'low', unit: 'ms' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: false, mouse: true },
  aspect: { width: 640, height: 560 },
  orientation: 'any',
  avgSessionMin: 8,
  difficulty: 4,
  rulesVersion: 1,
};
