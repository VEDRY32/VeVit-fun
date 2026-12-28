/** Kresba Ježčích dělostřelců: ostrov s vrstvami hlíny, moře, počasí a ježci. */

import { createLayer, grain, ridge, shade, withAlpha } from '@vevit-games/engine';
import { H, HOG_R, slopeAt, W, type Hog, type Projectile, type State } from '@vevit-games/rules/jezci-delostrelci';

type C2D = CanvasRenderingContext2D;

export const TEAM = ['#EF4444', '#3B82F6', '#22C55E', '#EAB308'];

/** Obloha, slunce, vzdálené ostrovy a mraky unášené větrem (`drift` je jejich ujetá dráha). */
export function drawSky(c: C2D, water: number, drift: number, time: number): void {
  const sky = c.createLinearGradient(0, 0, 0, water);
  sky.addColorStop(0, '#3E8FD8'); sky.addColorStop(0.55, '#9BD3F2'); sky.addColorStop(1, '#FCE8C4');
  c.fillStyle = sky; c.fillRect(-20, -20, W + 40, H + 40);
  const sun = c.createRadialGradient(110, 96, 0, 110, 96, 190);
  sun.addColorStop(0, 'rgba(255,250,220,1)'); sun.addColorStop(0.13, 'rgba(255,244,196,0.95)'); sun.addColorStop(0.17, 'rgba(255,238,180,0.4)'); sun.addColorStop(1, 'rgba(255,238,180,0)');
  c.fillStyle = sun; c.fillRect(0, 0, 320, 300);
  ridge(c, W, water, 130, 40, '#9CC4DC', 'hory', 3);
  ridge(c, W, water, 74, 220, '#7FAFC4', 'kopce', 1.3);
  for (let k = 0; k < 6; k++) {
    const depth = 0.45 + (k % 3) * 0.28, span = W + 260;
    const x = ((((k * 157 + drift * depth) % span) + span) % span) - 130, y = 58 + ((k * 47) % 120), s = depth * 1.1;
    for (const [color, dy] of [['rgba(120,150,185,0.35)', 5], ['rgba(255,255,255,0.92)', 0]] as const) {
      c.fillStyle = color;
      c.beginPath();
      for (const [ox, oy, r] of [[-38, 4, 17], [-16, -7, 23], [12, -11, 27], [38, 1, 19], [0, 7, 22]] as const) { c.moveTo(x + (ox + r) * s, y + (oy + dy) * s); c.arc(x + ox * s, y + (oy + dy) * s, r * s, 0, Math.PI * 2); }
      c.fill();
    }
  }
  // Moře za ostrovem.
  const sea = c.createLinearGradient(0, water - 26, 0, H);
  sea.addColorStop(0, '#5FA9CF'); sea.addColorStop(1, '#1E5F96');
  c.fillStyle = sea; c.fillRect(-20, water - 22, W + 40, H - water + 60);
  for (let k = 0; k < 26; k++) {
    const x = grain(k, 2) * W, y = water - 19 + grain(k, 3) * 24, a = 0.5 + 0.5 * Math.sin(time * 2 + k * 2.4);
    c.fillStyle = `rgba(255,246,214,${0.45 * a})`; c.fillRect(x, y, 6 + grain(k, 4) * 12, 1.2);
  }
}

/** Zem si pamatuje původní povrch: tráva zůstane jen tam, kde se nestřílelo. */
export function createGround(state: State): (c: C2D) => void {
  const layer = createLayer(W, H), base = Float32Array.from(state.top);
  return (c) => layer.draw(c, `zem${state.terrainVersion}`, (g) => paintGround(g, state.top, base));
}

