/** Kresba Buchtárny: kuchyň s okénkem, nadýchaná buchta a vlastní obrázky pomocníků. */

import { withAlpha, shade, cached, grain, glow, groundShadow, block, orb } from '@vevit-games/engine';

type C2D = CanvasRenderingContext2D;

export function drawKitchen(c: C2D, w: number, h: number, time: number, heat: number): void {
  cached(c, 'buchty-kuchyn', 0, 0, w, h, (g) => {
    const wall = g.createLinearGradient(0, 0, 0, h * 0.72); wall.addColorStop(0, '#5B2E1C'); wall.addColorStop(1, '#8A4B2C');
    g.fillStyle = wall; g.fillRect(0, 0, w, h);
    // Kachlíky za linkou.
    for (let y = 150; y < h * 0.72; y += 34) for (let x = -20; x < w; x += 46) {
      const ox = ((y - 150) / 34) % 2 ? 23 : 0;
      g.fillStyle = shade('#B87A50', grain(x, y) * 0.16 - 0.2); g.beginPath(); g.roundRect(x + ox + 1, y + 1, 44, 32, 3); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(x + ox + 3, y + 3, 40, 2);
    }
    const top = h * 0.7;
    const f = g.createLinearGradient(0, top, 0, h); f.addColorStop(0, '#C98D55'); f.addColorStop(0.08, '#A56A38'); f.addColorStop(1, '#4E2A12');
    g.fillStyle = f; g.fillRect(0, top, w, h - top);
    for (let i = 0; i < 26; i++) { g.strokeStyle = 'rgba(50,22,6,0.24)'; g.lineWidth = 1 + grain(i, 1); const y = top + 8 + i * 6.4; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + grain(i, 2) * 7, w * 0.6, y - grain(i, 3) * 7, w, y); g.stroke(); }
    g.fillStyle = 'rgba(255,236,205,0.5)'; g.fillRect(0, top, w, 2);
    // Mouka na stole.
    for (let i = 0; i < 120; i++) { g.fillStyle = withAlpha('#ffffff', 0.12 + grain(i, 6) * 0.2); g.beginPath(); g.ellipse(200 + (grain(i, 4) - 0.5) * 330, top + 24 + grain(i, 5) * 90, 1 + grain(i, 7) * 3, 0.8 + grain(i, 7), 0, 0, Math.PI * 2); g.fill(); }
    const v = g.createRadialGradient(200, 260, 90, 300, 280, 560); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(20,6,0,0.72)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  });
  glow(c, 200, 270, 230, '#FFB45C', 0.28 + heat * 0.3 + 0.03 * Math.sin(time * 3));
}

