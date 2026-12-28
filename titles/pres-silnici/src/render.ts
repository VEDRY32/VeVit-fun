/** Kresba Přes silnici: pruhy s hloubkou, auta s objemem, tekoucí řeka a ježek. */

import { herniPaleta, withAlpha, shade, cached, glow, groundShadow, grain, orb } from '@vevit-games/engine';

type C2D = CanvasRenderingContext2D;
export const CELL = 60;
export type LaneKind = 'trava' | 'silnice' | 'reka' | 'koleje';

export function drawGround(c: C2D, kind: LaneKind, r: number, y: number, w: number, flow: number, time: number, above: LaneKind, below: LaneKind): void {
  if (kind === 'reka') {
    cached(c, 'cesta-voda', 0, y, w, CELL + 1, (g) => { const f = g.createLinearGradient(0, 0, 0, CELL); f.addColorStop(0, '#1C86C9'); f.addColorStop(0.5, '#1470B0'); f.addColorStop(1, '#1A7FC1'); g.fillStyle = f; g.fillRect(0, 0, w, CELL + 1); });
    c.lineCap = 'round';
    for (let i = 0; i < 11; i++) {
      const sp = w + 80, x = ((((grain(i, r) * sp + flow * (0.8 + grain(r, i) * 0.4)) % sp) + sp) % sp) - 40, yy = y + 8 + grain(i, r + 50) * (CELL - 16), len = 10 + grain(i + 4, r) * 20;
      c.strokeStyle = withAlpha('#D6F1FF', 0.16 + 0.16 * Math.sin(time * 2 + i)); c.lineWidth = 2;
      c.beginPath(); c.moveTo(x, yy); c.quadraticCurveTo(x + len / 2, yy - 3 + Math.sin(time * 3 + i) * 2, x + len, yy); c.stroke();
    }
    // Břehy: nahoře stín hrany, dole pěna.
    if (above !== 'reka') { c.fillStyle = 'rgba(4,20,45,0.45)'; c.fillRect(0, y, w, 9); }
    if (below !== 'reka') { c.fillStyle = 'rgba(226,245,255,0.55)'; for (let x = -10; x < w; x += 18) { c.beginPath(); c.ellipse(x + 9 + Math.sin(time * 1.5 + x) * 2, y + CELL - 1, 10, 3, 0, 0, Math.PI * 2); c.fill(); } }
    return;
  }
  cached(c, `cesta-${kind}${((r % 6) + 6) % 6}`, 0, y, w, CELL + 1, (g) => {
    const s = ((r % 6) + 6) % 6;
    if (kind === 'trava') {
      g.fillStyle = s % 2 ? '#5E9A3A' : '#69A842'; g.fillRect(0, 0, w, CELL + 1);
      for (let i = 0; i < 60; i++) {
        const x = grain(i, s) * w, yy = 6 + grain(i, s + 9) * (CELL - 8), k = grain(i, s + 20);
        g.strokeStyle = withAlpha(k > 0.5 ? '#B8E07A' : '#2F5E1E', 0.5); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, yy); g.lineTo(x - 1.5, yy - 5); g.moveTo(x + 2, yy); g.lineTo(x + 3.5, yy - 4); g.stroke();
        if (k > 0.93) { g.fillStyle = k > 0.965 ? '#ffffff' : '#FDE047'; for (let p = 0; p < 5; p++) { g.beginPath(); g.arc(x + Math.cos(p * 1.26) * 2.2, yy + Math.sin(p * 1.26) * 2.2, 1.4, 0, Math.PI * 2); g.fill(); } }
      }
    } else if (kind === 'silnice') {
      g.fillStyle = '#3A404D'; g.fillRect(0, 0, w, CELL + 1);
      for (let i = 0; i < 260; i++) { g.fillStyle = withAlpha(grain(i, s) > 0.5 ? '#ffffff' : '#000000', 0.07); g.fillRect(grain(i, s + 1) * w, grain(i, s + 2) * CELL, 1.8, 1.4); }
      g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 13, w, 9); g.fillRect(0, CELL - 22, w, 9);
    } else {
      g.fillStyle = '#6B6157'; g.fillRect(0, 0, w, CELL + 1);
      for (let i = 0; i < 420; i++) { g.fillStyle = shade('#8A7F73', grain(i, s) * 0.7 - 0.4); g.beginPath(); g.ellipse(grain(i, s + 1) * w, grain(i, s + 2) * CELL, 2.6, 1.9, 0, 0, Math.PI * 2); g.fill(); }
      for (let x = 2; x < w; x += 20) { g.fillStyle = '#3F2C1C'; g.fillRect(x, 8, 10, CELL - 13); g.fillStyle = '#6B4A2E'; g.fillRect(x, 8, 10, CELL - 17); }
      for (const ry of [15, CELL - 21]) { g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(0, ry + 4, w, 3); g.fillStyle = '#A8B0BC'; g.fillRect(0, ry, w, 4); g.fillStyle = '#EEF2F7'; g.fillRect(0, ry, w, 1.4); }
    }
  });
  if (kind === 'silnice') {
    if (above === 'silnice') { c.fillStyle = 'rgba(255,255,255,0.7)'; for (let x = 10; x < w; x += 60) c.fillRect(x, y - 1.5, 30, 3); }
    else { c.fillStyle = '#9AA3B2'; c.fillRect(0, y, w, 4); c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(0, y + 4, w, 4); }
    if (below !== 'silnice') { c.fillStyle = '#B7BFCC'; c.fillRect(0, y + CELL - 4, w, 4); }
  }
}

