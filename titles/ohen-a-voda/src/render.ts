/** Kresba Ohně a Vody: kamenná jeskyně osvětlená postavami, kalužemi a krystaly. */

import { createLayer, grain, shade, withAlpha } from '@vevit-games/engine';
import { TILE, HERO_W, HERO_H, CRATE, type Gem, type HeroKind } from '@vevit-games/rules/ohen-a-voda';

type C2D = CanvasRenderingContext2D;
const T = TILE;

export const LIGHT: Record<HeroKind, string> = { ohen: '#FF9A3C', voda: '#4DB8FF' };
const POOL: Record<string, [string, string, string]> = {
  f: ['#FFE27A', '#FF7A1F', '#8E1D0A'],
  w: ['#C9F2FF', '#2E9BE6', '#0C3D78'],
  x: ['#E9FF9A', '#7CC62A', '#2B5410'],
};

const solidChar = (ch: string): boolean => ch === '#';

/** Stálé pozadí úrovně: zeď jeskyně, kameny, plošiny. Překreslí se jen s novou úrovní. */
export function createCave(width: number, height: number): (c: C2D, key: string, rows: readonly string[]) => void {
  const layer = createLayer(width, height);
  return (c, key, rows) => layer.draw(c, key, (g) => paintCave(g, width, height, rows));
}

function paintCave(g: C2D, w: number, h: number, rows: readonly string[]): void {
  const at = (x: number, y: number): string => rows[y]?.[x] ?? '#';
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#2A2742'); bg.addColorStop(1, '#17142A');
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  // Zadní zdivo: řady kvádrů s vyrytou spárou a sem tam zarostlou škvírou.
  for (let y = 0, r = 0; y < h; y += 19, r++) {
    for (let x = (r % 2) * -21, k = 0; x < w; x += 42, k++) {
      const tone = grain(k + r * 31, 5);
      g.fillStyle = `rgba(${tone > 0.5 ? '255,255,255' : '0,0,0'},${0.03 + Math.abs(tone - 0.5) * 0.09})`;
      g.beginPath(); g.roundRect(x + 1.5, y + 1.5, 39, 16, 3); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(x + 4, y + 2, 34, 1);
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + 3, y + 16.6, 37, 1.6);
      if (tone > 0.94) { g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + 14, y + 2); g.lineTo(x + 18, y + 8); g.lineTo(x + 15, y + 16); g.stroke(); }
    }
  }
  // Stín, který pevné kameny vrhají na zadní zeď.
  g.fillStyle = 'rgba(0,0,0,0.3)';
  rows.forEach((row, y) => [...row].forEach((ch, x) => { if (solidChar(ch) || ch === '=') g.fillRect(x * T + 5, y * T + 6, T, ch === '=' ? T - 9 : T); }));
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const px = x * T, py = y * T;
    if (ch === '=') { plank(g, px, py, at(x - 1, y) !== '=', at(x + 1, y) !== '='); return; }
    if (!solidChar(ch)) return;
    const tone = grain(x * 7 + y * 131, 3), base = shade('#5B5674', (tone - 0.5) * 0.22);
    const f = g.createLinearGradient(px, py, px + T * 0.4, py + T);
    f.addColorStop(0, shade(base, 0.12)); f.addColorStop(1, shade(base, -0.24));
    g.fillStyle = f; g.fillRect(px, py, T, T);
    g.fillStyle = 'rgba(0,0,0,0.26)'; g.fillRect(px, py + T - 1.4, T, 1.4); g.fillRect(px + T - 1.4, py, 1.4, T);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(px, py, T, 1.2); g.fillRect(px, py, 1.2, T);
    for (let k = 0; k < 4; k++) {
      g.fillStyle = `rgba(${k % 2 ? '255,255,255' : '0,0,0'},0.09)`;
      g.beginPath(); g.ellipse(px + 3 + grain(x + k * 9, y) * 20, py + 4 + grain(y + k * 5, x) * 18, 1 + grain(k, x) * 2.4, 1 + grain(k, y) * 1.4, 0, 0, Math.PI * 2); g.fill();
    }
    const open = (ax: number, ay: number): boolean => { const q = at(ax, ay); return !solidChar(q) && !(q in POOL); };
    // Hrany směrem do prostoru: nahoře mech, z boku světlo, dole stín a krápníky.
    if (y > 0 && open(x, y - 1)) {
      g.fillStyle = '#3F7A4C'; g.fillRect(px, py, T, 3.4);
      g.fillStyle = '#6FB56A'; g.fillRect(px, py, T, 1.5);
      g.fillStyle = '#4E9158';
      for (let k = 0; k < 6; k++) { const bx = px + 1 + k * 4.3, bh = 2 + grain(x * 6 + k, y) * 4.5; g.beginPath(); g.moveTo(bx, py + 3); g.lineTo(bx + 1.8, py + 3 + bh); g.lineTo(bx + 3.6, py + 3); g.fill(); }
      for (let k = 0; k < 3; k++) if (grain(x * 3 + k, y * 17) > 0.45) { const bx = px + 4 + grain(k, x * 5) * 18; g.strokeStyle = '#7CC476'; g.lineWidth = 1; g.beginPath(); g.moveTo(bx, py + 1); g.quadraticCurveTo(bx + 0.5, py - 3, bx + (grain(k, y + x) - 0.5) * 5, py - 5); g.stroke(); }
    }
    if (open(x, y + 1) && y < rows.length - 1) {
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(px, py + T - 3, T, 3);
      if (grain(x * 11, y * 5) > 0.55) { const bx = px + 5 + grain(x, 77) * 12, len = 4 + grain(x, y) * 7; g.fillStyle = shade(base, -0.2); g.beginPath(); g.moveTo(bx - 3, py + T); g.lineTo(bx, py + T + len); g.lineTo(bx + 3, py + T); g.fill(); }
    }
    if (open(x - 1, y)) { g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(px, py, 2, T); }
    if (open(x + 1, y)) { g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(px + T - 2.5, py, 2.5, T); }
  }));
}

