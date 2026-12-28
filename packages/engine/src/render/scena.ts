/**
 * Efekty jedné hry pohromadě: částice, otřes, dojíždění animací, čas a oslava.
 *
 * Hry s vlastní smyčkou tak nemusí skládat totéž pokaždé znovu. Vše běží
 * v čase vykreslení a má vlastní náhodu, takže nemění pravidla ani záznam.
 */

import type { GameContext } from '../types.js';
import { createParticles, type ParticleSystem } from '../util/particles.js';
import { createJuice, type Juice } from './juice.js';
import { confetti, createMotion, type Motion } from './sada.js';
import { herniPaleta } from './palette.js';
import type { Surface } from './surface.js';

export interface Stage {
  readonly particles: ParticleSystem;
  readonly juice: Juice;
  readonly motion: Motion;
  /** Čas obrazu v sekundách; při pauze stojí. */
  readonly time: number;
  /** Jednou za krok logiky (volat i po konci hry, ať efekty dojedou). */
  step(): void;
  /** Vyčistí plochu, zavolá kresbu s otřesem a navrch přidá texty a oslavu. */
  frame(surface: Surface, dt: number, draw: (c: CanvasRenderingContext2D) => void): void;
  celebrate(): void;
}

export const OSLAVA: readonly string[] = [
  herniPaleta.zluta, herniPaleta.zelena, herniPaleta.tyrkys, herniPaleta.ruzova, herniPaleta.indigo, herniPaleta.oranzova,
];

export function createStage(ctx: GameContext, width: number, height: number): Stage {
  const { reducedMotion, lowQuality } = ctx.theme;
  const particles = createParticles(ctx.rng.fork('efekty'), lowQuality || reducedMotion ? 60 : 420);
  const juice = createJuice({ reducedMotion, lowQuality });
  const motion = createMotion(reducedMotion);
  let time = 0;
  let wonAt = -1;
  return {
    particles,
    juice,
    motion,
    get time() { return time; },
    step() { particles.update(); },
    frame(surface, dt, draw) {
      time += dt;
      juice.update(dt);
      motion.tick(dt);
      surface.begin();
      const c = surface.ctx;
      c.save();
      juice.apply(c);
      draw(c);
      c.restore();
      if (wonAt >= 0) confetti(c, width, height, time - wonAt, OSLAVA, lowQuality ? 30 : 90);
      juice.drawOverlay(c, width, height);
    },
    celebrate() { if (!reducedMotion) wonAt = time; },
  };
}