export function drawCar(c: C2D, x: number, y: number, len: number, color: string, right: boolean, time: number): void {
  const w = len * CELL - 8, h = CELL - 22;
  c.save();
  c.translate(x + 4 + w / 2, y + 9 + h / 2); c.scale(right ? 1 : -1, 1); c.translate(-w / 2, -h / 2 + Math.sin(time * 26 + x * 0.02) * 0.4);
  // Kužel světel na vozovce.
  const beam = c.createLinearGradient(w, 0, w + 46, 0); beam.addColorStop(0, 'rgba(255,240,190,0.42)'); beam.addColorStop(1, 'rgba(255,240,190,0)');
  c.fillStyle = beam; c.beginPath(); c.moveTo(w - 2, 5); c.lineTo(w + 46, -6); c.lineTo(w + 46, h + 6); c.lineTo(w - 2, h - 5); c.fill();
  c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.roundRect(right ? 5 : -5, 8, w, h, 9); c.fill();
  c.fillStyle = '#10131A'; for (const wx of [8, w - 21]) { c.beginPath(); c.roundRect(wx, -3, 13, 6, 2); c.roundRect(wx, h - 2, 13, 7, 2); c.fill(); }
  cached(c, `cesta-auto:${color}:${len}`, 0, 0, w, h, (g) => {
    g.fillStyle = shade(color, -0.5); g.beginPath(); g.roundRect(0, 2, w, h, 8); g.fill();
    const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, shade(color, 0.35)); f.addColorStop(0.4, color); f.addColorStop(1, shade(color, -0.25));
    if (len > 1) {
      g.fillStyle = '#E2E8F0'; g.beginPath(); g.roundRect(0, 0, w - 30, h - 1, 4); g.fill();
      g.fillStyle = 'rgba(0,0,0,0.12)'; for (let k = 8; k < w - 34; k += 11) g.fillRect(k, 1, 1.5, h - 3);
      g.fillStyle = color; g.fillRect(4, h / 2 - 4, w - 40, 8);
      g.fillStyle = f; g.beginPath(); g.roundRect(w - 27, 1, 27, h - 3, 7); g.fill();
      g.fillStyle = '#1E3A5F'; g.beginPath(); g.roundRect(w - 13, 5, 7, h - 11, 3); g.fill(); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(w - 12, 6, 2, 9);
    } else {
      g.fillStyle = f; g.beginPath(); g.roundRect(0, 0, w, h - 1, 9); g.fill();
      g.fillStyle = '#1E3A5F'; g.beginPath(); g.roundRect(w * 0.2, 4, w * 0.5, h - 9, 6); g.fill();
      g.fillStyle = shade(color, 0.2); g.beginPath(); g.roundRect(w * 0.31, 5.5, w * 0.26, h - 12, 4); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(w * 0.6, 6); g.lineTo(w * 0.67, 6); g.lineTo(w * 0.62, h * 0.55); g.lineTo(w * 0.59, h * 0.55); g.fill();
    }
    g.fillStyle = '#FFF7D6'; g.beginPath(); g.roundRect(w - 4, 3, 4, 7, 2); g.roundRect(w - 4, h - 11, 4, 7, 2); g.fill();
    g.fillStyle = '#EF4444'; g.fillRect(0, 4, 3, 6); g.fillRect(0, h - 11, 3, 6);
  });
  c.restore();
}