function plank(g: C2D, x: number, y: number, first: boolean, last: boolean): void {
  // Plošina je pevná přes celou dlaždici, prkno proto leží u její horní hrany.
  const f = g.createLinearGradient(0, y, 0, y + 13);
  f.addColorStop(0, '#C58A50'); f.addColorStop(0.35, '#9A6536'); f.addColorStop(1, '#5D3A1D');
  g.fillStyle = f; g.fillRect(x, y, T, 13);
  g.fillStyle = 'rgba(255,240,210,0.35)'; g.fillRect(x, y, T, 1.4);
  g.strokeStyle = 'rgba(50,25,8,0.35)'; g.lineWidth = 0.8;
  for (const o of [4, 7.4, 10.4]) { g.beginPath(); g.moveTo(x, y + o); g.quadraticCurveTo(x + T / 2, y + o + (grain(x, o) - 0.5) * 2.4, x + T, y + o); g.stroke(); }
  // Trámky pod prknem sahají ke spodní hraně, aby bylo vidět, kde je pevno.
  g.fillStyle = '#4B2F18'; g.fillRect(x + 3, y + 13, 5, T - 13); g.fillRect(x + T - 8, y + 13, 5, T - 13);
  g.fillStyle = '#6E4727'; g.fillRect(x, y + T - 5, T, 5);
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y + 13, T, 2.5);
  g.fillStyle = '#3B3A48';
  if (first) { g.fillRect(x, y, 3.5, 13); g.fillStyle = '#A7A5BC'; g.beginPath(); g.arc(x + 1.8, y + 6.5, 1.1, 0, 7); g.fill(); }
  g.fillStyle = '#3B3A48';
  if (last) { g.fillRect(x + T - 3.5, y, 3.5, 13); g.fillStyle = '#A7A5BC'; g.beginPath(); g.arc(x + T - 1.8, y + 6.5, 1.1, 0, 7); g.fill(); }
}

/** Souvislé kaluže v řádku; vlny pak na sebe navazují. */
export function poolsOf(rows: readonly string[]): { char: string; x: number; y: number; w: number; open: boolean }[] {
  const out: { char: string; x: number; y: number; w: number; open: boolean }[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const char = row[x]!;
      if (!(char in POOL)) { x++; continue; }
      let n = 1;
      while (row[x + n] === char) n++;
      out.push({ char, x, y, w: n, open: rows[y + 1]?.[x] !== undefined && rows[y + 1]![x] !== '#' });
      x += n;
    }
  });
  return out;
}

const wave = (x: number, time: number): number => Math.sin(x * 0.16 + time * 3.2) * 1.5 + Math.sin(x * 0.07 - time * 2.1) * 1.3;

