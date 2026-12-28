/**
 * Částicový systém s předalokovaným poolem.
 *
 * Alokovat objekty za běhu znamená pauzy garbage collectoru uprostřed hry,
 * takže pole má pevnou velikost a mrtvé částice se recyklují.
 */

import type { Rng } from '../rng.js';

interface Particle {
  alive: boolean;
  x: number; y: number;
  vx: number; vy: number;
  life: number; maxLife: number;
  size: number;
  color: string;
  gravity: number;
  drag: number;
  shape: ParticleShape;
  glow: boolean;
  angle: number;
  spin: number;
}

/** `ctverec` je původní vzhled; `jiskra` je čárka ve směru letu, `ulomek` rotující střep. */
export type ParticleShape = 'ctverec' | 'jiskra' | 'ulomek' | 'kruh';

export interface EmitOptions {
  x: number; y: number;
  count: number;
  color: string;
  speed?: number;
  speedVariance?: number;
  life?: number;
  size?: number;
  gravity?: number;
  drag?: number;
  /** Směr výtrysku v radiánech; `undefined` = do všech stran. */
  angle?: number;
  spread?: number;
  shape?: ParticleShape;
  /** Sčítá světlo s pozadím — jiskry a záře. */
  glow?: boolean;
}

export interface ParticleSystem {
  emit(options: EmitOptions): void;
  update(): void;
  /** `alpha` je zbytek kroku ze smyčky; bez něj se kreslí poslední poloha. */
  render(ctx: CanvasRenderingContext2D, alpha?: number): void;
  clear(): void;
  readonly activeCount: number;
}

export function createParticles(rng: Rng, capacity = 400): ParticleSystem {
  const pool: Particle[] = Array.from({ length: capacity }, () => ({
    alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
    size: 2, color: '#fff', gravity: 0, drag: 1,
    shape: 'ctverec', glow: false, angle: 0, spin: 0,
  }));
  let cursor = 0;
  let active = 0;

  return {
    emit(options) {
      const {
        x, y, count, color,
        speed = 2, speedVariance = 1, life = 30, size = 3,
        gravity = 0.08, drag = 0.98, angle, spread = Math.PI * 2,
        shape = 'ctverec', glow = false,
      } = options;

      for (let i = 0; i < count; i++) {
        // Když je pool plný, přepíšeme nejstarší — lepší než přestat emitovat.
        const p = pool[cursor] as Particle;
        cursor = (cursor + 1) % capacity;
        if (!p.alive) active++;

        const dir = angle == null ? rng.range(0, Math.PI * 2) : angle + rng.range(-spread / 2, spread / 2);
        const v = speed + rng.range(-speedVariance, speedVariance);
        p.alive = true;
        p.x = x; p.y = y;
        p.vx = Math.cos(dir) * v;
        p.vy = Math.sin(dir) * v;
        p.maxLife = life;
        p.life = life;
        p.size = size;
        p.color = color;
        p.gravity = gravity;
        p.drag = drag;
        p.shape = shape;
        p.glow = glow;
        // Náhodu navíc bere jen střep, ať se hrám s původními částicemi nezmění sekvence.
        p.angle = shape === 'ulomek' ? rng.range(0, Math.PI) : 0;
        p.spin = shape === 'ulomek' ? rng.range(-0.25, 0.25) : 0;
      }
    },

    update() {
      for (const p of pool) {
        if (!p.alive) continue;
        p.vy += p.gravity;
        p.vx *= p.drag;
        p.vy *= p.drag;
        p.x += p.vx;
        p.y += p.vy;
        p.angle += p.spin;
        if (--p.life <= 0) {
          p.alive = false;
          active--;
        }
      }
    },

    render(ctx, alpha = 1) {
      ctx.save();
      const back = 1 - alpha;
      for (const p of pool) {
        if (!p.alive) continue;
        const t = p.life / p.maxLife;
        const x = p.x - p.vx * back;
        const y = p.y - p.vy * back;
        const s = p.size * t;
        ctx.globalAlpha = t;
        ctx.globalCompositeOperation = p.glow ? 'lighter' : 'source-over';
        if (p.shape === 'ctverec') {
          ctx.fillStyle = p.color;
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
        } else if (p.shape === 'kruh') {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(x, y, s / 2, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.shape === 'jiskra') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(0.6, s * 0.4);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - p.vx * 2.6, y - p.vy * 2.6);
          ctx.stroke();
        } else {
          const cos = Math.cos(p.angle) * p.size * 0.5;
          const sin = Math.sin(p.angle) * p.size * 0.5;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(x + cos, y + sin);
          ctx.lineTo(x - sin * 0.7, y + cos * 0.7);
          ctx.lineTo(x - cos * 0.9, y - sin * 0.5);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    },

    clear() {
      for (const p of pool) p.alive = false;
      active = 0;
    },

    get activeCount() {
      return active;
    },
  };
}