function paintGround(g: C2D, top: Float32Array, base: Float32Array): void {
  const outline = (d: number): void => {
    g.beginPath(); g.moveTo(-2, H + 2);
    for (let x = 0; x < W; x++) g.lineTo(x, top[x]! + d);
    g.lineTo(W + 2, H + 2); g.closePath();
  };
  g.save();
  outline(0); g.clip();
  g.fillStyle = '#8A5A33'; g.fillRect(0, 0, W, H);
  // Vrstvy jdou podle původního kopce, kráter je proto odkryje.
  const band = (d: number, color: string, wobble: number): void => {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
    for (let x = 0; x < W; x += 4) g.lineTo(x, base[x]! + d + Math.sin(x * 0.05 + d) * wobble + Math.sin(x * 0.017 + d * 2) * wobble * 1.5);
    g.lineTo(W, H); g.fill();
  };
  band(22, '#7A4C2B', 2); band(52, '#6A4128', 4); band(92, '#57372A', 5); band(140, '#463030', 6);
  for (let k = 0; k < 420; k++) {
    const x = grain(k, 1) * W, y = 130 + grain(k, 2) * (H - 130), r = 0.8 + grain(k, 3) ** 3 * 6;
    g.fillStyle = grain(k, 4) > 0.45 ? 'rgba(255,225,180,0.12)' : 'rgba(0,0,0,0.16)';
    g.beginPath(); g.ellipse(x, y, r * 1.4, r, grain(k, 5) * 3, 0, Math.PI * 2); g.fill();
    if (r > 4) { g.fillStyle = '#8E8379'; g.beginPath(); g.ellipse(x, y, r * 1.2, r * 0.9, grain(k, 5) * 3, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,255,255,0.2)'; g.beginPath(); g.ellipse(x - r * 0.3, y - r * 0.3, r * 0.6, r * 0.35, 0.4, 0, Math.PI * 2); g.fill(); }
  }
  // Pár zkamenělin, ať je v kráterech co najít.
  for (let k = 0; k < 7; k++) {
    const x = 60 + grain(k, 21) * (W - 120), y = base[Math.floor(x)]! + 34 + grain(k, 22) * 80;
    g.strokeStyle = 'rgba(240,228,205,0.6)'; g.lineWidth = 2; g.beginPath();
    for (let a = 0; a < 11; a += 0.4) g.lineTo(x + Math.cos(a) * (1 + a * 0.75), y + Math.sin(a) * (1 + a * 0.75));
    g.stroke();
  }
  // Tma dole a stín pod povrchem.
  const dark = g.createLinearGradient(0, 200, 0, H); dark.addColorStop(0, 'rgba(20,8,20,0)'); dark.addColorStop(1, 'rgba(20,8,20,0.45)');
  g.fillStyle = dark; g.fillRect(0, 0, W, H);
  g.lineJoin = 'round';
  const scorched = (x: number): boolean => top[x]! > base[x]! + 1.5;
  // Povrch po úsecích: spálený okraj kráteru, nebo drn.
  for (let x = 0; x < W;) {
    const burnt = scorched(x);
    let n = x;
    while (n < W && scorched(n) === burnt) n++;
    const line = (width: number, color: string, d: number): void => { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, n); i++) g.lineTo(i, top[i]! + d); g.stroke(); };
    if (burnt) { line(20, 'rgba(22,14,14,0.28)', 0); line(10, 'rgba(18,10,10,0.55)', 0); line(3, '#1D1414', 0); }
    else { line(18, 'rgba(30,50,10,0.3)', 3); line(13, '#3F7A2B', 0); line(7, '#62A63A', 0); line(2.6, '#A4D65E', 0); }
    x = n;
  }
  g.restore();
  // Stébla a kytky nad povrchem.
  for (let x = 2; x < W - 2; x += 3) {
    if (scorched(x) || top[x]! > 490) continue;
    const h = 3 + grain(x, 9) * 6, lean = (grain(x, 10) - 0.5) * 5;
    g.strokeStyle = grain(x, 11) > 0.5 ? '#7FBF46' : '#4F8F31'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(x, top[x]! + 1); g.quadraticCurveTo(x, top[x]! - h * 0.6, x + lean, top[x]! - h); g.stroke();
    if (grain(x, 12) > 0.93) {
      const y = top[x]! - h - 2, color = ['#FFFFFF', '#FFD84D', '#F58CB4'][Math.floor(grain(x, 13) * 3)]!;
      g.fillStyle = color; for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(x + lean + Math.cos(k * 1.257) * 2, y + Math.sin(k * 1.257) * 2, 1.4, 0, 7); g.fill(); }
      g.fillStyle = '#F59E0B'; g.beginPath(); g.arc(x + lean, y, 1.2, 0, 7); g.fill();
    }
  }
}

