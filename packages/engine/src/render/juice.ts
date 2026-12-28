/**
 * „Šťáva" — drobné efekty, díky kterým hra reaguje na hráče:
 * otřes obrazu, krátké zamrznutí při zásahu, záblesk a létající čísla.
 *
 * Všechno je jen vizuální a běží v čase renderu, ne v logice, takže to
 * nerozbije determinismus ani replay. `reducedMotion` vypne otřes,
 * zastavení a záblesk, `lowQuality` létající texty.
 */

export interface JuiceOptions {
  reducedMotion?: boolean;
  lowQuality?: boolean;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  age: number;
  life: number;
  size: number;
}

export interface Juice {
  /** Otřes obrazu; síla v pixelech, doba v sekundách. */
  shake(strength: number, duration?: number): void;
  /** Krátké zamrznutí (hit-stop), nejvýš 80 ms. Smyčka se ptá `frozen()` a logiku pozdrží. */
  freeze(seconds: number): void;
  frozen(): boolean;
  /** Záblesk přes celou plochu. */
  flash(color?: string, duration?: number): void;
  /** Létající text (typicky +100). */
  float(x: number, y: number, text: string, color?: string, size?: number): void;
  /** Posun času; volat jednou za snímek s dt v sekundách. */
  update(dt: number): void;
  /** Aplikuje otřes na kontext — volat po `save()`, před kreslením scény. */
  apply(ctx: CanvasRenderingContext2D): void;
  /** Nakreslí létající texty a záblesk — volat nakonec, po `restore()`. */
  drawOverlay(ctx: CanvasRenderingContext2D, width: number, height: number): void;
  reset(): void;
}

export function createJuice(options: JuiceOptions = {}): Juice {
  let shakeStrength = 0;
  let shakeTime = 0;
  let shakeDuration = 0;
  let freezeTime = 0;
  let flashColor = '#ffffff';
  let flashTime = 0;
  let flashDuration = 0;
  let floaters: Floater[] = [];
  // Otřes nesmí být náhodný přes Math.random — je to jen render, ale
  // držíme se pravidla projektu a bereme jednoduchou vlastní sekvenci.
  let seq = 0.1234;
  const wobble = (): number => {
    seq = (seq * 9301 + 49297) % 233280;
    return seq / 233280 - 0.5;
  };

  return {
    shake(strength, duration = 0.25) {
      if (options.reducedMotion) return;
      shakeStrength = Math.max(shakeStrength * (shakeTime / Math.max(shakeDuration, 0.001)), strength);
      shakeTime = duration;
      shakeDuration = duration;
    },
    freeze(seconds) {
      if (options.reducedMotion) return;
      freezeTime = Math.max(freezeTime, Math.min(0.08, seconds));
    },
    frozen: () => freezeTime > 0,
    flash(color = '#ffffff', duration = 0.12) {
      if (options.reducedMotion) return;
      flashColor = color;
      flashTime = duration;
      flashDuration = duration;
    },
    float(x, y, text, color = '#ffffff', size = 16) {
      if (options.lowQuality) return;
      if (floaters.length > 40) floaters.shift();
      floaters.push({ x, y, text, color, age: 0, life: 0.9, size });
    },
    update(dt) {
      shakeTime = Math.max(0, shakeTime - dt);
      freezeTime = Math.max(0, freezeTime - dt);
      flashTime = Math.max(0, flashTime - dt);
      for (const f of floaters) {
        f.age += dt;
        f.y -= 40 * dt;
      }
      floaters = floaters.filter((f) => f.age < f.life);
    },
    apply(ctx) {
      if (shakeTime <= 0) return;
      const k = shakeStrength * (shakeTime / shakeDuration);
      ctx.translate(wobble() * 2 * k, wobble() * 2 * k);
    },
    drawOverlay(ctx, width, height) {
      if (floaters.length > 0) {
        ctx.save();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (const f of floaters) {
          const t = f.age / f.life;
          ctx.globalAlpha = 1 - t * t;
          ctx.font = `800 ${Math.round(f.size * (1 + 0.25 * Math.max(0, 0.2 - t) * 5))}px Inter, system-ui, sans-serif`;
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.fillText(f.text, f.x + 1, f.y + 1);
          ctx.fillStyle = f.color;
          ctx.fillText(f.text, f.x, f.y);
        }
        ctx.restore();
      }
      if (flashTime > 0) {
        ctx.save();
        ctx.globalAlpha = 0.35 * (flashTime / flashDuration);
        ctx.fillStyle = flashColor;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    },
    reset() {
      shakeTime = 0;
      freezeTime = 0;
      flashTime = 0;
      floaters = [];
    },
  };
}
