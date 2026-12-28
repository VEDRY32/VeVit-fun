/** Kreslení světa Průchodů — sdílí ho hra i editor. */

import { backdrop, cached, createLayer, grain, orb, shade, withAlpha, type Layer } from '@vevit-games/engine';
import { TILE, BALL_R, type PruchodyGame, type Portal, type Side } from '@vevit-games/rules/pruchody';

type C2D = CanvasRenderingContext2D;
export const PORTAL_COLORS = ['#FF9A2E', '#4DA3FF'] as const;
const ANGLE: Record<Side, number> = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 };

/** Ústí průchodu: prstenec se září, uvnitř vír v barvě druhé strany a světlo na stěně. */
function drawPortal(c: C2D, portal: Portal, color: string, other: string | null, time: number, open: number): void {
  c.save(); c.translate(portal.tx * TILE + TILE / 2, portal.ty * TILE + TILE / 2); c.rotate(ANGLE[portal.side]); c.translate(TILE / 2, 0); c.scale(1, open);
  const g = c.createRadialGradient(0, 0, 2, 0, 0, TILE * 1.25); g.addColorStop(0, withAlpha(color, 0.5)); g.addColorStop(1, withAlpha(color, 0)); c.fillStyle = g; c.fillRect(-4, -TILE * 1.25, TILE * 1.3, TILE * 2.5);
  const h = (TILE / 2 - 2) * (1 + Math.sin(time * 4) * 0.03); c.fillStyle = '#05070D'; c.beginPath(); c.ellipse(0, 0, 6, h, 0, 0, Math.PI * 2); c.fill();
  if (other) { c.save(); c.clip(); for (let i = 0; i < 3; i++) { const p = (time * 0.7 + i / 3) % 1; c.strokeStyle = withAlpha(other, 0.75 * (1 - p)); c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, 6 * p, h * p, 0, 0, Math.PI * 2); c.stroke(); } c.restore(); }
  for (const [w, a] of [[7, 0.25], [4, 0.95], [1.4, 1]] as const) { c.strokeStyle = w < 2 ? '#FFFFFF' : withAlpha(color, a); c.lineWidth = w; c.beginPath(); c.ellipse(0, 0, 6, h, 0, 0, Math.PI * 2); c.stroke(); }
  for (let i = 0; i < 5; i++) { const a = time * 2.2 + i * 1.26; c.fillStyle = withAlpha(color, 0.9); c.beginPath(); c.arc(4 + Math.cos(a) * 7, Math.sin(a) * h, 1.5, 0, 7); c.fill(); }
  c.restore();
}