export function drawPlate(c: C2D, x: number, y: number, r: number): void {
  groundShadow(c, x + 10, y + 10, r * 1.25, r * 0.36, 0, 0.6);
  const f = c.createLinearGradient(x - r, y - 20, x + r, y + 20); f.addColorStop(0, '#F8FAFC'); f.addColorStop(1, '#9DAABD');
  c.fillStyle = '#7C899C'; c.beginPath(); c.ellipse(x, y + 6, r * 1.14, r * 0.31, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = f; c.beginPath(); c.ellipse(x, y, r * 1.14, r * 0.31, 0, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#5B8AC7'; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, r * 1.06, r * 0.275, 0, 0, Math.PI * 2); c.stroke();
  c.fillStyle = 'rgba(70,40,20,0.3)'; c.beginPath(); c.ellipse(x + 4, y + 2, r * 0.9, r * 0.21, 0, 0, Math.PI * 2); c.fill();
}

/** `squash` stlačí buchtu po kliknutí; zlatá se kreslí zlatými odstíny. */
export function drawBun(c: C2D, x: number, y: number, r: number, squash = 0, gold = false): void {
  c.save();
  c.translate(x, y + r * 0.72); c.scale(1 + squash * 0.1, 1 - squash * 0.16); c.translate(0, -r * 0.72);
  cached(c, `buchta:${gold}`, -r, -r, r * 2, r * 2, (g) => {
    g.translate(r, r);
    const crust = gold ? ['#FFF7C2', '#FACC15', '#A16207'] : ['#FFDFA8', '#DE9549', '#84441A'];
    const shape = (k: number): void => { g.beginPath(); g.moveTo(-r * 0.96 * k, r * 0.3); g.bezierCurveTo(-r * 1.02 * k, -r * 0.5 * k, -r * 0.45 * k, -r * 0.86 * k, 0, -r * 0.85 * k); g.bezierCurveTo(r * 0.45 * k, -r * 0.86 * k, r * 1.02 * k, -r * 0.5 * k, r * 0.96 * k, r * 0.3); g.bezierCurveTo(r * 0.9 * k, r * 0.76, -r * 0.9 * k, r * 0.76, -r * 0.96 * k, r * 0.3); g.closePath(); };
    const low = g.createLinearGradient(0, r * 0.2, 0, r * 0.75); low.addColorStop(0, gold ? '#FDE68A' : '#FBE3BC'); low.addColorStop(1, gold ? '#CA8A04' : '#C98B4C');
    g.fillStyle = low; shape(1); g.fill();
    g.save(); shape(1); g.clip();
    const f = g.createRadialGradient(-r * 0.34, -r * 0.5, r * 0.05, -r * 0.05, 0, r * 1.15);
    f.addColorStop(0, crust[0]!); f.addColorStop(0.42, crust[1]!); f.addColorStop(1, crust[2]!);
    g.fillStyle = f; g.beginPath(); g.ellipse(0, -r * 0.18, r * 1.02, r * 0.68, 0, 0, Math.PI * 2); g.fill();
    // Popraskaná kůrka a máslový lesk.
    g.strokeStyle = gold ? 'rgba(120,80,0,0.35)' : 'rgba(100,45,10,0.35)'; g.lineWidth = Math.max(1, r * 0.022); g.lineCap = 'round';
    for (const s of [-1, 0, 1]) { g.beginPath(); g.moveTo(s * r * 0.34 - r * 0.1, -r * 0.6 + Math.abs(s) * r * 0.1); g.quadraticCurveTo(s * r * 0.42, -r * 0.3, s * r * 0.4 + r * 0.06, r * 0.02); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.42)'; g.beginPath(); g.ellipse(-r * 0.4, -r * 0.5, r * 0.24, r * 0.1, -0.55, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.beginPath(); g.ellipse(-r * 0.46, -r * 0.54, r * 0.09, r * 0.04, -0.55, 0, Math.PI * 2); g.fill();
    g.restore();
    // Cukr.
    for (let k = 0; k < 46; k++) { const a = k * 2.4, d = Math.sqrt(k / 46) * r * 0.74; g.fillStyle = withAlpha('#ffffff', 0.6 + grain(k, 1) * 0.4); g.beginPath(); g.ellipse(Math.cos(a) * d, -r * 0.3 + Math.sin(a) * d * 0.5, r * (0.014 + grain(k, 2) * 0.022), r * 0.014, a, 0, Math.PI * 2); g.fill(); }
  }, 4);
  c.restore();
}

export function drawSteam(c: C2D, x: number, y: number, time: number): void {
  c.lineCap = 'round';
  for (let i = -1; i <= 1; i++) {
    const p = (time * 0.35 + i * 0.33 + 1) % 1;
    c.strokeStyle = `rgba(255,244,230,${0.26 * Math.sin(p * Math.PI)})`; c.lineWidth = 7 + p * 9;
    c.beginPath(); for (let k = 0; k <= 8; k++) c.lineTo(x + i * 34 + Math.sin(k * 0.7 + time * 2 + i) * 7, y - p * 40 - k * 6); c.stroke();
  }
}

/** Obrázek pomocníka do čtverce 44×44 se středem v x, y. */
export function drawHelper(c: C2D, id: string, x: number, y: number, size: number, time = 0): void {
  c.save(); c.translate(x, y); c.scale(size / 44, size / 44);
  const roof = (w: number, top: number, base: number, color: string): void => { c.fillStyle = color; c.beginPath(); c.moveTo(-w, base); c.lineTo(0, top); c.lineTo(w, base); c.fill(); c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.moveTo(0, top); c.lineTo(w, base); c.lineTo(0, base); c.fill(); };
  switch (id) {
    case 'babicka':
      c.fillStyle = '#7C3AED'; c.beginPath(); c.arc(0, 26, 17, Math.PI, 0); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(-7, 11); c.lineTo(7, 11); c.lineTo(9, 26); c.lineTo(-9, 26); c.fill();
      orb(c, 0, -14, 6.5, '#D1D5DB'); orb(c, 0, -2, 13, '#E5E7EB');
      c.fillStyle = '#F6CFA8'; c.beginPath(); c.ellipse(0, 1, 9.6, 10.4, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#334155'; c.lineWidth = 1.4; c.beginPath(); c.arc(-4, 0, 3.2, 0, Math.PI * 2); c.moveTo(7.2, 0); c.arc(4, 0, 3.2, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = '#B45309'; c.beginPath(); c.arc(0, 4, 3.4, 0.3, Math.PI - 0.3); c.stroke();
      c.fillStyle = 'rgba(239,68,68,0.35)'; c.beginPath(); c.arc(-6.4, 5, 2, 0, Math.PI * 2); c.arc(6.4, 5, 2, 0, Math.PI * 2); c.fill(); break;
    case 'trouba':
      block(c, -19, -19, 38, 39, '#94A3B8', { radius: 5 });
      c.fillStyle = '#1E293B'; c.beginPath(); c.roundRect(-14, -7, 28, 21, 3); c.fill();
      glow(c, 0, 6, 17, '#F97316', 0.9 + 0.1 * Math.sin(time * 8)); for (const k of [-7, 0, 7]) drawBun(c, k, 6, 4.4);
      for (const k of [-11, -4, 3, 10]) orb(c, k, -13, 2.4, '#EF4444'); break;
    case 'pekarna':
      block(c, -17, -5, 34, 26, '#F1D6A8', { radius: 2 }); roof(22, -21, -3, '#C2412D');
      c.fillStyle = '#6B3A1C'; c.fillRect(-13, 5, 9, 16); c.fillStyle = '#FFE9A8'; c.fillRect(0, 4, 13, 9); drawBun(c, 6.5, 9, 4);
      for (let k = 0; k < 5; k++) { c.fillStyle = k % 2 ? '#ffffff' : '#EF4444'; c.beginPath(); c.arc(-14.4 + k * 7.2, 0, 3.6, 0, Math.PI); c.fill(); } break;
    case 'mlyn':
      c.fillStyle = '#E8DCC8'; c.beginPath(); c.moveTo(-9, -10); c.lineTo(9, -10); c.lineTo(13, 21); c.lineTo(-13, 21); c.fill(); c.fillStyle = 'rgba(0,0,0,0.15)'; c.beginPath(); c.moveTo(2, -10); c.lineTo(9, -10); c.lineTo(13, 21); c.lineTo(4, 21); c.fill();
      roof(12, -21, -9, '#8B4A2B'); c.fillStyle = '#5B3418'; c.fillRect(-3.5, 11, 7, 10);
      c.save(); c.translate(0, -7); c.rotate(time * 1.2); for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.strokeStyle = '#6B4423'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -20); c.stroke(); c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(1, -20, 5.4, 14); } c.restore(); orb(c, 0, -7, 2.6, '#8B5A2B'); break;
    case 'tovarna':
      for (const k of [-13, -4]) { block(c, k, -19, 6, 24, '#B45350', { radius: 1, shadow: false }); const p = (time * 0.5 + k * 0.1 + 3) % 1; c.fillStyle = `rgba(226,232,240,${0.55 * (1 - p)})`; c.beginPath(); c.arc(k + 3 + p * 7, -21 - p * 9, 3 + p * 4, 0, Math.PI * 2); c.fill(); }
      block(c, -19, 0, 38, 21, '#64748B', { radius: 2 }); for (let k = 0; k < 3; k++) { c.fillStyle = '#475569'; c.beginPath(); c.moveTo(-19 + k * 12.6, 1); c.lineTo(-19 + k * 12.6, -8); c.lineTo(-6.4 + k * 12.6, 1); c.fill(); }
      c.fillStyle = '#FFE9A8'; for (let k = 0; k < 4; k++) c.fillRect(-15 + k * 8.4, 6, 5, 6); break;
    default:
      c.rotate(0.35); c.fillStyle = '#EF4444'; c.beginPath(); c.moveTo(-7, 5); c.lineTo(-14, 16); c.lineTo(-5, 13); c.moveTo(7, 5); c.lineTo(14, 16); c.lineTo(5, 13); c.fill();
      { const l = 7 + Math.sin(time * 30) * 2; glow(c, 0, 17, 13, '#F97316', 1); c.fillStyle = '#FDE047'; c.beginPath(); c.moveTo(-4, 13); c.lineTo(0, 14 + l); c.lineTo(4, 13); c.fill(); }
      { const f = c.createLinearGradient(-8, 0, 8, 0); f.addColorStop(0, '#ffffff'); f.addColorStop(1, '#94A3B8'); c.fillStyle = f; c.beginPath(); c.moveTo(0, -22); c.bezierCurveTo(9, -12, 8, 4, 5, 14); c.lineTo(-5, 14); c.bezierCurveTo(-8, 4, -9, -12, 0, -22); c.fill(); }
      drawBun(c, 0, -4, 5.6);
  }
  c.restore();
}
