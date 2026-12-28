import { describe, expect, it } from 'vitest';
import { createPexeso, MOTIFS } from '@vevit-games/rules/pexeso';
import { hasDrawing } from '../motifs.js';

describe('Pexeso — ilustrace', () => {
  it('každá karta na všech deskách má vlastní kresbu', () => {
    for (const set of ['zvirata', 'velka'] as const) for (const motif of MOTIFS[set]) expect(hasDrawing(motif), motif).toBe(true);
  });

  it('deska 8×8 má 32 různých motivů bez opakování', () => {
    const { cards } = createPexeso('x', { rows: 8, cols: 8, motifs: 'velka' }).state;
    expect(new Set(cards.map((c) => c.motif)).size).toBe(32);
    expect(cards.some((c) => /-\d+$/.test(c.motif))).toBe(false);
  });

  it('rychlé klepání nikdy neotočí třetí kartu', () => {
    const game = createPexeso('rychle', { rows: 4, cols: 4 });
    for (let i = 0; i < 400; i++) {
      game.flip((i * 7) % 16);
      expect(game.state.cards.filter((c) => c.flipped && !c.matched).length).toBeLessThanOrEqual(2);
      if (i % 5 === 0) game.tick();
    }
  });
});