export function drawPool(c: C2D, p: ReturnType<typeof poolsOf>[number], time: number, colorblind: boolean): void {
  const x0 = p.x * T, y0 = p.y * T, w = p.w * T, [light, mid, deep] = POOL[p.char]!;
  const f = c.createLinearGradient(0, y0 + 2, 0, y0 + T);
  f.addColorStop(0, mid); f.addColorStop(1, deep);
  // Kaluž bez dna protéká dolů: propadne se jí ten, komu patří.
  if (p.open) {
    const fall = c.createLinearGradient(0, y0 + T, 0, y0 + T * 3);
    fall.addColorStop(0, withAlpha(mid, 0.38)); fall.addColorStop(1, withAlpha(mid, 0));
    c.fillStyle = fall; c.fillRect(x0 + 2, y0 + T, w - 4, T * 2);
    for (let k = 0; k < p.w * 3; k++) {
      const t = (time * (0.7 + grain(k, 3) * 0.5) + grain(k, p.x)) % 1;
      c.fillStyle = withAlpha(light, 0.7 * (1 - t));
      c.fillRect(x0 + 4 + grain(k, 9) * (w - 8), y0 + T + t * T * 1.8, 1.4, 5 + t * 5);
    }
  }
  c.fillStyle = f;
  c.beginPath(); c.moveTo(x0, y0 + T);
  for (let x = 0; x <= w; x += 3) c.lineTo(x0 + x, y0 + 5 + wave(x0 + x, time));
  c.lineTo(x0 + w, y0 + T); c.closePath(); c.fill();
  c.strokeStyle = light; c.lineWidth = 1.6;
  c.beginPath(); for (let x = 0; x <= w; x += 3) c.lineTo(x0 + x, y0 + 5.4 + wave(x0 + x, time)); c.stroke();
  for (let k = 0; k < p.w * 2; k++) {
    const t = (time * (0.35 + grain(k, 5) * 0.4) + grain(k, 11)) % 1, bx = x0 + 5 + grain(k + p.x, 8) * (w - 10);
    if (p.char === 'f') {
      // Plamínky nad lávou.
      const h = 5 + 5 * Math.sin(time * 8 + k * 2) ** 2;
      c.fillStyle = withAlpha(k % 2 ? '#FFD45A' : '#FF8A2A', 0.75);
      c.beginPath(); c.moveTo(bx - 3, y0 + 6); c.quadraticCurveTo(bx - 1, y0 + 2, bx + Math.sin(time * 6 + k) * 2, y0 + 5 - h); c.quadraticCurveTo(bx + 2, y0 + 2, bx + 3, y0 + 6); c.fill();
    } else {
      c.strokeStyle = withAlpha(light, 0.8 * (1 - t)); c.lineWidth = 1;
      c.beginPath(); c.arc(bx, y0 + T - 3 - t * (T - 9), 1 + grain(k, 2) * 1.6, 0, Math.PI * 2); c.stroke();
    }
  }
  if (colorblind || p.char === 'x') {
    c.font = '800 12px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = 'rgba(255,255,255,0.85)';
    c.fillText(p.char === 'x' ? '☠' : p.char === 'f' ? '▲' : '▼', x0 + w / 2, y0 + T * 0.66);
  }
}

export function drawButtonTile(c: C2D, x: number, y: number, press: number): void {
  const px = x * T, by = y * T + T;
  c.fillStyle = '#2C2A3A'; c.beginPath(); c.roundRect(px + 2, by - 4, T - 4, 4, [2, 2, 0, 0]); c.fill();
  const h = 6 - press * 4.4, color = press > 0.5 ? '#7BE08A' : '#FFD54A';
  const f = c.createLinearGradient(0, by - 3 - h, 0, by - 3);
  f.addColorStop(0, shade(color, 0.35)); f.addColorStop(1, shade(color, -0.35));
  c.fillStyle = f; c.beginPath(); c.roundRect(px + 5, by - 3 - h, T - 10, h, [3, 3, 0, 0]); c.fill();
}

