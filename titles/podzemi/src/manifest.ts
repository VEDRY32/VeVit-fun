import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'podzemi',
  title: { cs: 'Podzemí', en: 'Undercroft' },
  tagline: {
    cs: 'Sestup do kobky z vlastních očí. Krok za krokem, tah za tahem — a příšery jdou po tobě.',
    en: 'Descend into the dungeon through your own eyes. Step by step, turn by turn — and the monsters follow.',
  },
  category: 'akce',
  tags: ['3D', 'kobka', 'tahová'],
  modes: [{ id: 'sestup', name: { cs: 'Sestup', en: 'Descent' }, ranked: true, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 480 },
  orientation: 'landscape',
  avgSessionMin: 10,
  difficulty: 3,
  rulesVersion: 1,
};
