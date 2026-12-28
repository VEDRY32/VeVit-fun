/** Kresba Bublináře: skleněné bubliny s odrazem okna a duhovým lemem, dělo a pole pod hladinou. */

import { herniPaleta, withAlpha, shade, cached, backdrop, grain, block, glow } from '@vevit-games/engine';

type C2D = CanvasRenderingContext2D;
export const R = 20;
export const COLORS = [herniPaleta.cervena, herniPaleta.modra, herniPaleta.zelena, herniPaleta.zluta, herniPaleta.fialova, herniPaleta.tyrkys];
const MARKS = ['●', '▲', '■', '◆', '★', '✚'];

export function drawBubble(c: C2D, x: number, y: number, color: number, colorblind: boolean, scale = 1, alpha = 1): void {
  if (alpha <= 0 || scale <= 0) return;
  const base = COLORS[color]!;
  c.save();
  c.globalAlpha *= alpha;
  c.translate(x, y); c.scale(scale, scale);
  cached(c, `bublina:${color}:${colorblind}`, -R, -R, R * 2, R * 2, (g) => {
    g.translate(R, R);
    g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(1.5, 2.5, R - 1, 0, Math.PI * 2); g.fill();
    const f = g.createRadialGradient(-R * 0.3, -R * 0.35, R * 0.1, 0, 0, R - 1);
    f.addColorStop(0, shade(base, 0.5)); f.addColorStop(0.45, base); f.addColorStop(0.85, shade(base, -0.4)); f.addColorStop(1, shade(base, 0.15));
    g.fillStyle = f; g.beginPath(); g.arc(0, 0, R - 1, 0, Math.PI * 2); g.fill();
    g.save(); g.clip();
    // Odražené světlo zespodu a duhový lem.
    const rim = g.createRadialGradient(R * 0.25, R * 0.45, 0, R * 0.25, R * 0.45, R * 0.8); rim.addColorStop(0, withAlpha(shade(base, 0.7), 0.55)); rim.addColorStop(1, withAlpha(base, 0));
    g.fillStyle = rim; g.fillRect(-R, -R, R * 2, R * 2);
    ['#F472B6', '#FDE047', '#67E8F9'].forEach((tone, i) => { g.strokeStyle = withAlpha(tone, 0.4); g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, R - 2.6 - i * 1.3, 0.1 + i * 0.12, 1.5 + i * 0.1); g.stroke(); });
    // Okno odražené v horní části.
    g.rotate(-0.4);
    g.fillStyle = 'rgba(255,255,255,0.82)';
    g.beginPath(); g.roundRect(-R * 0.36, -R * 0.78, R * 0.32, R * 0.3, 2); g.roundRect(0, -R * 0.78, R * 0.32, R * 0.3, 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.roundRect(-R * 0.36, -R * 0.43, R * 0.32, R * 0.16, 2); g.roundRect(0, -R * 0.43, R * 0.32, R * 0.16, 2); g.fill();
    g.restore();
    if (colorblind) { g.fillStyle = 'rgba(0,0,0,0.62)'; g.font = '700 15px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(MARKS[color]!, 0, 3); }
  }, 3);
  c.restore();
}

export function drawTank(c: C2D, w: number, h: number, x: number, top: number, width: number, time: number): void {
  backdrop(c, w, h, { top: '#132B52', bottom: '#050B1D', light: '#38BDF8', vignette: 0.5 });
  c.fillStyle = 'rgba(3,10,28,0.5)'; c.fillRect(x, top, width, h - top);
  // Světlo shora se vlní a drobné bublinky stoupají.
  c.save(); c.beginPath(); c.rect(x, top, width, h - top); c.clip();
  for (let i = 0; i < 4; i++) {
    const cx = x + width * (0.15 + i * 0.25) + Math.sin(time * 0.4 + i) * 20;
    c.fillStyle = `rgba(125,211,252,${0.035 + 0.015 * Math.sin(time * 0.7 + i * 2)})`;
    c.beginPath(); c.moveTo(cx - 18, top); c.lineTo(cx + 18, top); c.lineTo(cx + 110, h); c.lineTo(cx - 10, h); c.fill();
  }
  c.strokeStyle = 'rgba(186,230,253,0.2)'; c.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const p = (grain(i, 1) + time * (0.03 + grain(i, 2) * 0.05)) % 1, r = 1.5 + grain(i, 3) * 4;
    c.beginPath(); c.arc(x + grain(i, 4) * width + Math.sin(time + i) * 5, h - p * (h - top), r, 0, Math.PI * 2); c.stroke();
  }
  c.restore();
  block(c, x - 12, top - 6, 12, h - top + 20, '#46628F', { radius: 4 });
  block(c, x + width, top - 6, 12, h - top + 20, '#46628F', { radius: 4 });
  block(c, x - 12, top - 10, width + 24, 12, '#5D7FB5', { radius: 5 });
}

export function drawCannon(c: C2D, x: number, y: number, angle: number, recoil: number): void {
  c.save(); c.translate(x, y); c.rotate(angle + Math.PI / 2); c.translate(0, recoil * 9);
  block(c, -15, -52, 30, 46, '#8FA6C9', { radius: 7 });
  block(c, -18, -58, 36, 11, '#C4D3EA', { radius: 5, shadow: false });
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.fillRect(-15, -28, 30, 3);
  c.restore();
  const f = c.createRadialGradient(x - 14, y - 6, 3, x, y + 8, 46); f.addColorStop(0, '#B8C9E4'); f.addColorStop(0.5, '#5D7FB5'); f.addColorStop(1, '#1E2F50');
  c.fillStyle = f; c.beginPath(); c.arc(x, y + 14, 38, Math.PI, 0); c.lineTo(x + 46, y + 40); c.lineTo(x - 46, y + 40); c.fill();
  c.fillStyle = '#0B1730'; c.beginPath(); c.arc(x, y, R + 3, 0, Math.PI * 2); c.fill();
}

/** Tečkovaná dráha: tečky plynou směrem letu a slábnou s délkou. */
export function drawAim(c: C2D, points: { x: number; y: number }[], color: number, time: number, ghost: { x: number; y: number } | null): void {
  let left = (time * 46) % 17, total = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, len = Math.hypot(b.x - a.x, b.y - a.y);
    for (; left < len; left += 17) {
      const k = left / len, at = total + left;
      c.fillStyle = withAlpha(shade(COLORS[color]!, 0.45), Math.max(0.12, 0.85 - at / 850));
      c.beginPath(); c.arc(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k, Math.max(1.4, 3.6 - at / 330), 0, Math.PI * 2); c.fill();
    }
    left -= len; total += len;
  }
  if (!ghost) return;
  glow(c, ghost.x, ghost.y, R * 1.5, COLORS[color]!, 0.4);
  c.strokeStyle = withAlpha('#ffffff', 0.6); c.lineWidth = 1.6; c.setLineDash([4, 4]); c.beginPath(); c.arc(ghost.x, ghost.y, R - 2, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
}

/** Prasknutí: blána se rozestoupí a zmizí. */
export function drawPop(c: C2D, x: number, y: number, color: number, t: number): void {
  c.strokeStyle = withAlpha(shade(COLORS[color]!, 0.4), 1 - t); c.lineWidth = 3.4 * (1 - t) + 0.4;
  const r = R * (0.9 + t * 0.8);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + color; c.beginPath(); c.arc(x, y, r, a, a + 0.6 * (1 - t)); c.stroke(); }
}