/** Mříž vyjíždí vzhůru do stropu; `top` a `n` popisují celý sloupec brány. */
export function drawGate(c: C2D, x: number, top: number, n: number, open: number): void {
  const px = x * T, py = top * T, h = n * T, lift = open * (h - 5);
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(px + 2, py, T - 4, h);
  c.save();
  c.beginPath(); c.rect(px, py, T, h); c.clip();
  c.translate(0, -lift);
  c.fillStyle = 'rgba(0,0,0,0.4)'; c.fillRect(px + 7, py, T - 8, h);
  for (const o of [5, 12, 19]) {
    const f = c.createLinearGradient(px + o - 2, 0, px + o + 3, 0);
    f.addColorStop(0, '#E8C36A'); f.addColorStop(0.5, '#A97B2C'); f.addColorStop(1, '#5A3E14');
    c.fillStyle = f; c.fillRect(px + o - 2, py, 4.4, h - 5);
    c.beginPath(); c.moveTo(px + o - 2, py + h - 5); c.lineTo(px + o + 0.2, py + h); c.lineTo(px + o + 2.4, py + h - 5); c.fill();
  }
  for (let y = py + 10; y < py + h - 6; y += T) {
    c.fillStyle = '#6B4A1A'; c.fillRect(px + 1, y, T - 2, 4.4);
    c.fillStyle = '#F0D084'; c.fillRect(px + 1, y, T - 2, 1.2);
    c.fillStyle = '#FFE9A8'; for (const o of [5, 12, 19]) { c.beginPath(); c.arc(px + o, y + 2.3, 1.2, 0, 7); c.fill(); }
  }
  c.restore();
  c.fillStyle = '#3B3652'; c.fillRect(px - 1, py - 3, T + 2, 5);
}

export function drawDoor(c: C2D, x: number, y: number, kind: HeroKind, open: number, time: number): void {
  const px = x * T, top = y * T - T, color = LIGHT[kind], H = T * 2;
  const arch = (d: number): void => {
    c.beginPath(); c.moveTo(px + d, top + H); c.lineTo(px + d, top + 14);
    c.quadraticCurveTo(px + d, top + 2 + d, px + T / 2, top + 2 + d); c.quadraticCurveTo(px + T - d, top + 2 + d, px + T - d, top + 14); c.lineTo(px + T - d, top + H); c.closePath();
  };
  c.fillStyle = '#7F7A99'; arch(-2.5); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 1; c.stroke();
  // Za křídlem je vidět světlo, které zesílí, když je vlastník u dveří.
  const f = c.createLinearGradient(0, top, 0, top + H);
  f.addColorStop(0, shade(color, 0.3)); f.addColorStop(1, shade(color, -0.5));
  c.fillStyle = f; arch(1.5); c.fill();
  c.save(); arch(1.5); c.clip();
  const slide = open * (T - 6);
  const wood = c.createLinearGradient(px, 0, px + T, 0);
  wood.addColorStop(0, '#6A4526'); wood.addColorStop(1, '#3E2714');
  c.fillStyle = wood; c.fillRect(px - slide, top, T, H);
  c.fillStyle = 'rgba(0,0,0,0.3)'; for (const o of [8, 16]) c.fillRect(px + o - slide, top, 1.2, H);
  c.fillStyle = '#2C2A3A'; c.fillRect(px - slide, top + 18, T, 3); c.fillRect(px - slide, top + H - 11, T, 3);
  c.restore();
  // Znak majitele nad dveřmi.
  c.save(); c.translate(px + T / 2, top + 30); c.globalAlpha = 1 - open; emblem(c, kind, 6); c.restore();
  c.fillStyle = withAlpha(color, 0.55 + 0.25 * Math.sin(time * 3)); c.beginPath(); c.arc(px + T / 2, top + 1, 2.6, 0, Math.PI * 2); c.fill();
}

function emblem(c: C2D, kind: HeroKind, r: number): void {
  c.fillStyle = LIGHT[kind];
  c.beginPath();
  c.moveTo(0, -r * 1.3); c.quadraticCurveTo(r * 1.1, -r * 0.1, r * 0.75, r * 0.5); c.arc(0, r * 0.35, r * 0.78, 0.2, Math.PI - 0.2); c.quadraticCurveTo(-r * 1.1, -r * 0.1, 0, -r * 1.3); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.7)';
  if (kind === 'ohen') { c.beginPath(); c.moveTo(0, -r * 0.2); c.quadraticCurveTo(r * 0.5, r * 0.4, 0, r * 0.95); c.quadraticCurveTo(-r * 0.5, r * 0.4, 0, -r * 0.2); c.fill(); }
  else { c.beginPath(); c.arc(-r * 0.25, r * 0.15, r * 0.2, 0, 7); c.fill(); }
}

