/** Kresba Super skokana: vrstvená krajina, dlaždice podle sousedů, postavy s protažením. */

import { herniPaleta, withAlpha, shade, cached, ridge, stars, glow, groundShadow, orb, grain } from '@vevit-games/engine';
import { TILE, type Enemy } from '@vevit-games/rules/super-skokan';

type C2D = CanvasRenderingContext2D;

export interface World { top: string; low: string; far: string; mid: string; near: string; soil: string; grass: string; night: boolean }
const WORLDS: World[] = [
  { top: '#3E7CC4', low: '#CFE9F2', far: '#8FB8D6', mid: '#5E9C9A', near: '#3D7A66', soil: '#7A5334', grass: '#6BB84A', night: false },
  { top: '#5B2A6E', low: '#F6A15B', far: '#A8567C', mid: '#74406E', near: '#4A2F57', soil: '#6A3F35', grass: '#D08A3C', night: false },
  { top: '#0B1230', low: '#36538C', far: '#2A3E70', mid: '#1E2F58', near: '#152244', soil: '#3E4A63', grass: '#6FA8C9', night: true },
  { top: '#123B3A', low: '#7FC7A0', far: '#3F8A78', mid: '#2A6A5C', near: '#1B4C44', soil: '#4B4436', grass: '#8CC152', night: false },
];
export const worldFor = (level: number): World => WORLDS[Math.floor(level / 3) % WORLDS.length]!;

export function drawSky(c: C2D, w: number, h: number, camera: number, world: World, time: number): void {
  cached(c, `skokan-nebe:${world.top}`, 0, 0, w, h, (g) => {
    const f = g.createLinearGradient(0, 0, 0, h);
    f.addColorStop(0, world.top); f.addColorStop(1, world.low);
    g.fillStyle = f; g.fillRect(0, 0, w, h);
  });
  if (world.night) stars(c, w, h * 0.7, camera * 0.05, 0, time, 60);
  const sx = w * 0.78 - camera * 0.02;
  glow(c, sx, h * 0.24, 70, world.night ? '#C7D2FE' : '#FFF3C4', 0.7);
  c.fillStyle = world.night ? '#E0E7FF' : '#FFF8DC';
  c.beginPath(); c.arc(sx, h * 0.24, 15, 0, Math.PI * 2); c.fill();
  // Mraky plují i bez pohybu kamery.
  for (let i = 0; i < 6; i++) {
    const span = w + 160;
    const x = (((grain(i, 1) * span - camera * 0.1 + time * (3 + i)) % span) + span) % span - 80;
    const y = 18 + grain(i, 2) * h * 0.34;
    c.fillStyle = withAlpha('#ffffff', world.night ? 0.07 : 0.5);
    c.beginPath(); c.ellipse(x, y, 34, 9, 0, 0, Math.PI * 2); c.ellipse(x - 14, y - 6, 15, 10, 0, 0, Math.PI * 2); c.ellipse(x + 11, y - 9, 18, 13, 0, 0, Math.PI * 2); c.fill();
  }
  ridge(c, w, h, h * 0.62, camera * 0.12, world.far, 'hory', 3);
  ridge(c, w, h, h * 0.44, camera * 0.28, world.mid, 'kopce', 1);
  ridge(c, w, h, h * 0.34, camera * 0.5, world.near, 'stromy', 7);
  c.fillStyle = withAlpha(world.low, 0.14);
  c.fillRect(0, h * 0.45, w, h * 0.55);
}

