import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'clovece',
  title: { cs: 'Člověče, nezlob se', en: 'Don’t Get Angry' },
  tagline: {
    cs: 'Dostaň čtyři figurky do cíle dřív než ostatní. Šestka vyvádí a hází znovu.',
    en: 'Get all four pieces home first. A six brings a piece out and rolls again.',
  },
  category: 'spolu',
  tags: ['kostka', 'pro více hráčů', 'proti počítači'],
  modes: [
    { id: 'ai3', name: { cs: 'Ty + 3 počítače', en: 'You + 3 bots' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'ai1', name: { cs: 'Ty + 1 počítač', en: 'You + 1 bot' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'lide2', name: { cs: 'Dva lidé', en: 'Two people' }, ranked: false, scoring: 'high', unit: 'points' },
    { id: 'lide4', name: { cs: 'Čtyři lidé', en: 'Four people' }, ranked: false, scoring: 'high', unit: 'points' },
  ],
  players: { min: 1, max: 4, local: true, online: false },
  controls: { keyboard: true, touch: true, gamepad: false, mouse: true },
  aspect: { width: 540, height: 600 },
  orientation: 'portrait',
  avgSessionMin: 15,
  difficulty: 1,
  rulesVersion: 1,
};