/** Voda před ostrovem; průsvitná, s pěnou u břehu. */
export function drawWater(c: C2D, water: number, time: number, wind: number): void {
  for (let layer = 0; layer < 2; layer++) {
    const lift = layer ? 7 : 0, speed = (layer ? 1.6 : 1.1) * (1 + Math.abs(wind) * 0.6) * (wind < 0 ? -1 : 1);
    const y = (x: number): number => water + lift + Math.sin(x * 0.045 - time * speed + layer * 2) * (2.4 + Math.abs(wind) * 1.6) + Math.sin(x * 0.11 - time * speed * 1.7) * 1.2;
    const f = c.createLinearGradient(0, water, 0, H);
    f.addColorStop(0, layer ? 'rgba(40,120,180,0.55)' : 'rgba(120,196,226,0.55)'); f.addColorStop(1, 'rgba(12,58,110,0.9)');
    c.fillStyle = f; c.beginPath(); c.moveTo(-20, H + 20);
    for (let x = -20; x <= W + 20; x += 8) c.lineTo(x, y(x));
    c.lineTo(W + 20, H + 20); c.fill();
    c.strokeStyle = `rgba(255,255,255,${layer ? 0.3 : 0.65})`; c.lineWidth = 1.4; c.beginPath();
    for (let x = -20; x <= W + 20; x += 8) c.lineTo(x, y(x));
    c.stroke();
  }
}

export interface HogLook { hog: Hog; x: number; y: number; roll: number; step: number; aiming: boolean; time: number; hurt: number; hp: number; k: number }