export function drawTile(c: C2D, tx: number, ty: number, at: (x: number, y: number) => string, world: World): void {
  const char = at(tx, ty);
  if (char === '.' || char === undefined) return;
  const x = tx * TILE, y = ty * TILE;
  if (char === '#') {
    const top = at(tx, ty - 1) !== '#', left = at(tx - 1, ty) !== '#', right = at(tx + 1, ty) !== '#';
    const variant = Math.floor(grain(tx, ty) * 4);
    cached(c, `skokan-zem:${world.soil}${world.grass}:${top}${left}${right}${variant}`, x, y, TILE, TILE, (g) => {
      g.fillStyle = shade(world.soil, top ? 0 : -0.12);
      g.fillRect(0, 0, TILE + 0.5, TILE + 0.5);
      for (let i = 0; i < 5; i++) {
        g.fillStyle = withAlpha(i % 2 ? '#ffffff' : '#000000', 0.1);
        g.beginPath(); g.ellipse(3 + grain(variant, i) * 18, 6 + grain(variant, i + 9) * 16, 2 + grain(i, 4) * 2.4, 1.6, grain(i, 2), 0, Math.PI * 2); g.fill();
      }
      if (left) { g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(0, 0, 2, TILE); }
      if (right) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(TILE - 3, 0, 3, TILE); }
      if (!top) return;
      const f = g.createLinearGradient(0, -2, 0, 9);
      f.addColorStop(0, shade(world.grass, 0.25)); f.addColorStop(1, shade(world.grass, -0.25));
      g.fillStyle = f;
      g.beginPath(); g.moveTo(-0.5, -1); g.lineTo(TILE + 0.5, -1); g.lineTo(TILE + 0.5, 6);
      for (let i = 6; i >= 0; i--) g.lineTo(i * 4, i % 2 ? 5 + grain(variant, i) * 2 : 8 + grain(variant, i + 3) * 3);
      g.fill();
      g.strokeStyle = shade(world.grass, 0.1); g.lineWidth = 1.4; g.lineCap = 'round';
      g.beginPath(); for (let i = 0; i < 4; i++) { const bx = 3 + i * 6; g.moveTo(bx, 0); g.lineTo(bx - 1 + grain(variant, i) * 3, -3 - grain(i, variant) * 3); } g.stroke();
      if (variant === 3) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(13, -4, 1.9, 0, Math.PI * 2); g.fill(); g.fillStyle = herniPaleta.zluta; g.beginPath(); g.arc(13, -4, 0.9, 0, Math.PI * 2); g.fill(); }
    }, 7);
    return;
  }
  if (char === '=') {
    const left = at(tx - 1, ty) !== '=', right = at(tx + 1, ty) !== '=';
    cached(c, `skokan-prkno:${world.grass}:${left}${right}`, x, y, TILE, TILE, (g) => {
      const l = left ? 1 : -1, r = right ? TILE - 1 : TILE + 1;
      g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(l + 2, 18, r - l, 4);
      const f = g.createLinearGradient(0, 0, 0, 18);
      f.addColorStop(0, '#C98F55'); f.addColorStop(0.5, '#96602F'); f.addColorStop(1, '#5F3A1C');
      g.fillStyle = f; g.beginPath(); g.roundRect(l, 0, r - l, 18, [left ? 5 : 0, right ? 5 : 0, right ? 7 : 0, left ? 7 : 0]); g.fill();
      g.strokeStyle = 'rgba(50,25,8,0.45)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(l, 7); g.quadraticCurveTo(12, 9, r, 6.5); g.moveTo(l, 13); g.quadraticCurveTo(12, 11.5, r, 13); g.stroke();
      g.fillStyle = shade(world.grass, 0.12); g.beginPath(); g.roundRect(l, -2, r - l, 5, 2.5); g.fill();
      if (left || right) { g.fillStyle = '#F2D5A8'; g.beginPath(); g.ellipse(left ? 4 : TILE - 4, 9.5, 2.2, 5, 0, 0, Math.PI * 2); g.fill(); }
    }, 4);
    return;
  }
  if (char === '^') {
    cached(c, 'skokan-trny', x, y, TILE, TILE, (g) => {
      for (let i = 0; i < 3; i++) {
        const f = g.createLinearGradient(i * 8, 0, i * 8 + 8, 0);
        f.addColorStop(0, '#F1F5F9'); f.addColorStop(0.5, '#94A3B8'); f.addColorStop(1, '#475569');
        g.fillStyle = f; g.beginPath(); g.moveTo(i * 8, TILE); g.lineTo(i * 8 + 4, TILE * 0.3); g.lineTo(i * 8 + 8, TILE); g.fill();
        g.fillStyle = herniPaleta.cervena; g.beginPath(); g.moveTo(i * 8 + 2.7, TILE * 0.53); g.lineTo(i * 8 + 4, TILE * 0.3); g.lineTo(i * 8 + 5.3, TILE * 0.53); g.fill();
      }
    });
  }
}

