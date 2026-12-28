/** Kresba Rytmoskoku: neonové město, které dýchá v rytmu, lesklá dráha a skokan se stopou. */

import { herniPaleta, withAlpha, shade, cached, glow, grain, stars } from '@vevit-games/engine';
import { JUMP_H, SPIKE_H, type createRytmoskok } from '@vevit-games/rules/rytmoskok';

type C2D = CanvasRenderingContext2D;
type Game = ReturnType<typeof createRytmoskok>;
export const W = 720;
export const H = 405;
export const PX = 160;
export const PLAYER_X = 170;
export const GROUND = 306;
/** Každých osm taktů jiná nálada. */
const MOODS = [['#160A33', '#B4287F', '#8B5CF6'], ['#071B33', '#0E7490', '#22D3EE'], ['#2A0A1E', '#C2410C', '#FB923C'], ['#0C2418', '#15803D', '#4ADE80']] as const;
export const moodAt = (beat: number): readonly [string, string, string] => MOODS[Math.floor(Math.max(0, beat) / 32) % MOODS.length]!;

export interface Look { trail: { x: number; y: number }[]; spin: number; combo: number; calm: boolean }

export function drawScene(c: C2D, g: Game, b: number, height: number, t: number, pulseIn: number, look: Look): void {
  const [dark, mid, neon] = moodAt(b), pulse = look.calm ? 0.3 : pulseIn;
  cached(c, `rytmus-nebe${dark}`, 0, 0, W, H, (p) => { const f = p.createLinearGradient(0, 0, 0, GROUND); f.addColorStop(0, shade(dark, -0.35)); f.addColorStop(0.65, dark); f.addColorStop(1, shade(mid, -0.2)); p.fillStyle = f; p.fillRect(0, 0, W, H); });
  stars(c, W, 170, b * 1.5, 0, look.calm ? 0 : t, 60);
  // Slunce s pruhy.
  const sr = 78 + pulse * 5; glow(c, W * 0.66, GROUND - 70, sr * 2.2, neon, 0.35 + pulse * 0.2);
  c.save(); c.beginPath(); c.arc(W * 0.66, GROUND - 70, sr, 0, Math.PI * 2); c.clip(); const sun = c.createLinearGradient(0, GROUND - 150, 0, GROUND); sun.addColorStop(0, '#FFE7A8'); sun.addColorStop(0.5, neon); sun.addColorStop(1, mid); c.fillStyle = sun; c.fillRect(0, 0, W, GROUND); c.fillStyle = shade(dark, 0.02); for (let k = 0; k < 7; k++) c.fillRect(0, GROUND - 74 + k * 12, W, 1.5 + k * 1.1); c.restore();
  // Dvě vrstvy domů; okna blikají jako ekvalizér.
  for (const [speed, tone, base, w] of [[0.1, -0.45, 120, 46], [0.24, -0.66, 82, 60]] as const) {
    const scroll = b * PX * speed;
    for (let i = Math.floor(scroll / w) - 1; i * w - scroll < W + w; i++) {
      const x = i * w - scroll, h = base * (0.45 + grain(i, base) * 0.75); c.fillStyle = shade(mid, tone); c.fillRect(x, GROUND - h, w - 5, h); c.fillStyle = withAlpha(neon, 0.45); c.fillRect(x, GROUND - h, w - 5, 1.5);
      const rows = Math.floor((h - 10) / 10), lit = Math.round(rows * (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + Math.floor(b) * 0.9))) * (0.55 + pulse * 0.45));
      for (let r = 0; r < rows; r++) for (let k = 0; k < Math.floor((w - 12) / 9); k++) { c.fillStyle = r < lit ? withAlpha(neon, 0.3 + pulse * 0.45) : 'rgba(255,255,255,0.045)'; c.fillRect(x + 5 + k * 9, GROUND - 9 - r * 10, 5, 5); }
    }
  }
  // Lesklá zem s odrazem slunce a perspektivními čarami.
  const holes = g.state.obstacles.filter((o) => o.kind === 2).map((o) => PLAYER_X + (o.beat - b) * PX).sort((p, q) => p - q);
  const f = c.createLinearGradient(0, GROUND, 0, H); f.addColorStop(0, shade(mid, -0.35)); f.addColorStop(1, shade(dark, -0.55)); c.fillStyle = f; c.fillRect(0, GROUND, W, H - GROUND);
  for (let k = 0; k < 9; k++) { c.fillStyle = withAlpha(neon, 0.13 * (1 - k / 9)); const w = 120 - k * 7 + Math.sin(t * 2 + k) * 8; c.fillRect(W * 0.66 - w / 2, GROUND + 6 + k * 10, w, 4); }
  c.strokeStyle = withAlpha(neon, 0.16 + pulse * 0.1); c.lineWidth = 1; c.beginPath(); for (let k = Math.floor(b) - 3; k < b + 6; k++) { const x = PLAYER_X + (k - b) * PX; c.moveTo(x, GROUND); c.lineTo(W / 2 + (x - W / 2) * 2.1, H); } for (let k = 1; k < 5; k++) { const y = GROUND + k * k * 5.6; c.moveTo(0, y); c.lineTo(W, y); } c.stroke();
  const hw = 0.2 * PX;
  for (const x of holes) { if (x < -60 || x > W + 60) continue; const q = c.createLinearGradient(0, GROUND, 0, H); q.addColorStop(0, '#05020C'); q.addColorStop(1, shade(neon, -0.6)); c.fillStyle = q; c.fillRect(x - hw, GROUND - 1, hw * 2, H - GROUND + 1); c.fillStyle = shade(mid, -0.62); c.fillRect(x - hw, GROUND, 6, H); c.fillStyle = shade(mid, 0.1); c.fillRect(x + hw - 5, GROUND, 5, H); }
  c.save(); c.shadowColor = neon; c.shadowBlur = 10 + pulse * 12; c.strokeStyle = shade(neon, 0.35); c.lineWidth = 3; c.beginPath(); let x0 = 0; for (const x of holes) { c.moveTo(x0, GROUND); c.lineTo(Math.max(x0, x - hw), GROUND); x0 = x + hw; } c.moveTo(x0, GROUND); c.lineTo(W, GROUND); c.stroke(); c.restore();
  // Značky dob: přistávací světla, první doba taktu je větší.
  for (let k = Math.floor(b - 2); k < b + 5; k++) {
    const x = PLAYER_X + (k - b) * PX, near = Math.max(0, 1 - Math.abs(k - b) * 2.4), big = ((k % 4) + 4) % 4 === 0 ? 1.35 : 1;
    if (near > 0) glow(c, x, GROUND + 12, 34 * near + 10, '#F5D0FE', near * 0.9);
    c.strokeStyle = withAlpha('#F5D0FE', 0.45 + near * 0.55); c.lineWidth = 2; c.beginPath(); c.ellipse(x, GROUND + 13, 11 * big + near * 7, 4 * big + near * 2.4, 0, 0, Math.PI * 2); c.stroke(); c.fillStyle = withAlpha('#ffffff', 0.35 + near * 0.65); c.beginPath(); c.ellipse(x, GROUND + 13, 4 * big, 1.7 * big, 0, 0, Math.PI * 2); c.fill();
  }
  for (const o of g.state.obstacles) {
    const x = PLAYER_X + (o.beat - b) * PX; if (x < -40 || x > W + 40) continue;
    if (o.kind === 1) {
      glow(c, x, GROUND - 12, 34 + pulse * 10, '#FB7185', 0.6); c.fillStyle = withAlpha('#FB7185', 0.16); c.beginPath(); c.moveTo(x - 16, GROUND + 2); c.lineTo(x, GROUND + 22); c.lineTo(x + 16, GROUND + 2); c.fill();
      for (const [dx, h, w] of [[-9, 0.72, 8], [9, 0.72, 8], [0, 1, 10]] as const) { const q = c.createLinearGradient(x + dx - w, 0, x + dx + w, 0); q.addColorStop(0, '#FFE4E6'); q.addColorStop(0.45, '#FB7185'); q.addColorStop(1, '#881337'); c.fillStyle = q; c.beginPath(); c.moveTo(x + dx - w, GROUND); c.lineTo(x + dx, GROUND - SPIKE_H * h); c.lineTo(x + dx + w, GROUND); c.fill(); }
    } else if (o.kind === 3 && !o.done) {
      const y = GROUND - 88 + Math.sin(t * 5 + o.beat) * 3, s = 1 + pulse * 0.12; glow(c, x, y, 34, herniPaleta.zluta, 0.8); c.save(); c.translate(x, y); c.scale(s, s); c.fillStyle = '#FDE047'; c.strokeStyle = '#FDE047'; c.lineWidth = 3; c.beginPath(); c.ellipse(-6, 8, 6, 4.6, -0.4, 0, Math.PI * 2); c.ellipse(9, 5, 6, 4.6, -0.4, 0, Math.PI * 2); c.fill(); c.beginPath(); c.moveTo(-1, 7); c.lineTo(-1, -11); c.lineTo(14, -14); c.lineTo(14, 4); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(-1, -10); c.lineTo(14, -13); c.stroke(); c.restore();
    }
  }
  // Stopa skokana.
  look.trail.forEach((p, i) => { const k = i / look.trail.length; c.fillStyle = withAlpha(neon, k * 0.42); c.beginPath(); c.arc(PLAYER_X - (b * PX - p.x), GROUND - 15 - p.y, 3 + k * 9, 0, Math.PI * 2); c.fill(); });
  if (g.state.invulnerable > 0 && Math.floor(t * 12) % 2 === 0) return;
  const ground = height === 0, y = GROUND - 15 - height, squash = ground ? 1 + pulse * 0.14 : 1 - Math.min(0.12, Math.abs(height - JUMP_H * 0.5) / 900);
  c.fillStyle = `rgba(0,0,0,${0.42 * (1 - height / (JUMP_H * 1.7))})`; c.beginPath(); c.ellipse(PLAYER_X, GROUND + 3, 16 * (1 - height / (JUMP_H * 2)), 4, 0, 0, Math.PI * 2); c.fill();
  c.save(); c.globalAlpha = 0.16; c.fillStyle = '#22D3EE'; c.beginPath(); c.ellipse(PLAYER_X, GROUND + 16 + height * 0.4, 13, 9, 0, 0, Math.PI * 2); c.fill(); c.restore();
  glow(c, PLAYER_X, y, 38 + pulse * 8 + Math.min(18, look.combo), '#22D3EE', 0.7);
  c.save(); c.translate(PLAYER_X, y + (squash - 1) * 10); c.rotate(look.spin); c.scale(squash, 1 / squash);
  const q = c.createRadialGradient(-5, -6, 1, 0, 0, 16); q.addColorStop(0, '#E8FDFF'); q.addColorStop(0.4, '#22D3EE'); q.addColorStop(1, '#0B5C86'); c.fillStyle = q; c.beginPath(); c.roundRect(-15, -15, 30, 30, 9); c.fill(); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.5; c.stroke();
  // Sluchátka a veselý obličej.
  c.strokeStyle = '#1E1B4B'; c.lineWidth = 3.4; c.beginPath(); c.arc(0, -5, 14.5, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); c.fillStyle = '#F472B6'; c.beginPath(); c.roundRect(-18, -8, 6, 12, 3); c.roundRect(12, -8, 6, 12, 3); c.fill();
  c.fillStyle = '#082F49'; for (const ex of [-1, 8]) { c.beginPath(); c.ellipse(ex, -2, 2.3, 3.2, 0, 0, Math.PI * 2); c.fill(); } c.strokeStyle = '#082F49'; c.lineWidth = 1.8; c.beginPath(); c.arc(3.5, 3, 4, 0.2, Math.PI - 0.2); c.stroke(); c.restore();
}

