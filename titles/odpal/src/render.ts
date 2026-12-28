/** Kresba Odpalu: lesklý kurt s odrazy, svítící pálky a míček s rotací. */

import { withAlpha, shade, glow, cached, roundRect, softShadow, orb } from '@vevit-games/engine';
import { BALL_RADIUS, FIELD_H, FIELD_W } from '@vevit-games/rules/odpal';

type C2D = CanvasRenderingContext2D;

export function drawCourt(c: C2D, left: string, right: string, four: boolean): void {
  cached(c, `kurt:${left}${right}${four}`, 0, 0, FIELD_W, FIELD_H, (g) => {
    const floor = g.createLinearGradient(0, 0, FIELD_W, FIELD_H);
    floor.addColorStop(0, '#1D2A4A'); floor.addColorStop(0.5, '#141B33'); floor.addColorStop(1, '#0E1226');
    g.fillStyle = floor;
    g.fillRect(0, 0, FIELD_W, FIELD_H);
    // Prkna podlahy
    for (let i = 0; i < 20; i++) {
      g.fillStyle = withAlpha('#ffffff', i % 2 ? 0.014 : 0.03);
      g.fillRect(0, i * 20, FIELD_W, 19);
    }
    for (const [x, color] of [[0, left], [FIELD_W, right]] as const) {
      const side = g.createRadialGradient(x, FIELD_H / 2, 0, x, FIELD_H / 2, 270);
      side.addColorStop(0, withAlpha(color, 0.24)); side.addColorStop(1, withAlpha(color, 0));
      g.fillStyle = side;
      g.fillRect(0, 0, FIELD_W, FIELD_H);
    }
    g.strokeStyle = withAlpha('#ffffff', 0.2); g.lineWidth = 3;
    g.strokeRect(10, 10, FIELD_W - 20, FIELD_H - 20);
    g.beginPath(); g.arc(FIELD_W / 2, FIELD_H / 2, 62, 0, Math.PI * 2); g.stroke();
    if (!four) {
      g.setLineDash([14, 12]);
      g.beginPath(); g.moveTo(FIELD_W / 2, 10); g.lineTo(FIELD_W / 2, FIELD_H - 10); g.stroke();
      g.setLineDash([]);
    }
    const shine = g.createLinearGradient(0, 0, FIELD_W, FIELD_H);
    shine.addColorStop(0.2, 'rgba(255,255,255,0)'); shine.addColorStop(0.32, 'rgba(255,255,255,0.055)'); shine.addColorStop(0.44, 'rgba(255,255,255,0)');
    g.fillStyle = shine;
    g.fillRect(0, 0, FIELD_W, FIELD_H);
  });
}

/** `hit` 1 → 0 po úderu: pálka se prohne a rozzáří. */
export function drawPaddle(c: C2D, x: number, y: number, w: number, h: number, color: string, hit: number, push: { x: number; y: number }): void {
  const cx = x + w / 2 - push.x * hit * 6;
  const cy = y + h / 2 - push.y * hit * 6;
  glow(c, cx, cy, Math.max(w, h) * (0.85 + hit * 0.6), color, 0.35 + hit * 0.65);
  softShadow(c, cx - w / 2 + 5, cy - h / 2 + 7, w, h, 6, 7, 0.55);
  c.save();
  c.translate(cx, cy);
  c.scale(1 + (w > h ? hit * 0.08 : hit * 0.25), 1 + (w > h ? hit * 0.25 : hit * 0.08));
  cached(c, `palka:${color}`, -w / 2, -h / 2, w, h, (g) => {
    const f = w > h ? g.createLinearGradient(0, 0, 0, h) : g.createLinearGradient(0, 0, w, 0);
    f.addColorStop(0, shade(color, 0.5)); f.addColorStop(0.45, color); f.addColorStop(1, shade(color, -0.45));
    g.fillStyle = f; roundRect(g, 0, 0, w, h, 6); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    if (w > h) roundRect(g, 7, 2.4, w - 14, 2, 1); else roundRect(g, 2.4, 7, 2, h - 14, 1);
    g.fill();
  }, 1);
  c.restore();
}

export function drawBall(c: C2D, x: number, y: number, angle: number, speed: number, spin: number, turn: number, trail: readonly { x: number; y: number }[], color: string): void {
  trail.forEach((p, i) => {
    const k = (i + 1) / trail.length;
    c.globalAlpha = k * 0.4;
    c.fillStyle = color;
    c.beginPath(); c.arc(p.x, p.y, BALL_RADIUS * (0.25 + k * 0.7), 0, Math.PI * 2); c.fill();
  });
  c.globalAlpha = 1;
  glow(c, x, y, BALL_RADIUS * (3.4 + Math.abs(spin) * 90), color, 0.75);
  c.fillStyle = 'rgba(0,0,0,0.4)';
  c.beginPath(); c.ellipse(x + 5, y + 7, BALL_RADIUS, BALL_RADIUS * 0.8, 0, 0, Math.PI * 2); c.fill();
  // Rychlý míček se protáhne ve směru letu.
  const stretch = Math.min(0.3, Math.max(0, speed - 6) * 0.05);
  c.save();
  c.translate(x, y); c.rotate(angle); c.scale(1 + stretch, 1 - stretch * 0.6); c.rotate(-angle);
  orb(c, 0, 0, BALL_RADIUS + 0.5, '#F4F6FF');
  c.rotate(turn);
  c.strokeStyle = withAlpha(color, 0.9); c.lineWidth = 1.6;
  c.beginPath(); c.arc(-BALL_RADIUS * 0.9, 0, BALL_RADIUS * 0.95, -0.85, 0.85); c.stroke();
  c.beginPath(); c.arc(BALL_RADIUS * 0.9, 0, BALL_RADIUS * 0.95, Math.PI - 0.85, Math.PI + 0.85); c.stroke();
  c.restore();
}
