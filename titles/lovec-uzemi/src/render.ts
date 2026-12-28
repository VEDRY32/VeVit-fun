/** Kresba Lovce území: zabraná plocha je vyvýšený trávník, volno je hladina, stopa svítí. */

import { herniPaleta, shade, withAlpha, glow, groundShadow, grain, orb, type Layer } from '@vevit-games/engine';
import { GRID_H, GRID_W, type Cell, type Enemy, type Point } from '@vevit-games/rules/lovec-uzemi';

type C2D = CanvasRenderingContext2D;
export const CELL = 20;
const LAND = ['#4E9F5B', '#C58A3D', '#8B6BC2', '#3F97A3', '#B65C6E'];

export function drawWater(c: C2D, time: number): void {
  const w = GRID_W * CELL, h = GRID_H * CELL;
  const sea = c.createLinearGradient(0, 0, w, h);
  sea.addColorStop(0, '#12365A'); sea.addColorStop(1, '#0A1A38');
  c.fillStyle = sea;
  c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(148,208,255,0.13)'; c.lineWidth = 2; c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i < 70; i++) {
    const x = (grain(i, 1) * w + time * (5 + grain(i, 3) * 8)) % w;
    const y = grain(i, 2) * h + Math.sin(time + i) * 3;
    const len = 8 + grain(i, 4) * 14;
    c.moveTo(x, y); c.quadraticCurveTo(x + len / 2, y - 3, x + len, y);
  }
  c.stroke();
}