function paintWorld(c: C2D, game: PruchodyGame): void {
  const { width, height } = game.state, solid = (x: number, y: number): boolean => '#x'.includes(game.charAt(x, y));
  backdrop(c, width * TILE, height * TILE, { top: '#33415A', bottom: '#1B2333', light: '#BBD5FF', pattern: 'mrizka', cell: TILE * 2, vignette: 0.35 });
  // Stíny stěn na zadní stěnu laboratoře.
  c.fillStyle = 'rgba(4,8,16,0.4)'; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (solid(x, y)) c.fillRect(x * TILE + 6, y * TILE + 9, TILE, TILE);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const char = game.charAt(x, y), px = x * TILE, py = y * TILE;
    if (char === '#') cached(c, `panel:${Math.round(grain(x, y) * 3)}`, px, py, TILE, TILE, (g) => { const base = shade('#D5DCE6', -grain(x, y) * 0.1), f = g.createLinearGradient(0, 0, TILE, TILE); f.addColorStop(0, shade(base, 0.2)); f.addColorStop(1, shade(base, -0.16)); g.fillStyle = f; g.fillRect(0, 0, TILE, TILE); g.strokeStyle = 'rgba(20,30,46,0.35)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, TILE - 1, TILE - 1); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(1, 1, TILE - 2, 1.5); g.fillStyle = 'rgba(20,30,46,0.28)'; for (const [a, b] of [[5, 5], [27, 5], [5, 27], [27, 27]] as const) { g.beginPath(); g.arc(a, b, 1.4, 0, 7); g.fill(); } });
    else if (char === 'x') cached(c, 'kov-stena', px, py, TILE, TILE, (g) => { const f = g.createLinearGradient(0, 0, TILE, TILE); f.addColorStop(0, '#566073'); f.addColorStop(1, '#2A313E'); g.fillStyle = f; g.fillRect(0, 0, TILE, TILE); g.save(); g.beginPath(); g.rect(4, 4, TILE - 8, TILE - 8); g.clip(); g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 4; for (let i = -TILE; i < TILE; i += 9) { g.beginPath(); g.moveTo(i, TILE); g.lineTo(i + TILE, 0); g.stroke(); } g.restore(); g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1; g.strokeRect(0.5, 0.5, TILE - 1, TILE - 1); g.strokeRect(4.5, 4.5, TILE - 9, TILE - 9); });
    else if (char === '^') cached(c, 'ostny', px, py, TILE, TILE, (g) => { g.fillStyle = '#7F1D1D'; g.fillRect(0, TILE - 4, TILE, 4); for (let i = 0; i < 4; i++) { const f = g.createLinearGradient(i * 8, 0, i * 8 + 8, 0); f.addColorStop(0, '#F1F5F9'); f.addColorStop(0.5, '#A9B4C4'); f.addColorStop(1, '#4C586A'); g.fillStyle = f; g.beginPath(); g.moveTo(i * 8, TILE - 3); g.lineTo(i * 8 + 4, TILE * 0.4); g.lineTo(i * 8 + 8, TILE - 3); g.fill(); g.fillStyle = '#EF4444'; g.beginPath(); g.moveTo(i * 8 + 2.7, TILE * 0.6); g.lineTo(i * 8 + 4, TILE * 0.4); g.lineTo(i * 8 + 5.3, TILE * 0.6); g.fill(); } });
  }
}

let layer: { w: number; h: number; layer: Layer } | null = null;

export interface WorldExtra {
  /** Poloha kuličky pro tento snímek. */
  ball?: { x: number; y: number };
  /** Stopa za kuličkou a dráha minulého pokusu. */
  trail?: readonly { x: number; y: number }[];
  last?: readonly { x: number; y: number }[];
  /** Krátká předpověď letu z druhého ústí. */
  preview?: readonly { x: number; y: number }[];
  open?: (index: number) => number;
}

/** `phase` je čas v krocích (60 za sekundu). */
export function drawWorld(c: C2D, game: PruchodyGame, phase: number, accent: string, extra: WorldExtra = {}): void {
  const s = game.state, time = phase / 60, w = s.width * TILE, h = s.height * TILE;
  if (!layer || layer.w !== w || layer.h !== h) layer = { w, h, layer: createLayer(w, h) };
  layer.layer.draw(c, s.rows.join('|'), (g) => paintWorld(g, game));

  // Cíl: přistávací pole s prstenci.
  const { x: gx, y: gy } = s.goal, glow = c.createRadialGradient(gx, gy, 0, gx, gy, TILE * 1.1); glow.addColorStop(0, 'rgba(74,222,128,0.5)'); glow.addColorStop(1, 'rgba(74,222,128,0)'); c.fillStyle = glow; c.fillRect(gx - TILE * 1.1, gy - TILE * 1.1, TILE * 2.2, TILE * 2.2);
  for (let i = 0; i < 2; i++) { const p = (time * 0.6 + i / 2) % 1; c.strokeStyle = withAlpha('#86EFAC', 1 - p); c.lineWidth = 2; c.beginPath(); c.arc(gx, gy, TILE * 0.5 * (1 - p) + 3, 0, 7); c.stroke(); }
  c.strokeStyle = '#4ADE80'; c.lineWidth = 3; c.beginPath(); c.arc(gx, gy, TILE * 0.42, 0, 7); c.stroke();

  s.portals.forEach((portal, i) => { if (portal) drawPortal(c, portal, PORTAL_COLORS[i]!, s.portals[1 - i] ? PORTAL_COLORS[1 - i]! : null, time, extra.open?.(i) ?? 1); });

  const dots = (list: readonly { x: number; y: number }[], color: string, r: number, every: number): void => { c.fillStyle = color; for (let i = 0; i < list.length; i += every) { c.beginPath(); c.arc(list[i]!.x, list[i]!.y, r, 0, 7); c.fill(); } };
  if (extra.last && !s.released) dots(extra.last, 'rgba(226,232,240,0.3)', 1.7, 3);
  if (extra.preview && !s.released) extra.preview.forEach((p, i, all) => { if (i % 2 === 0) { c.fillStyle = withAlpha(accent, 0.9 * (1 - i / all.length)); c.beginPath(); c.arc(p.x, p.y, 2.4, 0, 7); c.fill(); } });

  // Kulička; dokud stojí, drží ji svorka s prstencem startu.
  const { x, y } = extra.ball ?? s.ball;
  if (!s.released) { c.fillStyle = '#64748B'; c.fillRect(s.start.x - 2, s.start.y - TILE / 2, 4, TILE / 2 - BALL_R); c.fillRect(s.start.x - BALL_R - 2, s.start.y - BALL_R - 3, BALL_R * 2 + 4, 4); c.strokeStyle = withAlpha(accent, 0.55 + 0.3 * Math.sin(time * 4)); c.setLineDash([4, 4]); c.lineDashOffset = -time * 12; c.lineWidth = 2; c.beginPath(); c.arc(s.start.x, s.start.y, BALL_R + 6, 0, 7); c.stroke(); c.setLineDash([]); }
  extra.trail?.forEach((p, i, all) => { const k = (i + 1) / all.length; c.fillStyle = withAlpha(accent, 0.3 * k); c.beginPath(); c.arc(p.x, p.y, BALL_R * k * 0.9, 0, 7); c.fill(); });
  c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.arc(x + 4, y + 6, BALL_R, 0, 7); c.fill();
  orb(c, x, y, BALL_R, '#D8E0EB', 0.3); c.save(); c.translate(x, y); c.rotate(x / BALL_R); c.strokeStyle = accent; c.lineWidth = 2.2; c.beginPath(); c.arc(0, 0, BALL_R * 0.62, 0.3, 2.2); c.stroke(); c.beginPath(); c.arc(0, 0, BALL_R * 0.62, 3.44, 5.34); c.stroke(); c.restore();
}

/**
 * Položení prstem. Zeď má na telefonu kolem dvaceti pixelů, takže těsně
 * vedlejší ťuknutí se přichytí k nejbližšímu místu, kam průchod jde.
 */
export function placeByFinger(game: PruchodyGame, index: 0 | 1, x: number, y: number): boolean {
  if (game.place(index, x, y)) return true;
  for (const r of [10, 20]) {
    for (const [dx, dy] of [[0, r], [0, -r], [r, 0], [-r, 0]] as const) {
      if (game.place(index, x + dx, y + dy)) return true;
    }
  }
  return false;
}
