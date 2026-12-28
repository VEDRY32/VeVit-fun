/** Kresba Hladovce: prostorové zdi se září, Prachoši s vlajícími chloupky a slizoun. */

import { herniPaleta, paleta, withAlpha, shade, glow, groundShadow, orb, grain, type Layer } from '@vevit-games/engine';
import { MAZE_H, MAZE_W, type Chaser, type ChaserKind, type Dir } from '@vevit-games/rules/hladovec';

type C2D = CanvasRenderingContext2D;

export const PLAYER_COLOR = paleta.zelena;
export const CHASER_COLORS: Record<ChaserKind, string> = {
  lovec: herniPaleta.cervena, nadbihac: herniPaleta.zluta, nahoda: herniPaleta.fialova, plachy: herniPaleta.tyrkys,
};
const WALLS = ['#3B4DA8', '#7C3AA8', '#1F7A8C', '#A84B3B', '#3B8C5A'];

/** Bludiště se nakreslí jednou za úroveň: podlaha, stín zdí, zdi jako zaoblené bloky a svítící hrana. */
export function drawMaze(layer: Layer, c: C2D, level: number, cell: number, passable: (x: number, y: number) => boolean, x = 0, y = 0): void {
  const color = WALLS[level % WALLS.length]!;
  layer.draw(c, `${level}`, (g) => {
    const w = MAZE_W * cell, h = MAZE_H * cell;
    const floor = g.createLinearGradient(0, 0, w, h);
    floor.addColorStop(0, '#151A30'); floor.addColorStop(1, '#0A0D1A');
    g.fillStyle = floor;
    g.fillRect(0, 0, w, h);
    for (let gy = 0; gy < MAZE_H; gy++) for (let gx = 0; gx < MAZE_W; gx++) {
      g.fillStyle = withAlpha('#ffffff', (gx + gy) % 2 ? 0.018 : 0.034);
      g.fillRect(gx * cell, gy * cell, cell, cell);
    }
    const solid = (gx: number, gy: number): boolean => gx < 0 || gy < 0 || gx >= MAZE_W || gy >= MAZE_H || !passable(gx, gy);
    // Obrys spojených zdí jako jediná cesta: střed každého bloku a můstky k sousedům.
    const path = (inset: number): void => {
      g.beginPath();
      for (let gy = 0; gy < MAZE_H; gy++) for (let gx = 0; gx < MAZE_W; gx++) {
        if (!solid(gx, gy)) continue;
        const px = gx * cell, py = gy * cell, s = cell - inset * 2;
        g.roundRect(px + inset, py + inset, s, s, Math.max(1, cell * 0.3 - inset * 0.4));
        if (solid(gx + 1, gy)) g.rect(px + cell / 2, py + inset, cell, s);
        if (solid(gx, gy + 1)) g.rect(px + inset, py + cell / 2, s, cell);
        if (solid(gx + 1, gy) && solid(gx, gy + 1) && solid(gx + 1, gy + 1)) g.rect(px + cell / 2, py + cell / 2, cell, cell);
      }
    };
    g.save(); g.translate(4, 6); g.fillStyle = 'rgba(0,0,0,0.5)'; path(3); g.fill(); g.restore();
    g.save(); g.shadowColor = color; g.shadowBlur = 16; g.fillStyle = color; path(2.5); g.fill(); g.restore();
    g.fillStyle = shade(color, 0.45); path(2.5); g.fill();
    const top = g.createLinearGradient(0, 0, w, h);
    top.addColorStop(0, shade(color, -0.3)); top.addColorStop(1, shade(color, -0.62));
    g.fillStyle = top; path(4.6); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.22)'; path(8); g.fill();
  }, x, y);
}