/** Pevnina s útesem na jižní straně a stínem na vodě; překreslí se jen po změně plochy. */
export function drawLand(layer: Layer, c: C2D, key: string, level: number, cellAt: (x: number, y: number) => Cell): void {
  const color = LAND[level % LAND.length]!;
  layer.draw(c, key, (g) => {
    const land = (x: number, y: number): boolean => cellAt(x, y) === 'zabrano';
    const each = (fn: (x: number, y: number, px: number, py: number) => void): void => {
      for (let y = 0; y < GRID_H; y++) for (let x = 0; x < GRID_W; x++) if (land(x, y)) fn(x, y, x * CELL, y * CELL);
    };
    g.fillStyle = 'rgba(0,0,0,0.38)';
    each((x, y, px, py) => { if (!land(x + 1, y) || !land(x, y + 1)) g.fillRect(px + 6, py + 9, CELL, CELL); });
    each((x, y, px, py) => {
      if (land(x, y + 1)) return;
      g.fillStyle = shade(color, -0.55); g.fillRect(px, py + CELL - 1, CELL, 7);
      g.fillStyle = 'rgba(190,230,255,0.4)'; g.fillRect(px, py + CELL + 6, CELL, 1.4);
    });
    each((x, y, px, py) => {
      g.fillStyle = shade(color, (x + y) % 2 ? -0.1 : -0.04); g.fillRect(px, py, CELL + 0.4, CELL + 0.4);
      const k = grain(x, y);
      g.strokeStyle = withAlpha(k > 0.5 ? '#ffffff' : '#000000', 0.16); g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(px + 4 + k * 10, py + 13); g.lineTo(px + 3 + k * 10, py + 8); g.moveTo(px + 6 + k * 10, py + 13); g.lineTo(px + 8 + k * 10, py + 9); g.stroke();
      if (k > 0.94) { g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(px + 13, py + 6, 1.8, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = 'rgba(255,255,255,0.4)';
      if (y > 0 && !land(x, y - 1)) g.fillRect(px, py, CELL, 2);
      if (x > 0 && !land(x - 1, y)) g.fillRect(px, py, 2, CELL);
    });
  });
}

/** Rozdělaná stopa jako svítící lano mezi středy polí. */
export function drawTrail(c: C2D, start: Point | undefined, trail: readonly Point[], head: { x: number; y: number }, time: number): void {
  if (!trail.length) return;
  const line = (): void => {
    c.beginPath();
    const all = [...(start ? [start] : []), ...trail.slice(0, -1)];
    all.forEach((p, i) => (i ? c.lineTo((p.x + 0.5) * CELL, (p.y + 0.5) * CELL) : c.moveTo((p.x + 0.5) * CELL, (p.y + 0.5) * CELL)));
    c.lineTo(head.x, head.y);
    c.stroke();
  };
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.strokeStyle = withAlpha(herniPaleta.zluta, 0.22 + 0.08 * Math.sin(time * 9)); c.lineWidth = 15; line();
  c.strokeStyle = herniPaleta.oranzova; c.lineWidth = 6.5; line();
  c.strokeStyle = '#FFF3C4'; c.lineWidth = 2.4; line();
}

export function drawEnemy(c: C2D, enemy: Pick<Enemy, 'kind' | 'vx' | 'vy'>, x: number, y: number, time: number, bump: number): void {
  const hunter = enemy.kind === 'lovec';
  const color = hunter ? herniPaleta.ruzova : herniPaleta.cervena;
  const r = CELL * 0.46;
  groundShadow(c, x + 3, y + r + 2, r, r * 0.42, 0.15);
  glow(c, x, y, r * 2.2, color, 0.4);
  c.save();
  c.translate(x, y);
  c.scale(1 + bump * 0.22, 1 - bump * 0.18);
  if (hunter) {
    // Lovec je pila — tvarem odlišný od ježků ve vodě.
    c.rotate(time * 7);
    c.fillStyle = '#E5E7EB';
    c.beginPath();
    for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; const k = i % 2 ? r * 0.78 : r * 1.2; c.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
    c.fill();
    orb(c, 0, 0, r * 0.62, color);
  } else {
    c.fillStyle = shade(color, -0.35);
    c.beginPath();
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2 + time * 0.8; const k = i % 2 ? r * 0.85 : r * 1.28; c.lineTo(Math.cos(a) * k, Math.sin(a) * k); }
    c.fill();
    orb(c, 0, 0, r * 0.92, color);
  }
  c.restore();
  const lx = Math.sign(enemy.vx) * 1.6, ly = Math.sign(enemy.vy) * 1.4;
  for (const s of [-1, 1]) {
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x + s * 3.4 + lx * 0.6, y - 1 + ly * 0.5, 2.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#111318'; c.beginPath(); c.arc(x + s * 3.4 + lx, y - 1 + ly, 1.3, 0, Math.PI * 2); c.fill();
  }
}

/** Hráč: malé vozítko s kopulí. */
export function drawRover(c: C2D, x: number, y: number, angle: number, time: number): void {
  groundShadow(c, x + 3, y + 8, 11, 5);
  glow(c, x, y, 24, herniPaleta.zluta, 0.4);
  c.save();
  c.translate(x, y); c.rotate(angle);
  c.fillStyle = '#3B2A10';
  for (const s of [-1, 1]) { c.beginPath(); c.roundRect(-9, s * 7.4 - 2.4, 18, 4.8, 2); c.fill(); }
  const f = c.createLinearGradient(0, -8, 0, 8);
  f.addColorStop(0, '#FFE28A'); f.addColorStop(0.5, herniPaleta.zluta); f.addColorStop(1, '#B9790B');
  c.fillStyle = f;
  c.beginPath(); c.roundRect(-8.5, -6.8, 18, 13.6, 4); c.fill();
  c.fillStyle = '#BAE6FD';
  c.beginPath(); c.arc(1.5, 0, 4.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  c.beginPath(); c.arc(0, -1.6, 1.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = Math.sin(time * 10) > 0 ? '#ffffff' : '#FDE68A';
  c.beginPath(); c.arc(9, -4, 1.5, 0, Math.PI * 2); c.arc(9, 4, 1.5, 0, Math.PI * 2); c.fill();
  c.restore();
}
