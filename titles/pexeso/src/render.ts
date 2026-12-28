/** Kresba Pexesa: látkový stůl a papírové karty, které se otáčejí v prostoru. */

import { backdrop, cached, grain, groundShadow, shade, withAlpha } from '@vevit-games/engine';
import { backgroundOf, drawMotif } from './motifs.js';

type C2D = CanvasRenderingContext2D;

const BACK = '#2F6FB5';
const PLAYER = ['#F6B73C', '#58C7A0'] as const;
export const playerColor = (i: number): string => PLAYER[i % 2]!;

export function drawTable(c: C2D, w: number, h: number): void {
  backdrop(c, w, h, { top: '#5A2E3E', bottom: '#2C151F', light: '#FFD9C2', pattern: 'zadny', vignette: 0.5 });
  // Tkanina: osnova a útek.
  cached(c, 'pexeso-latka', 0, 0, w, h, (g) => {
    for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(255,255,255,${0.012 + grain(y, 1) * 0.022})`; g.fillRect(0, y, w, 1.6); }
    for (let x = 0; x < w; x += 4) { g.fillStyle = `rgba(0,0,0,${0.03 + grain(x, 2) * 0.05})`; g.fillRect(x, 0, 1.6, h); }
  });
}

function paper(g: C2D, s: number, color: string): void {
  const r = s * 0.1;
  const f = g.createLinearGradient(0, 0, s * 0.4, s);
  f.addColorStop(0, shade(color, 0.1)); f.addColorStop(1, shade(color, -0.08));
  g.fillStyle = f; g.beginPath(); g.roundRect(0, 0, s, s, r); g.fill();
}

/** Rub: vetkaný vzor se čtyřmi kostičkami VeVit. */
function back(c: C2D, s: number): void {
  cached(c, 'pexeso-rub', 0, 0, s, s, (g) => {
    paper(g, s, '#F4EFE4');
    const m = s * 0.07, q = s - m * 2;
    g.save();
    g.beginPath(); g.roundRect(m, m, q, q, s * 0.06); g.clip();
    g.fillStyle = BACK; g.fillRect(0, 0, s, s);
    g.strokeStyle = 'rgba(255,255,255,0.16)'; g.lineWidth = Math.max(0.7, s * 0.014);
    for (let k = -s; k < s * 2; k += s * 0.11) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + s, s); g.moveTo(k + s, 0); g.lineTo(k, s); g.stroke(); }
    const light = g.createRadialGradient(s * 0.3, s * 0.2, 0, s * 0.5, s * 0.5, s * 0.75);
    light.addColorStop(0, 'rgba(255,255,255,0.25)'); light.addColorStop(1, 'rgba(0,0,0,0.25)');
    g.fillStyle = light; g.fillRect(0, 0, s, s);
    g.restore();
    g.fillStyle = BACK; g.beginPath(); g.arc(s / 2, s / 2, s * 0.24, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#F4EFE4'; g.lineWidth = s * 0.02; g.stroke();
    const d = s * 0.115;
    [['#F6B73C', -1, -1], ['#58C7A0', 1, -1], ['#EF6A6A', -1, 1], ['#F4EFE4', 1, 1]].forEach(([color, dx, dy]) => {
      g.fillStyle = color as string; g.beginPath(); g.roundRect(s / 2 + (dx as number) * s * 0.075 - d / 2, s / 2 + (dy as number) * s * 0.075 - d / 2, d, d, d * 0.22); g.fill();
    });
  });
}

function face(c: C2D, s: number, motif: string): void {
  cached(c, `pexeso-lic:${motif}`, 0, 0, s, s, (g) => {
    paper(g, s, '#FBF8F0');
    const m = s * 0.055, q = s - m * 2;
    g.beginPath(); g.roundRect(m, m, q, q, s * 0.07); g.clip();
    g.fillStyle = backgroundOf(motif); g.fillRect(0, 0, s, s);
    drawMotif(g, motif, m, m, q);
  });
}

export interface CardLook {
  /** 0 = rub, 1 = líc; mezi tím se karta otáčí. */
  flip: number;
  lift: number;
  tilt: number;
  /** Zvednutí celé karty při nalezení dvojice 0..1. */
  joy: number;
  /** Barva hráče, který dvojici našel. */
  owner: string | null;
  dim: number;
}

/**
 * Karta v prostoru: osa otáčení je svislá, takže se šířka zužuje a bližší
 * hrana je o něco vyšší než vzdálená. Plátno perspektivu neumí, proto se
 * obrázek skládá ze svislých pásků.
 */
export function drawCard(c: C2D, x: number, y: number, s: number, motif: string, k: CardLook): void {
  const angle = k.flip * Math.PI, cos = Math.cos(angle), sin = Math.sin(angle);
  const up = Math.max(k.lift, sin * 0.8, k.joy);
  const cx = x + s / 2, cy = y + s / 2 - up * s * 0.12;
  const width = Math.abs(cos);
  groundShadow(c, cx + 2 + up * s * 0.08, y + s * 0.56 + up * s * 0.14, s * (0.24 + 0.36 * width), s * 0.56, up, 0.75);
  const front = k.flip > 0.5;
  c.save();
  c.translate(cx, cy);
  c.rotate(k.tilt + k.joy * Math.sin(k.joy * Math.PI * 3) * 0.05);
  const scale = 1 + up * 0.07;
  c.scale(scale, scale);
  if (width > 0.995) {
    // Hrana papíru zespodu.
    c.fillStyle = '#B9AF9C'; c.beginPath(); c.roundRect(-s / 2, -s / 2 + 2.5, s, s, s * 0.1); c.fill();
    c.translate(-s / 2, -s / 2);
    if (front) face(c, s, motif); else back(c, s);
  } else {
    const strips = 12, side = cos >= 0 ? 1 : -1;
    for (let i = 0; i < strips; i++) {
      const u0 = i / strips - 0.5, u1 = (i + 1) / strips - 0.5;
      // Hloubka pásku podle natočení; bližší pásek je větší.
      const depth = ((u0 + u1) / 2) * sin * side, near = 1 + depth * 0.32;
      c.save();
      c.beginPath(); c.rect(u0 * s * width * near - 0.4, -s * near, (u1 - u0) * s * width * near + 0.8, s * 2 * near); c.clip();
      c.scale(width * near, near);
      c.translate(-s / 2, -s / 2);
      if (front) face(c, s, motif); else back(c, s);
      // Odvrácená karta tmavne, bližší hrana o něco míň.
      c.fillStyle = `rgba(0,0,0,${sin * (0.26 - depth * 0.2)})`;
      c.beginPath(); c.roundRect(0, 0, s, s, s * 0.1); c.fill();
      c.restore();
    }
  }
  c.restore();
  if (k.dim > 0 && k.flip === 1) { c.fillStyle = withAlpha('#2C151F', k.dim); c.beginPath(); c.roundRect(x, y, s, s, s * 0.1); c.fill(); }
  if (k.owner && k.flip === 1) {
    c.strokeStyle = k.owner; c.lineWidth = Math.max(2, s * 0.035); c.beginPath(); c.roundRect(x + 1, y + 1, s - 2, s - 2, s * 0.1); c.stroke();
  }
}

export function cursorFrame(c: C2D, x: number, y: number, s: number, time: number): void {
  c.strokeStyle = '#FFE08A'; c.lineWidth = 3;
  const g = 3 + Math.sin(time * 5) * 1.2;
  c.beginPath(); c.roundRect(x - g, y - g, s + g * 2, s + g * 2, s * 0.12); c.stroke();
}