export function drawDot(c: C2D, x: number, y: number, big: boolean, time: number, seed: number): void {
  if (big) {
    const r = 6.5 + Math.sin(time * 6) * 1.2;
    glow(c, x, y, r * 3.6, herniPaleta.zluta, 0.75);
    orb(c, x, y, r, herniPaleta.zluta);
    return;
  }
  const shine = 0.75 + 0.25 * Math.sin(time * 4 + seed);
  c.fillStyle = withAlpha('#FFE08A', shine);
  c.beginPath(); c.arc(x, y, 2.7, 0, Math.PI * 2); c.fill();
}

export function drawCherry(c: C2D, x: number, y: number, time: number): void {
  const bob = Math.sin(time * 4) * 1.5;
  groundShadow(c, x + 1, y + 9, 10, 4, 0.1);
  glow(c, x, y, 24, herniPaleta.ruzova, 0.45);
  c.strokeStyle = '#7BC96F'; c.lineWidth = 2; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x - 4, y + 2 + bob); c.quadraticCurveTo(x - 2, y - 6 + bob, x + 4, y - 10 + bob); c.quadraticCurveTo(x + 5, y - 4 + bob, x + 5, y + bob); c.stroke();
  orb(c, x - 5, y + 4 + bob, 5, herniPaleta.cervena); orb(c, x + 5, y + 3 + bob, 5, herniPaleta.cervena);
}

const LOOK: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function eyes(c: C2D, x: number, y: number, r: number, dir: Dir, scared: boolean): void {
  const [lx, ly] = LOOK[dir];
  for (const s of [-1, 1]) {
    const ex = x + s * r * 0.32 + lx * r * 0.1, ey = y - r * 0.14 + ly * r * 0.08;
    c.fillStyle = '#ffffff';
    c.beginPath(); c.ellipse(ex, ey, r * 0.25, r * 0.31, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = scared ? '#312E81' : '#0B0D18';
    c.beginPath(); c.arc(ex + lx * r * 0.11, ey + ly * r * 0.14, r * (scared ? 0.09 : 0.14), 0, Math.PI * 2); c.fill();
  }
}

/** Chlupatý chomáč prachu; oči míří, kam jde, vystrašený se třese. */
export function drawChaser(c: C2D, chaser: Pick<Chaser, 'kind' | 'mode' | 'direction'>, x: number, y: number, radius: number, frightened: boolean, time: number): void {
  if (chaser.mode === 'navrat') { glow(c, x, y, radius * 1.2, '#ffffff', 0.25); eyes(c, x, y, radius, chaser.direction, false); return; }
  const color = frightened ? '#4F56D8' : CHASER_COLORS[chaser.kind];
  const bob = Math.sin(time * 9 + x * 0.05) * 1.1;
  const px = x + (frightened ? Math.sin(time * 48) * 0.9 : 0);
  const py = y + bob - 1;
  groundShadow(c, x + 2, y + radius * 0.78, radius * 0.85, radius * 0.32, 0.1);
  glow(c, px, py, radius * 1.7, color, 0.35);
  // Chloupky vlají proti směru pohybu.
  const [lx, ly] = LOOK[chaser.direction];
  c.strokeStyle = shade(color, -0.18); c.lineWidth = 2.6; c.lineCap = 'round';
  c.beginPath();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const len = radius * (0.96 + 0.16 * grain(i, 3) + 0.05 * Math.sin(time * 12 + i * 2));
    c.moveTo(px + Math.cos(a) * radius * 0.6, py + Math.sin(a) * radius * 0.6);
    c.lineTo(px + Math.cos(a) * len - lx * 2.4, py + Math.sin(a) * len - ly * 2.4);
  }
  c.stroke();
  const f = c.createRadialGradient(px - radius * 0.3, py - radius * 0.35, 1, px, py, radius * 0.9);
  f.addColorStop(0, shade(color, 0.4)); f.addColorStop(0.55, color); f.addColorStop(1, shade(color, -0.4));
  c.fillStyle = f;
  c.beginPath(); c.arc(px, py, radius * 0.82, 0, Math.PI * 2); c.fill();
  eyes(c, px, py, radius, chaser.direction, frightened);
  c.strokeStyle = frightened ? '#ffffff' : withAlpha('#0B0D18', 0.75); c.lineWidth = 1.5;
  c.beginPath();
  if (frightened) for (let i = 0; i <= 4; i++) c.lineTo(px - 5 + i * 2.5, py + radius * 0.42 + (i % 2 ? -1.6 : 1));
  else c.arc(px, py + radius * 0.62, radius * 0.24, Math.PI * 1.15, Math.PI * 1.85);
  c.stroke();
  // Povahu prozradí i tvar: lovec má obočí, plachý ruměnec, náhodný anténu, nadbíhač čepici.
  if (frightened) return;
  if (chaser.kind === 'lovec') { c.strokeStyle = '#0B0D18'; c.lineWidth = 2; c.beginPath(); c.moveTo(px - 7, py - 7); c.lineTo(px - 2, py - 4.5); c.moveTo(px + 7, py - 7); c.lineTo(px + 2, py - 4.5); c.stroke(); }
  if (chaser.kind === 'plachy') { c.fillStyle = withAlpha(herniPaleta.ruzova, 0.7); c.beginPath(); c.arc(px - 6, py + 3, 1.8, 0, Math.PI * 2); c.arc(px + 6, py + 3, 1.8, 0, Math.PI * 2); c.fill(); }
  if (chaser.kind === 'nahoda') { c.strokeStyle = color; c.lineWidth = 1.6; const s = Math.sin(time * 7) * 2; c.beginPath(); c.moveTo(px, py - 8); c.lineTo(px + s, py - 15); c.stroke(); c.fillStyle = '#ffffff'; c.beginPath(); c.arc(px + s, py - 15, 1.9, 0, Math.PI * 2); c.fill(); }
  if (chaser.kind === 'nadbihac') { c.fillStyle = shade(color, -0.5); c.beginPath(); c.arc(px, py - 5, 6.4, Math.PI, 0); c.fill(); c.fillRect(px + lx * 3 - 5, py - 6, 10, 2); }
}