export function drawGem(c: C2D, gem: Gem, time: number): void {
  const color = LIGHT[gem.kind], y = gem.y + Math.sin(time * 2.4 + gem.x) * 1.8, turn = Math.cos(time * 2 + gem.x), w = 5.4;
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(gem.x + 2, gem.y + 11, 4.5, 1.5, 0, 0, 7); c.fill();
  const face = (x0: number, x1: number, tone: number): void => {
    c.fillStyle = shade(color, tone);
    c.beginPath(); c.moveTo(gem.x, y - 8); c.lineTo(gem.x + x0, y - 1.5); c.lineTo(gem.x, y + 8); c.lineTo(gem.x + x1, y - 1.5); c.closePath(); c.fill();
  };
  face(-w, w * turn * 0.5, 0.35); face(w * turn * 0.5, w, -0.18);
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 0.8;
  c.beginPath(); c.moveTo(gem.x, y - 8); c.lineTo(gem.x - w, y - 1.5); c.lineTo(gem.x, y + 8); c.lineTo(gem.x + w, y - 1.5); c.closePath(); c.stroke();
  const g = Math.max(0, Math.sin(time * 1.7 + gem.x * 0.3)) ** 8;
  if (g > 0.05) { c.strokeStyle = `rgba(255,255,255,${g})`; c.lineWidth = 1.2; c.beginPath(); c.moveTo(gem.x - 6 * g - 2, y - 4); c.lineTo(gem.x + 6 * g - 2, y - 4); c.moveTo(gem.x - 2, y - 4 - 6 * g); c.lineTo(gem.x - 2, y - 4 + 6 * g); c.stroke(); }
}

export function drawCrate(c: C2D, x: number, y: number): void {
  const s = CRATE;
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x + 3, y + 4, s, s - 3);
  const f = c.createLinearGradient(x, y, x + s, y + s);
  f.addColorStop(0, '#D49B5A'); f.addColorStop(1, '#8A5526');
  c.fillStyle = f; c.beginPath(); c.roundRect(x, y, s, s, 2); c.fill();
  c.strokeStyle = 'rgba(60,30,10,0.45)'; c.lineWidth = 0.9;
  for (const o of [7.5, 14.5]) { c.beginPath(); c.moveTo(x + 3, y + o); c.lineTo(x + s - 3, y + o); c.stroke(); }
  c.strokeStyle = '#6E421C'; c.lineWidth = 3.2; c.beginPath(); c.moveTo(x + 4, y + s - 4); c.lineTo(x + s - 4, y + 4); c.stroke();
  c.strokeStyle = '#7A4B21'; c.lineWidth = 3; c.strokeRect(x + 1.5, y + 1.5, s - 3, s - 3);
  c.fillStyle = 'rgba(255,240,210,0.4)'; c.fillRect(x + 1, y + 0.6, s - 2, 1.2);
  c.fillStyle = '#3B3A48'; for (const [a, b] of [[2.5, 2.5], [s - 2.5, 2.5], [2.5, s - 2.5], [s - 2.5, s - 2.5]] as const) { c.beginPath(); c.arc(x + a, y + b, 1.2, 0, 7); c.fill(); }
}

export interface HeroLook { kind: HeroKind; x: number; y: number; vx: number; vy: number; facing: number; onGround: boolean; squash: number; phase: number }