/** Pruh přesnosti: kde proti době hráč skočil (vlevo brzy, vpravo pozdě). */
export function drawTiming(c: C2D, offs: readonly number[]): void {
  const x = W / 2, y = H - 16; c.fillStyle = 'rgba(8,4,20,0.6)'; c.beginPath(); c.roundRect(x - 90, y - 8, 180, 16, 8); c.fill(); c.fillStyle = 'rgba(147,197,253,0.3)'; c.fillRect(x - 36, y - 4, 72, 8); c.fillStyle = 'rgba(240,171,252,0.55)'; c.fillRect(x - 15, y - 4, 30, 8);
  offs.forEach((o, i) => { c.globalAlpha = (i + 1) / offs.length; c.fillStyle = Math.abs(o) <= 2.5 ? '#F0ABFC' : Math.abs(o) <= 6 ? '#93C5FD' : '#94A3B8'; c.fillRect(x + Math.max(-84, Math.min(84, o * 6)) - 1.5, y - 7, 3, 14); }); c.globalAlpha = 1;
  c.fillStyle = 'rgba(255,255,255,0.55)'; c.font = '500 11px Inter, system-ui, sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'right'; c.fillText('brzy', x - 96, y); c.textAlign = 'left'; c.fillText('pozdě', x + 96, y);
}