/** Zelený slizoun: protahuje se ve směru pohybu a při jídle otevírá pusu. */
export function drawPlayer(c: C2D, x: number, y: number, r: number, dir: Dir, time: number, mouth: number, scale = 1): void {
  const [lx, ly] = LOOK[dir];
  const wave = Math.sin(time * 14) * 0.06;
  groundShadow(c, x + 2, y + r * 0.8, r * 0.95, r * 0.34);
  glow(c, x, y, r * 2, PLAYER_COLOR, 0.4);
  c.save();
  c.translate(x, y + r * 0.72);
  c.scale((1 + (lx ? 0.07 : -0.04) + wave) * scale, (1 + (ly ? 0.09 : -0.03) - wave) * scale);
  c.translate(0, -r * 0.72);
  const f = c.createRadialGradient(-r * 0.3, -r * 0.45, 1, 0, 0, r * 1.05);
  f.addColorStop(0, '#A7F3D0'); f.addColorStop(0.45, PLAYER_COLOR); f.addColorStop(1, '#065F46');
  c.fillStyle = f;
  c.beginPath();
  c.arc(0, -r * 0.08, r * 0.86, Math.PI, 0);
  c.bezierCurveTo(r * 0.98, r * 0.9, r * 0.45, r * 0.72, 0, r * 0.78);
  c.bezierCurveTo(-r * 0.45, r * 0.72, -r * 0.98, r * 0.9, -r * 0.86, -r * 0.08);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.6)';
  c.beginPath(); c.ellipse(-r * 0.36, -r * 0.55, r * 0.2, r * 0.1, -0.6, 0, Math.PI * 2); c.fill();
  eyes(c, lx * r * 0.12, ly * r * 0.12, r, dir, false);
  c.fillStyle = '#7F1D3A';
  c.beginPath(); c.ellipse(lx * r * 0.2, r * 0.36 + ly * r * 0.1, r * (0.2 + mouth * 0.08), r * (0.05 + mouth * 0.17), 0, 0, Math.PI * 2); c.fill();
  c.restore();
}