/** Oheň je plamen s ocáskem, Voda kapka; tvar se natahuje rychlostí a mačká dopadem. */
export function drawHero(c: C2D, h: HeroLook, time: number): void {
  const w = HERO_W, H = HERO_H, fire = h.kind === 'ohen', color = LIGHT[h.kind];
  const run = Math.abs(h.vx) > 0.4 && h.onGround;
  const stretch = Math.max(-0.12, Math.min(0.2, Math.abs(h.vy) * 0.022)) - h.squash * 0.28 + (run ? Math.sin(h.phase * 0.5) * 0.05 : Math.sin(time * 2.6) * 0.02);
  if (h.onGround) { c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.ellipse(h.x + w / 2 + 1.5, h.y + H, 8, 2.2, 0, 0, 7); c.fill(); }
  c.save();
  c.translate(h.x + w / 2, h.y + H);
  // Nohy.
  c.strokeStyle = shade(color, -0.45); c.lineWidth = 2.6; c.lineCap = 'round';
  for (const s of [-1, 1]) {
    const a = run ? Math.sin(h.phase * 0.5 + (s > 0 ? Math.PI : 0)) * 4 : h.onGround ? 0 : s * 1.5;
    c.beginPath(); c.moveTo(s * 3, -6); c.lineTo(s * 3 + a, -1 - (run ? Math.max(0, Math.cos(h.phase * 0.5 + (s > 0 ? Math.PI : 0))) * 2 : 0)); c.stroke();
  }
  c.translate(0, -3);
  c.scale(1 - stretch * 0.8, 1 + stretch);
  c.transform(1, 0, -h.vx * 0.025, 1, 0, 0);
  const R = 8.4, back = -h.vx * 1.2;
  if (fire) {
    for (const [k, tone, a] of [[1, '#F2541B', 0], [0.76, '#FF9A2E', 1], [0.46, '#FFE58A', 2]] as const) {
      const flick = Math.sin(time * 11 + a * 2) * 1.6, tip = -21 * (0.45 + k * 0.62) + flick;
      c.fillStyle = tone;
      c.beginPath(); c.moveTo(-R * k, -6);
      c.bezierCurveTo(-R * k * 1.15, -13, -R * k * 0.3 + back * 0.4, -13, back + flick * 0.5, tip);
      c.bezierCurveTo(R * k * 0.35 + back * 0.3, -15, R * k * 1.2, -12, R * k, -6);
      c.bezierCurveTo(R * k, 1.5, -R * k, 1.5, -R * k, -6); c.fill();
    }
  } else {
    const wob = Math.sin(time * 5) * 0.5, f = c.createRadialGradient(-3, -11, 1, 0, -7, 13);
    f.addColorStop(0, '#D8F5FF'); f.addColorStop(0.35, '#59BFF7'); f.addColorStop(1, '#1866B8');
    c.fillStyle = f;
    c.beginPath(); c.moveTo(back * 0.8, -20 - wob);
    c.bezierCurveTo(R * 0.35, -15, R + wob, -12, R + wob * 0.4, -6.5);
    c.bezierCurveTo(R, 1.4, -R, 1.4, -R - wob * 0.4, -6.5);
    c.bezierCurveTo(-R - wob, -12, -R * 0.35, -15, back * 0.8, -20 - wob); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.3; c.beginPath(); c.arc(0, -6.5, R - 2.2, 0.5, 1.5); c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.85)'; c.beginPath(); c.ellipse(-3.4, -11.5, 1.4, 2.4, 0.5, 0, 7); c.fill();
  }
  const blink = (time * 0.37 + (fire ? 0 : 0.5)) % 1 > 0.965 ? 0.15 : 1;
  for (const s of [-1, 1]) {
    const ex = s * 3.2 + h.facing * 1.8, ey = -7.4;
    c.fillStyle = '#fff'; c.beginPath(); c.ellipse(ex, ey, 2.4, 2.8 * blink, 0, 0, 7); c.fill();
    if (blink === 1) { c.fillStyle = '#1B1630'; c.beginPath(); c.arc(ex + h.facing * 0.8, ey + Math.max(-0.8, Math.min(0.8, h.vy * 0.12)), 1.3, 0, 7); c.fill(); }
  }
  c.strokeStyle = '#1B1630'; c.lineWidth = 1; c.beginPath(); c.arc(h.facing * 1.8, -4.2, 1.8, 0.3, Math.PI - 0.3); c.stroke();
  c.restore();
}

/** Přisvícení okolí; kreslí se přes hotovou scénu. */
export function drawGlow(c: C2D, x: number, y: number, r: number, color: string, strength: number): void {
  const f = c.createRadialGradient(x, y, 0, x, y, r);
  f.addColorStop(0, withAlpha(color, strength)); f.addColorStop(0.5, withAlpha(color, strength * 0.35)); f.addColorStop(1, withAlpha(color, 0));
  c.fillStyle = f; c.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Tma v jeskyni s průhledy kolem zdrojů světla. */
export function createDark(width: number, height: number): (c: C2D, lights: readonly [number, number, number][]) => void {
  let el: HTMLCanvasElement | null = null;
  return (c, lights) => {
    // Poloviční rozlišení stačí: přechody jsou měkké.
    el ??= Object.assign(document.createElement('canvas'), { width: width / 2, height: height / 2 });
    const g = el.getContext('2d')!;
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, el.width, el.height);
    g.fillStyle = 'rgba(8,5,22,0.5)'; g.fillRect(0, 0, el.width, el.height);
    g.globalCompositeOperation = 'destination-out';
    for (const [x, y, r] of lights) {
      const f = g.createRadialGradient(x / 2, y / 2, 0, x / 2, y / 2, r / 2);
      f.addColorStop(0, 'rgba(0,0,0,1)'); f.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = f; g.fillRect((x - r) / 2, (y - r) / 2, r, r);
    }
    c.drawImage(el, 0, 0, width, height);
  };
}
