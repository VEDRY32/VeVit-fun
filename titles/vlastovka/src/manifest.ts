import type { GameManifest } from '@vevit-games/engine';

export const manifest: GameManifest = {
  slug: 'vlastovka',
  title: { cs: 'Vlaštovka', en: 'Paper Glider' },
  tagline: {
    cs: 'Papírová vlaštovka nad loukami. Stoupání bere rychlost, střemhlav ji vrací. Termika nese zdarma.',
    en: 'A paper plane over the meadows. Climbing costs speed, diving earns it back. Thermals lift you for free.',
  },
  category: 'akce',
  tags: ['3D', 'létání', 'nekonečná'],
  modes: [{ id: 'klasik', name: { cs: 'Let', en: 'Flight' }, ranked: true, scoring: 'high', unit: 'points' }],
  players: { min: 1, max: 1, local: false, online: false },
  controls: { keyboard: true, touch: true, gamepad: true, mouse: true },
  aspect: { width: 720, height: 480 },
  orientation: 'landscape',
  avgSessionMin: 4,
  difficulty: 2,
  rulesVersion: 1,
};
