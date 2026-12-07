import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'okruh',
  title: { cs: 'Okruh', en: 'Kart Circuit' },
  tagline: {
    cs: 'Tři kola na motokárách proti třem soupeřům. Mimo asfalt to klouže a brzdí.',
    en: 'Three laps in a kart against three rivals. Off the tarmac you slip and slow down.',
  },
  category: 'akce',
  tags: ['3D', 'závody', 'motokáry'],
  modes: [
    { id: 'mestsky', name: { cs: 'Městský okruh', en: 'City circuit' }, ranked: true, scoring: 'low', unit: 'ms' },
    { id: 'lesni', name: { cs: 'Lesní okruh', en: 'Forest circuit' }, ranked: true, scoring: 'low', unit: 'ms' },
    { id: 'denni', name: { cs: 'Trať dne', en: 'Daily track' }, ranked: true, scoring: 'low', unit: 'ms' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 480 },
  orientation: 'landscape',
  avgSessionMin: 4,
  difficulty: 2,
  rulesVersion: 1,
};
