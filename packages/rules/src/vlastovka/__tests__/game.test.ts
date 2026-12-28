import { describe, it, expect } from 'vitest';
import { BAR_HALF, GATE_GAP, hitsGate } from '../index.js';

describe('Vlaštovka — brána', () => {
  it('tyč zachytí vlaštovku při každé rychlosti a z každé startovní polohy', () => {
    for (const bar of [3, 3 + GATE_GAP]) {
      for (let speed = 0.1; speed <= 0.82; speed += 0.03) {
        for (let start = 0; start < 1; start += 0.05) {
          let z = 1.5 + start * speed;
          let hit = false;
          while (z > -1.5 && !hit) {
            const next = z - speed;
            hit = hitsGate({ y: bar, z }, { y: bar, z: next }, 3, 0);
            z = next;
          }
          expect(hit, `rychlost ${speed}, posun ${start}`).toBe(true);
        }
      }
    }
  });

  it('středem brány i nad ní a pod ní se dá proletět', () => {
    for (const y of [3 + GATE_GAP / 2, 3 - BAR_HALF - 0.05, 3 + GATE_GAP + BAR_HALF + 0.05]) {
      expect(hitsGate({ y, z: 0.4 }, { y, z: -0.4 }, 3, 0)).toBe(false);
    }
  });
});