export function drawLog(c: C2D, x: number, y: number, len: number, time: number, sunk: number): void {
  const w = len * CELL - 4, h = CELL - 20, by = y + 8 + Math.sin(time * 1.8 + x * 0.01) * 1.4 + sunk * 3;
  c.fillStyle = 'rgba(3,25,55,0.4)'; c.beginPath(); c.roundRect(x + 5, by + 8, w, h, 16); c.fill();
  c.strokeStyle = 'rgba(214,241,255,0.45)'; c.lineWidth = 2; c.beginPath(); c.roundRect(x - 1, by + 3, w + 6, h + 2, 18); c.stroke();
  cached(c, `cesta-kmen${len}`, x + 2, by, w, h, (g) => {
    const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#B57A47'); f.addColorStop(0.35, '#935B2E'); f.addColorStop(1, '#4F2C12');
    g.fillStyle = f; g.beginPath(); g.roundRect(0, 0, w, h, 15); g.fill();
    g.save(); g.clip(); g.lineWidth = 1.3;
    for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(45,20,5,0.4)'; const yy = 5 + i * 6.4; g.beginPath(); g.moveTo(0, yy); for (let k = 0; k <= w; k += 26) g.lineTo(k, yy + grain(k, i) * 4 - 2); g.stroke(); }
    for (let i = 1; i < len; i++) { g.fillStyle = 'rgba(60,30,10,0.5)'; g.beginPath(); g.ellipse(i * CELL + grain(i, len) * 14, 12 + grain(len, i) * 14, 5, 3.4, 0, 0, Math.PI * 2); g.fill(); }
    g.fillStyle = 'rgba(120,180,70,0.75)'; for (let i = 0; i < len * 2; i++) { g.beginPath(); g.ellipse(12 + grain(i, 7) * (w - 24), 4 + grain(i, 8) * 7, 6, 3, 0, 0, Math.PI * 2); g.fill(); }
    g.restore();
    g.fillStyle = '#E3BE8C'; g.beginPath(); g.ellipse(w - 8, h / 2, 7, h / 2 - 2, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(110,65,25,0.7)'; for (const k of [0.75, 0.48, 0.2]) { g.beginPath(); g.ellipse(w - 8, h / 2, 7 * k, (h / 2 - 2) * k, 0, 0, Math.PI * 2); g.stroke(); }
  });
}

export function drawTrain(c: C2D, x: number, y: number, len: number, right: boolean, w: number): void {
  if (x > w || x + len * CELL < 0) return;
  const car = CELL * 3 - 4, h = CELL - 14;
  for (let i = 0; i < len / 3; i++) {
    const cx = x + i * CELL * 3 + 2, head = right ? i === len / 3 - 1 : i === 0;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.roundRect(cx + 5, y + 14, car, h, 8); c.fill();
    c.fillStyle = '#1F2430'; c.fillRect(cx - 6, y + 25, 12, 8);
    cached(c, `cesta-vlak${head}${right}`, cx, y + 4, car, h, (g) => {
      const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#FF8A80'); f.addColorStop(0.3, '#D93A3A'); f.addColorStop(1, '#7F1717');
      g.fillStyle = f; g.beginPath(); g.roundRect(0, 0, car, h, head ? (right ? [6, 22, 22, 6] : [22, 6, 6, 22]) : 6); g.fill();
      g.fillStyle = '#F8FAFC'; g.fillRect(4, h - 13, car - 8, 5);
      for (let k = 0; k < 4; k++) { const wx = 20 + k * 36; g.fillStyle = '#FFE9A8'; g.beginPath(); g.roundRect(wx, 9, 26, 14, 3); g.fill(); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(wx + 3, 10, 5, 12); }
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(8, 2, car - 16, 3);
    });
    if (head) glow(c, right ? cx + car : cx, y + 27, 60, '#FFF3C4', 0.9);
  }
}

export function drawSignal(c: C2D, x: number, y: number, on: boolean, blink: boolean): void {
  groundShadow(c, x + 4, y + 38, 9, 4);
  c.fillStyle = '#CBD5E1'; c.fillRect(x - 2, y + 4, 4, 34);
  c.fillStyle = '#1E293B'; c.beginPath(); c.roundRect(x - 12, y - 6, 24, 13, 4); c.fill();
  for (const s of [-1, 1]) { const lit = on && blink === s > 0; if (lit) glow(c, x + s * 6, y, 20, herniPaleta.cervena, 1); orb(c, x + s * 6, y, 4.4, lit ? '#FF5A5A' : '#5B1D1D'); }
}

export function drawTree(c: C2D, x: number, y: number, col: number, r: number, time: number): void {
  const k = grain(col, r), cx = x + 30, sway = Math.sin(time * 1.4 + col * 2 + r) * 1.4;
  if (k > 0.82) { // Pařez nebo kámen pro pestrost.
    groundShadow(c, cx + 5, y + 44, 22, 8);
    cached(c, 'cesta-kamen', cx - 21, y + 14, 42, 34, (g) => { const f = g.createRadialGradient(13, 9, 2, 21, 18, 24); f.addColorStop(0, '#DDE3EA'); f.addColorStop(0.5, '#939CA8'); f.addColorStop(1, '#4B5563'); g.fillStyle = f; g.beginPath(); g.moveTo(3, 31); g.quadraticCurveTo(0, 12, 14, 4); g.quadraticCurveTo(30, 0, 38, 14); g.quadraticCurveTo(43, 26, 38, 32); g.closePath(); g.fill(); g.fillStyle = 'rgba(110,170,70,0.8)'; g.beginPath(); g.ellipse(14, 7, 9, 3.6, -0.4, 0, Math.PI * 2); g.fill(); });
    return;
  }
  groundShadow(c, cx + 9, y + 50, 25, 9);
  cached(c, 'cesta-kmen-stromu', cx - 6, y + 30, 12, 24, (g) => { const f = g.createLinearGradient(0, 0, 12, 0); f.addColorStop(0, '#9A6A3E'); f.addColorStop(1, '#4A2C14'); g.fillStyle = f; g.beginPath(); g.moveTo(3, 0); g.lineTo(9, 0); g.lineTo(12, 24); g.lineTo(0, 24); g.fill(); });
  const tone = ['#2F8F46', '#3C9A3A', '#23805A'][Math.floor(k * 3.6) % 3]!;
  if (k > 0.4) {
    for (const [ty, w] of [[32, 25], [20, 21], [8, 15]] as const) { const f = c.createLinearGradient(cx - w, 0, cx + w, 0); f.addColorStop(0, shade(tone, 0.25)); f.addColorStop(1, shade(tone, -0.45)); c.fillStyle = f; c.beginPath(); c.moveTo(cx + sway * (40 - ty) * 0.04, y + ty - 22); c.lineTo(cx + w, y + ty + 8); c.quadraticCurveTo(cx, y + ty + 14, cx - w, y + ty + 8); c.fill(); }
  } else for (const [dx, dy, rr] of [[11, 26, 15], [-12, 26, 15], [0, 14, 19]] as const) orb(c, cx + dx + sway * 0.6, y + dy, rr, tone, 0.05);
}

/** Ježek: `hop` 0..1 je fáze skoku, `face` 0 nahoru, 1 vpravo, 2 dolů, 3 vlevo. */
export function drawHedgehog(c: C2D, x: number, y: number, hop: number, face: number, time: number, flat = 0): void {
  const lift = Math.sin(hop * Math.PI) * 20;
  groundShadow(c, x + 4 + lift * 0.3, y + 17, 20, 7, lift / 34);
  c.save(); c.translate(x, y - lift + 16);
  const st = Math.sin(hop * Math.PI) * 0.12;
  c.scale(1 - st * 0.6 + flat * 0.45, 1 + st - flat * 0.75 + (hop ? 0 : Math.sin(time * 3) * 0.02)); c.translate(0, -16);
  const side = face === 1 ? 1 : face === 3 ? -1 : 0;
  if (side) c.scale(side, 1);
  c.fillStyle = '#C99A6B'; const step = hop ? 4 : 0;
  c.beginPath(); c.ellipse(-8 - step, 15, 5, 3.4, 0, 0, Math.PI * 2); c.ellipse(8 + step, 15, 5, 3.4, 0, 0, Math.PI * 2); c.fill();
  // Bodliny ve dvou vrstvách.
  for (const [n, r0, tone] of [[17, 25, '#3B2413'], [15, 21, '#6E4A2B']] as const) {
    c.fillStyle = tone; c.beginPath();
    for (let i = 0; i <= n * 2; i++) { const a = Math.PI * 0.96 + (i / (n * 2)) * Math.PI * 1.08, r = i % 2 ? r0 + Math.sin(time * 6 + i) * 0.5 : r0 * 0.72; c.lineTo(Math.cos(a) * r - (side ? 2 : 0), 6 + Math.sin(a) * r * 0.98); }
    c.closePath(); c.fill();
  }
  const f = c.createRadialGradient(-4, 0, 2, 0, 5, 19); f.addColorStop(0, '#A9794D'); f.addColorStop(1, '#5B3A1F');
  c.fillStyle = f; c.beginPath(); c.ellipse(0, 6, 17, 11, 0, 0, Math.PI * 2); c.fill();
  if (face === 0) { c.strokeStyle = '#E9CDA4'; c.lineWidth = 1.4; c.beginPath(); for (let i = -2; i <= 2; i++) { c.moveTo(i * 6, 9); c.lineTo(i * 6.6, 2); c.moveTo(i * 5, 0); c.lineTo(i * 5.6, -7); } c.stroke(); c.restore(); return; }
  const hx = side ? 13 : 0;
  c.fillStyle = '#F0D6B0'; c.beginPath(); c.ellipse(hx, 8, side ? 10 : 11, 8.4, side ? 0.12 : 0, 0, Math.PI * 2); c.fill();
  if (side) { c.beginPath(); c.moveTo(16, 3); c.quadraticCurveTo(25, 7, 25, 10); c.quadraticCurveTo(22, 14, 15, 14); c.fill(); }
  c.fillStyle = 'rgba(244,114,132,0.5)'; c.beginPath(); c.arc(hx + (side ? 2 : -7), 11, 2.4, 0, Math.PI * 2); if (!side) c.arc(7, 11, 2.4, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1B1420'; c.beginPath();
  if (side) { c.ellipse(16, 5.6, 1.9, 2.5, 0, 0, Math.PI * 2); c.ellipse(25, 9.6, 2.7, 2.3, 0, 0, Math.PI * 2); } else { c.ellipse(-4.4, 5.6, 1.9, 2.5, 0, 0, Math.PI * 2); c.ellipse(4.4, 5.6, 1.9, 2.5, 0, 0, Math.PI * 2); c.ellipse(0, 10, 2.8, 2.2, 0, 0, Math.PI * 2); }
  c.fill();
  c.fillStyle = '#ffffff'; c.beginPath(); if (side) c.arc(16.6, 4.8, 0.8, 0, Math.PI * 2); else { c.arc(-3.8, 4.8, 0.8, 0, Math.PI * 2); c.arc(5, 4.8, 0.8, 0, Math.PI * 2); } c.fill();
  c.restore();
}

export function drawApple(c: C2D, x: number, y: number, time: number): void {
  const by = y + Math.sin(time * 3 + x) * 2;
  groundShadow(c, x + 3, y + 15, 9, 4, 0.2); glow(c, x, by, 22, herniPaleta.zluta, 0.4);
  orb(c, x, by, 8.5, herniPaleta.cervena);
  c.strokeStyle = '#6B4423'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, by - 7); c.lineTo(x + 1.5, by - 12); c.stroke();
  c.fillStyle = '#84CC16'; c.beginPath(); c.ellipse(x + 5, by - 11, 4.4, 2.2, -0.4, 0, Math.PI * 2); c.fill();
}