/** Stín na zemi pod ježkem; čím výš letí, tím je slabší. */
export function drawHogShadow(c: C2D, top: Float32Array, x: number, y: number): void {
  if (x < 0 || x >= W) return;
  const g = top[Math.floor(x)]!, lift = Math.max(0, Math.min(1, (g - y - HOG_R) / 120));
  c.save(); c.translate(x, g + 1); c.rotate(Math.atan(slopeAt(top, x)));
  c.fillStyle = `rgba(10,20,5,${0.42 * (1 - lift * 0.8)})`; c.beginPath(); c.ellipse(2, 0, 13 - lift * 5, 3.4, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}

export function drawHog(c: C2D, o: HogLook): void {
  const { hog: h, time } = o, color = TEAM[h.team]!;
  c.save();
  c.translate(o.x, o.y + 1);
  c.scale(o.k, o.k);
  c.save();
  c.rotate(o.roll);
  c.scale(h.facing, 1);
  const breathe = Math.sin(time * 2.4 + h.team * 1.7) * 0.02;
  c.scale(1 + breathe, 1 - breathe);
  // Tlapky.
  c.fillStyle = '#C98F62';
  for (const [k, x] of [[0, -5], [1, 5]] as const) { const lift = Math.sin(o.step + k * Math.PI); c.beginPath(); c.ellipse(x + lift * 2.4, 9 - Math.max(0, Math.cos(o.step + k * Math.PI)) * 2 * Math.min(1, o.step ? 1 : 0), 3.6, 2.2, 0, 0, 7); c.fill(); }
  // Bodliny ve třech řadách odzadu dopředu.
  for (const [r, len, tone, count] of [[7, 9.5, '#3D2C24', 13], [6, 8.5, '#6B4A35', 11], [4.5, 8, '#94694A', 9]] as const) {
    c.fillStyle = tone;
    for (let k = 0; k < count; k++) {
      const a = Math.PI * 0.82 + (k / (count - 1)) * Math.PI * 0.95 + Math.sin(time * 3 + k) * 0.02, w = 0.17;
      c.beginPath(); c.moveTo(Math.cos(a - w) * r - 1, Math.sin(a - w) * r); c.lineTo(Math.cos(a) * (r + len) - 1, Math.sin(a) * (r + len) * 0.94); c.lineTo(Math.cos(a + w) * r - 1, Math.sin(a + w) * r); c.fill();
    }
  }
  const body = c.createRadialGradient(-1, -3, 1, 0, 1, 12);
  body.addColorStop(0, '#A87C58'); body.addColorStop(1, '#5B3E2B');
  c.fillStyle = body; c.beginPath(); c.ellipse(-1.5, 1, 9, 8, 0, 0, 7); c.fill();
  // Obličej s čumákem.
  const face = c.createRadialGradient(5, -1, 1, 6, 2, 10);
  face.addColorStop(0, '#FBE3BE'); face.addColorStop(1, '#D9A674');
  c.fillStyle = face; c.beginPath(); c.moveTo(1, -6); c.quadraticCurveTo(9, -6, 14.5, 1.5); c.quadraticCurveTo(14, 4.5, 8, 7.5); c.quadraticCurveTo(1, 9, -0.5, 4); c.quadraticCurveTo(-1.5, -2, 1, -6); c.fill();
  c.fillStyle = '#2A1B17'; c.beginPath(); c.arc(14, 1.8, 2.1, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(13.5, 1.1, 0.7, 0, 7); c.fill();
  c.strokeStyle = '#7A4B34'; c.lineWidth = 1; c.beginPath(); c.arc(8.5, 3.2, 3, 0.4, 1.5); c.stroke();
  c.fillStyle = '#C98F62'; c.beginPath(); c.arc(-0.5, -5.5, 2.6, 0, 7); c.fill();
  const blink = (time * 0.31 + h.team * 0.23) % 1 > 0.96;
  if (o.hurt > 0) { c.strokeStyle = '#2A1B17'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(4.5, -4); c.lineTo(7.5, -1); c.moveTo(7.5, -4); c.lineTo(4.5, -1); c.stroke(); }
  else {
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(6, -2.2, 2.4, blink ? 0.4 : 2.7, 0, 0, 7); c.fill();
    if (!blink) { c.fillStyle = '#2A1B17'; c.beginPath(); c.arc(6.9, -2, 1.4, 0, 7); c.fill(); }
  }
  // Týmová čelenka s uzlem.
  c.strokeStyle = shade(color, -0.25); c.lineWidth = 3.4; c.beginPath(); c.moveTo(-3, -7.6); c.quadraticCurveTo(3.5, -8.8, 9.5, -4.4); c.stroke();
  c.strokeStyle = color; c.lineWidth = 2.4; c.beginPath(); c.moveTo(-3, -8); c.quadraticCurveTo(3.5, -9.2, 9.5, -4.8); c.stroke();
  c.lineWidth = 2; c.beginPath(); c.moveTo(-3, -8); c.quadraticCurveTo(-8, -9 + Math.sin(time * 6) * 1.5, -11, -6 + Math.sin(time * 6 + 1) * 2); c.stroke();
  c.restore();
  if (o.aiming) {
    // Prak míří tam, kam poletí střela.
    c.save(); c.scale(h.facing, 1); c.rotate(h.angle);
    c.strokeStyle = '#4A2F1B'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath(); c.moveTo(5, 0); c.lineTo(16, 0); c.stroke();
    c.strokeStyle = '#8B5E3A'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(5, -0.6); c.lineTo(16, -0.6); c.moveTo(16, 0); c.lineTo(21, -5); c.moveTo(16, 0); c.lineTo(21, 5); c.stroke();
    c.strokeStyle = '#E8B4A0'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(21, -5); c.lineTo(13, 0); c.lineTo(21, 5); c.stroke();
    c.restore();
  }
  c.restore();
}

/** Životy nad ježkem. */
export function drawHealth(c: C2D, x: number, y: number, hp: number): void {
  const w = 34, k = Math.max(0, Math.min(1, hp / 100));
  c.fillStyle = 'rgba(12,18,30,0.72)'; c.beginPath(); c.roundRect(x - w / 2 - 2, y - 33, w + 4, 8, 4); c.fill();
  c.fillStyle = k > 0.5 ? '#5BD66B' : k > 0.25 ? '#FBBF24' : '#F2554A'; c.beginPath(); c.roundRect(x - w / 2, y - 31, Math.max(3, w * k), 4, 2); c.fill();
  c.font = '800 12px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineJoin = 'round';
  c.lineWidth = 2.6; c.strokeStyle = 'rgba(12,18,30,0.75)'; const text = String(Math.max(0, Math.round(hp)));
  c.strokeText(text, x, y - 37); c.fillStyle = '#FFFFFF'; c.fillText(text, x, y - 37);
}

export function drawMarker(c: C2D, x: number, y: number, team: number, time: number): void {
  const b = y - 56 + Math.sin(time * 5) * 3;
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.moveTo(x - 7, b + 2); c.lineTo(x + 9, b + 2); c.lineTo(x + 1, b + 12); c.fill();
  c.fillStyle = TEAM[team]!; c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 8, b); c.lineTo(x + 8, b); c.lineTo(x, b + 10); c.closePath(); c.fill(); c.stroke();
}

export function drawShot(c: C2D, pr: Projectile, x: number, y: number, spin: number): void {
  c.save(); c.translate(x, y); c.rotate(spin);
  if (pr.weapon === 'jablko') {
    const f = c.createRadialGradient(-2, -2.4, 0.5, 0, 0, 7);
    f.addColorStop(0, '#FF9B8A'); f.addColorStop(0.45, '#E0352B'); f.addColorStop(1, '#8A1212');
    c.fillStyle = f; c.beginPath(); c.arc(-2, 0, 5, 0, 7); c.arc(2, 0, 5, 0, 7); c.fill();
    c.strokeStyle = '#5B3518'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(0, -4); c.lineTo(1, -8.5); c.stroke();
    c.fillStyle = '#4CAF50'; c.beginPath(); c.ellipse(4, -7.6, 3.4, 1.7, -0.4, 0, 7); c.fill();
  } else {
    const f = c.createRadialGradient(-2, -2.4, 0.5, 0, 0, 7.5);
    f.addColorStop(0, '#A7C686'); f.addColorStop(0.5, '#4E7238'); f.addColorStop(1, '#22361A');
    c.fillStyle = f; c.beginPath(); c.ellipse(0, 0.6, 5.6, 6.6, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(15,28,10,0.6)'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(-5.4, -1.4); c.lineTo(5.4, -1.4); c.moveTo(-5.4, 2.6); c.lineTo(5.4, 2.6); c.moveTo(0, -6); c.lineTo(0, 7); c.stroke();
    c.fillStyle = '#B9BEC8'; c.fillRect(-2, -8.6, 4, 3);
    c.strokeStyle = '#D8DCE4'; c.lineWidth = 1.2; c.beginPath(); c.arc(3.6, -7.4, 2, 0, 7); c.stroke();
  }
  c.restore();
  if (pr.weapon === 'granat') {
    c.font = '800 13px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,0.7)';
    const left = String(Math.ceil(pr.fuse / 60)); c.strokeText(left, x, y - 13); c.fillStyle = pr.fuse < 60 ? '#FF8A6B' : '#fff'; c.fillText(left, x, y - 13);
  }
}

/** Záblesk a tlaková vlna; `t` 0..1. */
export function drawBlast(c: C2D, x: number, y: number, r: number, t: number): void {
  c.save(); c.globalCompositeOperation = 'lighter';
  const R = r * (0.7 + t * 1.5), a = (1 - t) ** 2, f = c.createRadialGradient(x, y, 0, x, y, R);
  f.addColorStop(0, `rgba(255,250,220,${a})`); f.addColorStop(0.35, `rgba(255,170,60,${a * 0.8})`); f.addColorStop(1, 'rgba(255,80,20,0)');
  c.fillStyle = f; c.fillRect(x - R, y - R, R * 2, R * 2);
  c.restore();
  c.strokeStyle = `rgba(255,255,255,${(1 - t) * 0.7})`; c.lineWidth = 3.5 * (1 - t) + 0.5; c.beginPath(); c.arc(x, y, r * (0.5 + t * 1.6), 0, 7); c.stroke();
}

/** Náhrobek na místě, kde ježek padl. */
export function drawGrave(c: C2D, x: number, y: number, team: number, k: number): void {
  c.save(); c.translate(x, y); c.scale(k, k);
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(3, 0, 11, 3, 0, 0, 7); c.fill();
  c.fillStyle = '#6F7683'; c.beginPath(); c.roundRect(-7.5, -19, 15, 20, [7, 7, 1, 1]); c.fill();
  c.fillStyle = '#A3ABB8'; c.beginPath(); c.roundRect(-7.5, -19, 12.5, 19, [7, 6, 1, 1]); c.fill();
  c.fillStyle = TEAM[team]!; c.fillRect(-7.5, -8, 13, 2.6);
  c.fillStyle = '#4B515C'; c.fillRect(-2.2, -16, 1.8, 6.5); c.fillRect(-4.2, -14.2, 5.8, 1.8);
  c.restore();
}

/** Větrný rukáv: směr a síla větru na první pohled. */
export function drawWind(c: C2D, x: number, y: number, wind: number, time: number): void {
  c.fillStyle = 'rgba(12,18,30,0.6)'; c.beginPath(); c.roundRect(x - 58, y - 13, 116, 26, 13); c.fill();
  c.font = '700 11px Inter, system-ui, sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = '#D6E4F2';
  const n = Math.abs(wind * 10);
  c.fillText(n < 0.5 ? 'bezvětří' : `vítr ${n.toFixed(0)}`, x + (wind < 0 ? 26 : wind > 0 ? -26 : 0), y + 1);
  if (n < 0.5) return;
  const d = Math.sign(wind), len = 14 + Math.abs(wind) * 28, x0 = x + (d > 0 ? 6 : -6);
  c.save(); c.translate(x0, y); c.scale(d, 1);
  c.strokeStyle = '#E8EDF4'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -8); c.lineTo(0, 9); c.stroke();
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * len, b = ((k + 1) / 5) * len, sag = (1 - Math.abs(wind)) * 6, wy = (q: number): number => (q / len) ** 2 * sag + Math.sin(time * 9 - q * 0.25) * (q / len) * 1.6 - 3;
    c.fillStyle = k % 2 ? '#FFFFFF' : '#F2643D';
    c.beginPath(); c.moveTo(a, wy(a) - 5 + a * 0.06); c.lineTo(b, wy(b) - 5 + b * 0.06); c.lineTo(b, wy(b) + 5 - b * 0.06); c.lineTo(a, wy(a) + 5 - a * 0.06); c.fill();
  }
  c.restore();
}

export function drawPreview(c: C2D, points: readonly [number, number][], color: string): void {
  points.forEach(([x, y], k) => {
    if (k % 2) return;
    const q = 1 - k / points.length;
    c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(x + 1, y + 1, 1.4 + q * 2.4, 0, 7); c.fill();
    c.fillStyle = withAlpha(k % 4 ? '#FFFFFF' : color, 0.35 + q * 0.6); c.beginPath(); c.arc(x, y, 1.2 + q * 2.2, 0, 7); c.fill();
  });
}

/** Síla výstřelu jako oblouk kolem ježka. */
export function drawPower(c: C2D, x: number, y: number, power: number): void {
  if (power <= 0) return;
  const from = Math.PI * 0.75, span = Math.PI * 1.5;
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(12,18,30,0.55)'; c.lineWidth = 7; c.beginPath(); c.arc(x, y, 26, from, from + span); c.stroke();
  c.strokeStyle = power > 0.8 ? '#F2554A' : power > 0.45 ? '#FBBF24' : '#7BE08A'; c.lineWidth = 4.4; c.beginPath(); c.arc(x, y, 26, from, from + span * Math.min(1, power)); c.stroke();
}
