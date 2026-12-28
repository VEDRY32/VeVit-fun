/**
 * Efekty kolem hry, která má vlastní smyčku: pohyb, částice, otřes a konfety.
 * Hra volá `step()` v každém kroku logiky a kreslí přes `frame()`.
 */

import { createJuice, type Juice } from './render/juice.js';
import { createMotion, type Motion } from './render/sada.js';
import type { Surface } from './render/surface.js';
import { createRng } from './rng.js';
import type { GameContext } from './types.js';
import { createParticles, type ParticleSystem } from './util/particles.js';

export interface Stage {
  readonly motion: Motion;
  /** Kreslí si je hra sama přes `particles.render`, aby určila, nad čím budou. */
  readonly particles: ParticleSystem;
  readonly juice: Juice;
  /** Čas vykreslování v sekundách. */
  readonly time: number;
  step(): void;
  frame(surface: Surface, dt: number, draw: (c: CanvasRenderingContext2D) => void): void;
  /** Konfety po výhře. */
  celebrate(): void;
}

const CONFETTI = ['#FFD75E', '#58C7A0', '#6C8CFF', '#FF6B81', '#C58CFF'];

export function createStage(ctx: GameContext, width: number, height: number): Stage {
  const { reducedMotion, lowQuality } = ctx.theme;
  const motion = createMotion(reducedMotion);
  const juice = createJuice({ reducedMotion, lowQuality });
  // Vlastní generátor: efekty nesmí brát čísla z generátoru hry, změnily by ji.
  const particles = createParticles(createRng('efekty'), 320);
  let time = 0;

  return {
    motion,
    particles,
    juice,
    get time() { return time; },
    step: () => particles.update(),
    frame(surface, dt, draw) {
      time += dt;
      motion.tick(dt);
      juice.update(dt);
      surface.begin();
      const c = surface.ctx;
      c.save();
      juice.apply(c);
      draw(c);
      c.restore();
      juice.drawOverlay(c, width, height);
    },
    celebrate() {
      if (reducedMotion) return;
      CONFETTI.forEach((color, i) => {
        for (const side of [0, 1]) {
          particles.emit({
            x: side ? width * 0.96 : width * 0.04, y: height * 0.72,
            count: lowQuality ? 4 : 11, color, speed: 7 + i, speedVariance: 4, life: 85, size: 6,
            gravity: 0.13, drag: 0.975, angle: side ? -Math.PI * 0.66 : -Math.PI * 0.34, spread: 0.7, shape: 'ulomek',
          });
        }
      });
    },
  };
}
