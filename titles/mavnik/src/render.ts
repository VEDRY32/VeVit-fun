/** Kresba Mávníka: večerní město ve vrstvách, mrakodrapy s okny a drak s vlající stuhou. */

import { herniPaleta, paleta, withAlpha, shade, ridge, glow, grain, cached, roundRect } from '@vevit-games/engine';
import { WORLD_W, WORLD_H } from '@vevit-games/rules/mavnik';

type C2D = CanvasRenderingContext2D;

export function drawSky(c: C2D, scroll: number, width = WORLD_W, detail = true): void {
  const sky = c.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, '#2C3E7A'); sky.addColorStop(0.5, '#8E6AA5'); sky.addColorStop(0.82, '#F0A074'); sky.addColorStop(1, '#F7C48B');
  c.fillStyle = sky;
  c.fillRect(0, 0, width, WORLD_H);
  glow(c, width * 0.72, 380, 230, '#FFD59A', 0.8);
  c.fillStyle = '#FFF0CF';
  c.beginPath(); c.arc(width * 0.72, 380, 34, 0, Math.PI * 2); c.fill();
  for (let i = 0; i < 6; i++) {
    const span = width + 220;
    const x = (((grain(i, 1) * span - scroll * (0.08 + i * 0.025)) % span) + span) % span - 110;
    const y = 60 + grain(i, 2) * 270;
    c.fillStyle = withAlpha('#FFE8DA', 0.2 + 0.05 * i);
    c.beginPath();
    c.ellipse(x, y, 52, 10, 0, 0, Math.PI * 2); c.ellipse(x - 16, y - 9, 22, 13, 0, 0, Math.PI * 2); c.ellipse(x + 14, y - 6, 18, 10, 0, 0, Math.PI * 2);
    c.fill();
  }
  if (detail) {
    ridge(c, width, WORLD_H, 210, scroll * 0.12, '#9A6C97', 'mesto', 4);
    ridge(c, width, WORLD_H, 150, scroll * 0.26, '#6B4F86', 'mesto', 9);
  }
  ridge(c, width, WORLD_H, 92, scroll * 0.5, '#453a6b', 'mesto', 2);
}

/** Budova: stín na pravé straně, svítící okna, římsa u průletu. */
export function drawTower(c: C2D, x: number, y: number, w: number, h: number, top: boolean, seed: number, record: boolean): void {
  if (h <= 0) return;
  const base = record ? '#C99A2E' : ['#50608C', '#5C557F', '#456A82'][Math.abs(seed) % 3]!;
  c.fillStyle = 'rgba(20,12,40,0.28)';
  c.fillRect(x + 7, y, w, h);
  const wall = c.createLinearGradient(x, 0, x + w, 0);
  wall.addColorStop(0, shade(base, 0.2)); wall.addColorStop(0.55, base); wall.addColorStop(1, shade(base, -0.42));
  c.fillStyle = wall;
  c.fillRect(x, y, w, h);
  // Okna se odměřují od římsy, aby se při posunu světa nehýbala vůči budově.
  const edge = top ? y + h : y;
  const cols = 4;
  const ww = (w - 14) / cols;
  c.save();
  c.beginPath(); c.rect(x, y, w, h); c.clip();
  for (let r = 0; r * 19 < h; r++) {
    for (let k = 0; k < cols; k++) {
      const lit = grain(seed * 31 + r, k) > 0.45;
      const wy = top ? edge - 34 - r * 19 : edge + 24 + r * 19;
      c.fillStyle = lit ? withAlpha('#FFE3A1', 0.9) : 'rgba(18,20,44,0.55)';
      c.fillRect(x + 8 + k * ww, wy, ww - 4, 10);
    }
  }
  c.restore();
  const ly = top ? edge - 14 : edge;
  cached(c, `rimsa:${base}`, x - 5, ly, w + 10, 14, (g) => {
    const f = g.createLinearGradient(0, 0, 0, 14);
    f.addColorStop(0, shade(base, 0.5)); f.addColorStop(1, shade(base, -0.25));
    g.fillStyle = f; roundRect(g, 0, 0, w + 10, 14, 3); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(2, 11, w + 6, 2);
  });
}

/** Stuha draka: řetěz bodů, který dobíhá za tělem. */
export function createRibbon(): { x: number; y: number }[] {
  return Array.from({ length: 11 }, (_, i) => ({ x: -12 - i * 6, y: 0 }));
}
export function updateRibbon(ribbon: { x: number; y: number }[], y: number, time: number, dt: number): void {
  let px = -10, py = y;
  ribbon.forEach((p, i) => {
    const target = py + Math.sin(time * 9 - i * 0.8) * (0.6 + i * 0.22);
    p.y += (target - p.y) * (1 - Math.exp(-26 * dt));
    p.x = px - 6;
    px = p.x; py = p.y;
  });
}

export function drawKite(c: C2D, x: number, y: number, rotation: number, flap: number, ribbon: readonly { x: number; y: number }[], color: string): void {
  c.save();
  c.translate(x, 0);
  c.lineCap = 'round';
  ribbon.forEach((p, i) => {
    const from = i === 0 ? { x: -10, y } : ribbon[i - 1]!;
    c.strokeStyle = withAlpha(i % 2 ? herniPaleta.ruzova : '#ffffff', 1 - i / 14);
    c.lineWidth = 3.4 - i * 0.2;
    c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(p.x, p.y); c.stroke();
  });
  for (const i of [3, 6, 9]) {
    const p = ribbon[i]!;
    c.fillStyle = withAlpha(herniPaleta.zluta, 0.9);
    c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - 5, p.y - 5); c.lineTo(p.x - 5, p.y + 5); c.lineTo(p.x + 5, p.y - 5); c.lineTo(p.x + 5, p.y + 5); c.fill();
  }
  c.translate(0, y);
  c.rotate(rotation);
  const s = 1 - flap * 0.28;
  const quad = (points: [number, number][], fill: string): void => {
    c.fillStyle = fill;
    c.beginPath(); points.forEach(([a, b], i) => (i ? c.lineTo(a, b * s) : c.moveTo(a, b * s))); c.fill();
  };
  c.fillStyle = 'rgba(20,10,40,0.3)';
  c.beginPath(); c.moveTo(20, 5); c.lineTo(3, 5 - 16 * s); c.lineTo(-13, 5); c.lineTo(3, 5 + 16 * s); c.fill();
  quad([[17, 0], [0, -16], [0, 0]], shade(color, 0.3));
  quad([[-15, 0], [0, -16], [0, 0]], shade(color, 0.08));
  quad([[17, 0], [0, 16], [0, 0]], shade(color, -0.12));
  quad([[-15, 0], [0, 16], [0, 0]], shade(color, -0.34));
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(17, 0); c.lineTo(-15, 0); c.moveTo(0, -16 * s); c.lineTo(0, 16 * s); c.stroke();
  c.fillStyle = paleta.noc;
  c.beginPath(); c.arc(6, -4 * s, 1.7, 0, Math.PI * 2); c.arc(6, 4 * s, 1.7, 0, Math.PI * 2); c.fill();
  c.restore();
}