export function drawCoin(c: C2D, x: number, y: number, time: number): void {
  const k = Math.cos(time * 3.6 + x * 0.05), w = Math.max(1.4, Math.abs(k) * 7), by = y + Math.sin(time * 3 + x * 0.03) * 1.8;
  glow(c, x, by, 15, herniPaleta.zluta, 0.4);
  c.fillStyle = '#A16207'; c.beginPath(); c.ellipse(x + (k > 0 ? 1.2 : -1.2), by + 0.6, w, 7, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#FACC15'; c.beginPath(); c.ellipse(x, by, w, 7, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#FEF08A'; c.beginPath(); c.ellipse(x - w * 0.2, by - 1.4, w * 0.45, 3.6, 0, 0, Math.PI * 2); c.fill();
}

export function drawEnemy(c: C2D, enemy: Pick<Enemy, 'kind' | 'dir'>, x: number, y: number, w: number, h: number, time: number, air: number): void {
  const cx = x + w / 2, foot = y + h;
  if (!air) groundShadow(c, cx + 2, foot, w * 0.62, 3.5);
  c.save(); c.translate(cx, foot);
  if (enemy.kind === 'chodec') {
    // Šnek: tělo se vlní a ulita se kolébá.
    const wave = Math.sin(time * 9);
    c.scale(enemy.dir, 1);
    c.fillStyle = '#E8B98A'; c.beginPath(); c.moveTo(-11 - wave, 0); c.quadraticCurveTo(-6, -7, 4, -5); c.quadraticCurveTo(6, -12, 9, -12); c.quadraticCurveTo(13, -10, 11 + wave * 0.6, 0); c.fill();
    c.strokeStyle = '#E8B98A'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(9, -11); c.lineTo(8, -17 + wave * 0.5); c.moveTo(11, -11); c.lineTo(13, -16 - wave * 0.5); c.stroke();
    c.fillStyle = '#1F1B2E'; c.beginPath(); c.arc(8, -17 + wave * 0.5, 1.6, 0, Math.PI * 2); c.arc(13, -16 - wave * 0.5, 1.6, 0, Math.PI * 2); c.fill();
    orb(c, -2, -10 + wave * 0.5, 8.6, herniPaleta.fialova);
    c.strokeStyle = withAlpha('#2E1065', 0.6); c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i * 0.65, r = 6.6 - i * 0.4; c.lineTo(-2 + Math.cos(a) * r, -10 + wave * 0.5 + Math.sin(a) * r); } c.stroke();
  } else {
    // Žába: před skokem se přikrčí, ve vzduchu se natáhne.
    c.scale(1 - air * 0.14, 1 + air * 0.2);
    c.strokeStyle = '#0F766E'; c.lineWidth = 3.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-6, -4); c.lineTo(-10, air ? 5 : 0); c.moveTo(6, -4); c.lineTo(10, air ? 5 : 0); c.stroke();
    const f = c.createRadialGradient(-3, -12, 1, 0, -8, 12); f.addColorStop(0, '#A7F3D0'); f.addColorStop(0.5, herniPaleta.tyrkys); f.addColorStop(1, '#115E59');
    c.fillStyle = f; c.beginPath(); c.ellipse(0, -7, 9.5, 7.5, 0, 0, Math.PI * 2); c.fill();
    for (const s of [-1, 1]) { c.fillStyle = '#ffffff'; c.beginPath(); c.arc(s * 4.6, -14, 3.2, 0, Math.PI * 2); c.fill(); c.fillStyle = '#111827'; c.beginPath(); c.arc(s * 4.6, -14, 1.5, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = '#134E4A'; c.lineWidth = 1.2; c.beginPath(); c.arc(0, -8, 4.5, 0.2, Math.PI - 0.2); c.stroke();
  }
  c.restore();
}

export interface HeroPose { facing: number; run: boolean; air: boolean; vy: number; phase: number; squash: number }

/** Hrdina s čepicí a šálou; při skoku se natáhne, při dopadu zmáčkne. */
export function drawHero(c: C2D, x: number, y: number, w: number, h: number, pose: HeroPose, color: string): void {
  const p = Math.sin(pose.phase * 0.32);
  c.save();
  c.translate(x + w / 2, y + h);
  const s = pose.air ? Math.min(0.16, Math.abs(pose.vy) * 0.014) : -pose.squash * 0.26;
  c.scale(pose.facing * (1 - s * 0.7), 1 + s);
  if (pose.run && !pose.air) c.rotate(0.09);
  const bob = pose.run && !pose.air ? Math.abs(p) * 1.4 : 0;
  c.lineCap = 'round';
  // Nohy a boty.
  const a = pose.air ? 3.5 : pose.run ? p * 5 : 0;
  c.strokeStyle = '#27356B'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(-2.6, -7 - bob); c.lineTo(-2.6 - a, -2); c.moveTo(2.6, -7 - bob); c.lineTo(2.6 + a, pose.air ? -4 : -2); c.stroke();
  c.fillStyle = '#7C2D12'; c.beginPath(); c.ellipse(-1.8 - a, -1.2, 3.4, 2, 0, 0, Math.PI * 2); c.ellipse(3.6 + a, pose.air ? -3.2 : -1.2, 3.4, 2, 0, 0, Math.PI * 2); c.fill();
  // Šála vlaje proti pohybu.
  c.strokeStyle = shade(color, 0.25); c.lineWidth = 2.6;
  c.beginPath(); c.moveTo(-3, -13 - bob); c.quadraticCurveTo(-9, -14 - pose.vy * 0.4, -13 - (pose.run ? 3 : 0), -11 - pose.vy * 0.9 + Math.sin(pose.phase * 0.25) * 2); c.stroke();
  // Trup s laclem.
  const f = c.createLinearGradient(-6, -15, 6, -5); f.addColorStop(0, '#5B7BE0'); f.addColorStop(1, '#27356B');
  c.fillStyle = f; c.beginPath(); c.roundRect(-6, -15 - bob, 12, 10, 3.5); c.fill();
  c.strokeStyle = '#F7C59F'; c.lineWidth = 3; c.beginPath(); c.moveTo(1, -12 - bob); c.lineTo(pose.air ? 7 : 3 - a, pose.air ? -17 : -7 - bob); c.stroke();
  // Hlava.
  c.fillStyle = '#F7C59F'; c.beginPath(); c.arc(0.5, -19 - bob, 6, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1F1B2E'; c.beginPath(); c.ellipse(3.6, -18.6 - bob, 1, 1.6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(239,68,68,0.4)'; c.beginPath(); c.arc(1.4, -16.4 - bob, 1.4, 0, Math.PI * 2); c.fill();
  const cap = c.createLinearGradient(-6, -27, 6, -19); cap.addColorStop(0, shade(color, 0.35)); cap.addColorStop(1, shade(color, -0.25));
  c.fillStyle = cap; c.beginPath(); c.arc(0.3, -20 - bob, 6.6, Math.PI, 0); c.closePath(); c.fill();
  c.beginPath(); c.roundRect(1, -21.4 - bob, 9.5, 2.6, 1.3); c.fill();
  c.restore();
}

/** Vlajka: `raised` 0..1 vytahuje látku nahoru (kontrolní bod i cíl). */
export function drawFlag(c: C2D, x: number, foot: number, height: number, color: string, time: number, raised: number): void {
  groundShadow(c, x + 3, foot, 9, 3);
  const pole = c.createLinearGradient(x - 2, 0, x + 2, 0); pole.addColorStop(0, '#F8FAFC'); pole.addColorStop(1, '#64748B');
  c.fillStyle = pole; c.fillRect(x - 1.6, foot - height, 3.2, height);
  orb(c, x, foot - height - 2, 3.4, herniPaleta.zluta);
  const y = foot - 17 - (height - 19) * raised;
  c.fillStyle = color; c.beginPath(); c.moveTo(x + 1.6, y);
  for (let i = 0; i <= 8; i++) c.lineTo(x + 1.6 + i * 2.6, y + Math.sin(time * 6 - i * 0.8) * i * 0.3);
  for (let i = 8; i >= 0; i--) c.lineTo(x + 1.6 + i * 2.6, y + 14 + Math.sin(time * 6 - i * 0.8) * i * 0.3);
  c.fill();
  c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(x + 1.6, y + 2, 7, 3);
}
