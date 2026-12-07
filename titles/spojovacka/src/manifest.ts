import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'spojovacka',
  title: { cs: 'Spojovačka', en: 'Connector' },
  tagline: {
    cs: 'Spoj dvojice stejných barev čarami. Čáry se nesmí křížit a musí vyplnit celou plochu.',
    en: 'Join matching colours with lines that never cross and fill the whole board.',
  },
  category: 'logika',
  tags: ['barvy', 'čáry', 'klidná'],
  modes: [
    { id: 'stredni', name: { cs: '7×7', en: '7×7' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'male', name: { cs: '5×5', en: '5×5' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'velke', name: { cs: '9×9', en: '9×9' }, ranked: false, scoring: 'low', unit: 'ms' },
    { id: 'denni', name: { cs: 'Denní výzva', en: 'Daily' }, ranked: false, scoring: 'low', unit: 'ms' },
  ],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: false, touch: true, gamepad: false, mouse: true },
  aspect: { width: 520, height: 580 },
  orientation: 'portrait',
  avgSessionMin: 4,
  difficulty: 2,
  rulesVersion: 1,
};
