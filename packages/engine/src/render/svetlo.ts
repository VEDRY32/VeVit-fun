/**
 * Měkké stíny a záře pro 2D hry.
 *
 * `shadowBlur` je na mnoho objektů v každém snímku moc drahý, proto se každý
 * stín i záře vykreslí jednou do pomocného plátna a pak se jen kopíruje.
 */

import { withAlpha } from './draw.js';

const MAX_SPRITES = 96;
const sprites = new Map<string, HTMLCanvasElement>();

function sprite(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const hit = sprites.get(key);
  if (hit) return hit;
  // Mezipaměť má strop; nejstarší kus uvolní místo novému.
  if (sprites.size >= MAX_SPRITES) sprites.delete(sprites.keys().next().value!);
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w);
  canvas.height = Math.ceil(h);
  paint(canvas.getContext('2d')!);
  sprites.set(key, canvas);
  return canvas;
}

/** Kruhová záře, která se sčítá s tím, co je pod ní. */
export function glow(c: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string, strength = 1): void {
  if (radius <= 0 || strength <= 0) return;
  const size = 64;
  const image = sprite(`zare:${color}`, size * 2, size * 2, (g) => {
    const fill = g.createRadialGradient(size, size, 0, size, size, size);
    fill.addColorStop(0, withAlpha(color, 0.9));
    fill.addColorStop(0.25, withAlpha(color, 0.42));
    fill.addColorStop(0.6, withAlpha(color, 0.1));
    fill.addColorStop(1, withAlpha(color, 0));
    g.fillStyle = fill;
    g.fillRect(0, 0, size * 2, size * 2);
  });
  c.save();
  c.globalCompositeOperation = 'lighter';
  c.globalAlpha *= Math.min(1, strength);
  c.drawImage(image, x - radius, y - radius, radius * 2, radius * 2);
  c.restore();
}

/** Měkký stín zaobleného obdélníku; posun si určí volající (světlo jde zleva shora). */
export function softShadow(
  c: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  radius: number, blur: number, strength = 0.5,
): void {
  const scale = 2;
  const pad = blur * 2;
  const image = sprite(`stin:${Math.round(w)}:${Math.round(h)}:${radius}:${blur}`, (w + pad * 2) * scale, (h + pad * 2) * scale, (g) => {
    g.scale(scale, scale);
    // Tvar leží mimo plátno, dovnitř dopadne jen jeho stín.
    g.shadowColor = '#000000';
    g.shadowBlur = blur * scale;
    g.shadowOffsetX = 4000;
    g.beginPath();
    g.roundRect(pad - 4000 / scale, pad, w, h, radius);
    g.fill();
  });
  c.save();
  c.globalAlpha *= strength;
  c.drawImage(image, x - pad, y - pad, w + pad * 2, h + pad * 2);
  c.restore();
}
