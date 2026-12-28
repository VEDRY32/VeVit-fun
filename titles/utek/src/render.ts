/** Kresba Útěku: noční ulice ve vrstvách, překážky s objemem a stín s drápy v zádech. */

import { herniPaleta, withAlpha, shade, cached, ridge, stars, glow, groundShadow, block, orb, grain } from '@vevit-games/engine';
import { LANE_Y, RUNNER_H, RUNNER_W, RUNNER_X, WORLD_H, WORLD_W, type ObstacleKind } from '@vevit-games/rules/utek';

type C2D = CanvasRenderingContext2D;
const CURB = 96;

export function drawStreet(c: C2D, distance: number, time: number): void {
  cached(c, 'utek-nebe', 0, 0, WORLD_W, WORLD_H, (g) => {
    const f = g.createLinearGradient(0, 0, 0, CURB);
    f.addColorStop(0, '#0C0A24'); f.addColorStop(1, '#4A2A66');
    g.fillStyle = f; g.fillRect(0, 0, WORLD_W, CURB);
    const r = g.createLinearGradient(0, CURB, 0, WORLD_H);
    r.addColorStop(0, '#2B2844'); r.addColorStop(1, '#17152A');
    g.fillStyle = r; g.fillRect(0, CURB, WORLD_W, WORLD_H - CURB);
  });
  stars(c, WORLD_W, 60, distance * 0.01, 0, time, 34);
  glow(c, 560, 34, 60, '#E9D5FF', 0.6);
  c.fillStyle = '#F5F0FF'; c.beginPath(); c.arc(560, 34, 13, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(160,140,200,0.4)'; c.beginPath(); c.arc(565, 31, 3, 0, Math.PI * 2); c.arc(555, 38, 2, 0, Math.PI * 2); c.fill();
  ridge(c, WORLD_W, CURB, 70, distance * 0.05, '#2E1F4F', 'mesto', 4);
  ridge(c, WORLD_W, CURB, 52, distance * 0.12, '#1F1739', 'mesto', 9);
  // Fasády s okny běží blíž, a proto rychleji.
  const step = 118;
  for (let i = Math.floor((distance * 0.3) / step) - 1; i * step - distance * 0.3 < WORLD_W; i++) {
    const x = i * step - distance * 0.3, h = 34 + grain(i, 1) * 32;
    c.fillStyle = grain(i, 2) > 0.5 ? '#150F2A' : '#1A1430';
    c.fillRect(x, CURB - h, step - 12, h);
    for (let wy = 0; wy * 13 < h - 14; wy++) for (let wx = 0; wx < 6; wx++) {
      const lit = grain(i * 7 + wx, wy + 3) > 0.58;
      c.fillStyle = lit ? withAlpha(grain(i, wx) > 0.5 ? '#FFD48A' : '#8AD8FF', 0.8) : 'rgba(255,255,255,0.05)';
      c.fillRect(x + 9 + wx * 16, CURB - h + 7 + wy * 13, 7, 7);
    }
  }
  // Obrubník a dlažba.
  c.fillStyle = '#5A5478'; c.fillRect(0, CURB - 3, WORLD_W, 5);
  c.fillStyle = '#3A3558'; c.fillRect(0, CURB + 2, WORLD_W, 5);
  LANE_Y.forEach((y, lane) => {
    c.fillStyle = withAlpha('#ffffff', lane % 2 ? 0.03 : 0.055);
    c.fillRect(0, y - 30, WORLD_W, 76);
    const s = 74;
    c.strokeStyle = 'rgba(0,0,0,0.24)'; c.lineWidth = 1.5;
    c.beginPath();
    for (let x = -(distance % s); x < WORLD_W + 20; x += s) { c.moveTo(x + 8, y - 30); c.lineTo(x - 8, y + 46); }
    c.stroke();
    if (lane === 2) return;
    c.fillStyle = 'rgba(255,220,140,0.42)';
    for (let x = -(distance % 96); x < WORLD_W; x += 96) { c.beginPath(); c.moveTo(x + 2, y + 44); c.lineTo(x + 46, y + 44); c.lineTo(x + 44, y + 48); c.lineTo(x, y + 48); c.fill(); }
  });
  // Lampy s kuželem světla.
  const gap = 340;
  for (let i = Math.floor(distance / gap); i * gap - distance < WORLD_W + 80; i++) {
    const x = i * gap - distance;
    cached(c, 'utek-kuzel', x - 90, 30, 180, 220, (g) => {
      const f = g.createLinearGradient(0, 0, 0, 220); f.addColorStop(0, 'rgba(255,214,140,0.36)'); f.addColorStop(1, 'rgba(255,214,140,0)');
      g.fillStyle = f; g.beginPath(); g.moveTo(84, 0); g.lineTo(96, 0); g.lineTo(178, 220); g.lineTo(2, 220); g.fill();
    });
    c.fillStyle = '#0D0A1C'; c.fillRect(x - 2.5, 28, 5, CURB - 28); c.fillRect(x - 9, 24, 18, 6);
    glow(c, x, 31, 26, '#FFD68C', 0.9);
  }
}

export function drawObstacle(c: C2D, o: { kind: ObstacleKind; x: number; w: number }, y: number, time: number): void {
  const { x, w, kind } = o;
  if (kind === 'dira') {
    cached(c, 'utek-dira', x, y - 2, w, 24, (g) => {
      g.fillStyle = '#6A6390'; g.beginPath(); g.ellipse(w / 2, 12, w / 2, 12, 0, 0, Math.PI * 2); g.fill();
      g.save(); g.beginPath(); g.ellipse(w / 2, 12.5, w / 2 - 3, 9.6, 0, 0, Math.PI * 2); g.clip();
      const f = g.createLinearGradient(0, 2, 0, 24); f.addColorStop(0, '#000000'); f.addColorStop(1, '#241D44');
      g.fillStyle = f; g.fillRect(0, 0, w, 24);
      g.fillStyle = '#3E375F'; g.fillRect(0, 0, w, 5);
      g.restore();
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(4, 6); g.lineTo(-4, 1); g.moveTo(w - 6, 18); g.lineTo(w + 4, 23); g.stroke();
    }, 6);
    return;
  }
  groundShadow(c, x + w / 2 + 6, y + 14, w * 0.8, 7);
  if (kind === 'zavora') {
    c.fillStyle = '#3B3658'; c.fillRect(x + 2, y - 26, 5, 40); c.fillRect(x + w - 7, y - 26, 5, 40);
    block(c, x - 5, y - 30, w + 10, 13, '#F1F5F9', { radius: 3, depth: 4, shadow: false });
    block(c, x - 5, y - 10, w + 10, 13, '#F1F5F9', { radius: 3, depth: 4, shadow: false });
    c.fillStyle = herniPaleta.cervena;
    for (const by of [y - 30, y - 10]) for (let i = 0; i < 2; i++) { const bx = x - 2 + i * 17; c.beginPath(); c.moveTo(bx + 5, by); c.lineTo(bx + 13, by); c.lineTo(bx + 8, by + 13); c.lineTo(bx, by + 13); c.fill(); }
    const on = Math.floor(time * 4) % 2 === 0;
    if (on) glow(c, x + w / 2, y - 36, 22, herniPaleta.oranzova, 1);
    orb(c, x + w / 2, y - 35, 4.5, on ? '#FDBA74' : '#7C2D12');
    return;
  }
  block(c, x, y - 24, w, 30, '#B97A41', { radius: 3, depth: 9, shadow: false, gloss: 0.12 });
  c.strokeStyle = 'rgba(70,35,10,0.55)'; c.lineWidth = 2.6;
  c.strokeRect(x + 3, y - 21, w - 6, 24);
  c.beginPath(); c.moveTo(x + 4, y - 20); c.lineTo(x + w - 4, y + 2); c.stroke();
}

export function drawPickup(c: C2D, x: number, y: number, time: number): void {
  const by = y - 9 + Math.sin(time * 5 + x * 0.01) * 3;
  groundShadow(c, x + 3, y + 12, 9, 4, 0.4);
  glow(c, x, by, 28, herniPaleta.zluta, 0.7);
  // Baterka: světlo, kterého se stín bojí.
  c.save(); c.translate(x, by); c.rotate(-0.5 + Math.sin(time * 3) * 0.15);
  c.fillStyle = '#334155'; c.beginPath(); c.roundRect(-11, -3.5, 14, 7, 2.5); c.fill();
  c.fillStyle = '#94A3B8'; c.beginPath(); c.moveTo(3, -3.5); c.lineTo(9, -6.5); c.lineTo(9, 6.5); c.lineTo(3, 3.5); c.fill();
  c.fillStyle = '#FEF9C3'; c.beginPath(); c.ellipse(9, 0, 2.4, 6.5, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(254,249,195,0.25)'; c.beginPath(); c.moveTo(10, -6); c.lineTo(30, -13); c.lineTo(30, 13); c.lineTo(10, 6); c.fill();
  c.restore();
}

/** Běžec s batohem; ve skoku se natáhne a stín zůstane na zemi. */
export function drawRunner(c: C2D, x: number, y: number, hop: number, phase: number, color: string, hurt: boolean): void {
  const cx = x + RUNNER_W / 2, foot = y + RUNNER_H;
  groundShadow(c, cx + 5, foot, 16, 6, hop / 60);
  if (hurt && Math.floor(phase / 5) % 2 === 0) return;
  const run = phase * 0.34, s = Math.sin(run), air = hop > 0;
  c.save();
  c.translate(cx, foot - hop - (air ? 0 : Math.abs(Math.cos(run)) * 2.5));
  c.rotate(air ? 0.02 : 0.13);
  c.lineCap = 'round'; c.lineJoin = 'round';
  const leg = (k: number, tone: string): void => {
    const hipA = air ? 0.9 * k : k * 0.95;
    const kx = Math.sin(hipA) * 9, ky = -15 + Math.cos(hipA) * 8;
    const bend = air ? 0.7 : 0.25 + Math.max(0, -Math.cos(run + (k === s ? 0 : Math.PI))) * 1.1;
    const fx = kx + Math.sin(hipA - bend) * 9, fy = ky + Math.cos(hipA - bend) * 8;
    c.strokeStyle = tone; c.lineWidth = 5; c.beginPath(); c.moveTo(0, -16); c.lineTo(kx, ky); c.lineTo(fx, fy); c.stroke();
    c.strokeStyle = '#F8FAFC'; c.lineWidth = 4; c.beginPath(); c.moveTo(fx - 1, fy); c.lineTo(fx + 4.5, fy - 0.5); c.stroke();
  };
  const arm = (k: number, tone: string): void => { c.strokeStyle = tone; c.lineWidth = 4.2; c.beginPath(); c.moveTo(1, -27); c.lineTo(1 - k * 7, -20); c.lineTo(5 - k * 8, -16 - Math.abs(k) * 5); c.stroke(); };
  leg(-s, '#1E293B'); arm(-s, shade(color, -0.45));
  c.fillStyle = '#4C3B7A'; c.beginPath(); c.roundRect(-13, -31, 9, 15, 4); c.fill();
  const f = c.createLinearGradient(-8, -32, 9, -14); f.addColorStop(0, shade(color, 0.3)); f.addColorStop(1, shade(color, -0.3));
  c.fillStyle = f; c.beginPath(); c.roundRect(-7, -32, 14, 18, 6); c.fill();
  leg(s, '#334155'); arm(s, color);
  c.fillStyle = '#F2C09B'; c.beginPath(); c.arc(3, -38, 7.4, 0, Math.PI * 2); c.fill();
  // Vlasy vlají dozadu.
  c.fillStyle = '#5B2C1A'; c.beginPath(); c.arc(1.5, -40.5, 7.6, Math.PI * 0.85, Math.PI * 1.95);
  c.quadraticCurveTo(-4, -42, -14, -40 + Math.sin(run * 0.8) * 3); c.quadraticCurveTo(-8, -35, -5, -36); c.fill();
  c.fillStyle = '#111827'; c.beginPath(); c.ellipse(7, -38, 1.2, 1.9, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}

/** Stín: vlnící se masa s očima; čím blíž je, tím delší má drápy. */
export function drawChaser(c: C2D, chase: number, time: number): void {
  const edge = -10 + chase * (RUNNER_X + 14);
  const body = (shift: number, amp: number): void => {
    c.beginPath(); c.moveTo(-40, -20);
    for (let y = -20; y <= WORLD_H + 20; y += 9) {
      const spike = Math.pow(Math.abs(Math.sin(y * 0.031 + time * 0.9)), 5) * (18 + chase * 34);
      c.lineTo(edge + shift + Math.sin(y * 0.05 + time * 3) * amp + spike, y);
    }
    c.lineTo(-40, WORLD_H + 20); c.fill();
  };
  const haze = c.createLinearGradient(0, 0, edge + 90, 0);
  haze.addColorStop(0, withAlpha(herniPaleta.fialova, 0.4)); haze.addColorStop(1, withAlpha(herniPaleta.fialova, 0));
  c.fillStyle = haze; c.fillRect(0, 0, edge + 90, WORLD_H);
  c.fillStyle = withAlpha(herniPaleta.fialova, 0.5); body(6, 9);
  const f = c.createLinearGradient(0, 0, Math.max(1, edge + 30), 0); f.addColorStop(0, '#030208'); f.addColorStop(1, '#1B0F33');
  c.fillStyle = f; body(0, 7);
  if (edge < 14) return;
  const ey = 196 + Math.sin(time * 1.3) * 26, ex = edge * 0.52, k = Math.min(1, edge / 70), open = Math.sin(time * 0.9) > 0.97 ? 0.1 : 1;
  for (const s of [-1, 1]) {
    glow(c, ex + s * 16 * k, ey, 26 * k, herniPaleta.ruzova, 0.9);
    c.fillStyle = '#FFE4F1'; c.save(); c.translate(ex + s * 16 * k, ey); c.rotate(s * 0.35); c.beginPath(); c.ellipse(0, 0, 9 * k, 5 * k * open, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#4A0628'; c.beginPath(); c.ellipse(3 * k, 0, 2 * k, 4.6 * k * open, 0, 0, Math.PI * 2); c.fill(); c.restore();
  }
}
