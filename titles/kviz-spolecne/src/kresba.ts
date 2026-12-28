/** Společná kresba odhadovacích her: stůl, karty, tlačítka a hláška o výpadku. */

import { block, cached, centerText, createLayer, grain, shade, withAlpha, type Layer, type Surface, type ThemeContext } from '@vevit-games/engine';
import { hit, wrapLines, type Rect } from './klient.js';

type C2D = CanvasRenderingContext2D;
export const FONT = 'Inter, system-ui, sans-serif';

/** Sdílená scéna: tmavé plátno se světlem shora. */
export function createTable(w: number, h: number, light: string): (c: C2D, background: string) => void {
  let layer: Layer | null = null;
  return (c, background) => {
    layer ??= createLayer(w, h);
    layer.draw(c, `${background}${light}`, (g) => {
      const base = g.createLinearGradient(0, 0, 0, h);
      base.addColorStop(0, shade(background, 0.12)); base.addColorStop(1, background);
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      const glow = g.createRadialGradient(w * 0.35, h * 0.1, 10, w * 0.35, h * 0.1, h * 0.75);
      glow.addColorStop(0, withAlpha(light, 0.2)); glow.addColorStop(1, withAlpha(light, 0));
      g.fillStyle = glow; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.14)'; g.fillRect(grain(i, 1) * w, grain(i, 2) * h, 2, 2); }
    });
  };
}

export interface PlateOptions { lift?: number; border?: string; glow?: number; radius?: number }
/** Karta s hranou a stínem, který se s výškou vzdaluje. */
export function drawPlate(c: C2D, r: Rect, color: string, o: PlateOptions = {}): void {
  const { lift = 4, radius = 14, glow = 0 } = o;
  c.fillStyle = `rgba(0,0,0,${0.42 - Math.min(0.2, lift * 0.012)})`;
  for (const q of [0, 3]) { c.beginPath(); c.roundRect(r.x + lift * 0.7 - q, r.y + lift * 1.1 - q + 2, r.w + q * 2, r.h + q * 2, radius + q); c.fill(); }
  if (o.border && glow > 0) for (const q of [10, 6, 3]) { c.fillStyle = withAlpha(o.border, 0.12 * glow); c.beginPath(); c.roundRect(r.x - q, r.y - q, r.w + q * 2, r.h + q * 2, radius + q); c.fill(); }
  const g = c.createLinearGradient(0, r.y, 0, r.y + r.h);
  g.addColorStop(0, shade(color, 0.13)); g.addColorStop(1, shade(color, -0.06));
  c.fillStyle = shade(color, -0.35); c.beginPath(); c.roundRect(r.x, r.y + 3, r.w, r.h, radius); c.fill();
  c.fillStyle = g; c.beginPath(); c.roundRect(r.x, r.y, r.w, r.h, radius); c.fill();
  c.strokeStyle = o.border ?? 'rgba(255,255,255,0.12)'; c.lineWidth = o.border ? 3 : 1.5; c.beginPath(); c.roundRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, radius - 1); c.stroke();
}

export interface Pointer { x: number; y: number; down: boolean; destroy(): void }
/** Hlídá, nad čím ukazatel je, aby se tlačítka uměla zamáčknout. */
export function watchPointer(surface: Surface): Pointer {
  const canvas = surface.canvas;
  const move = (e: PointerEvent): void => { const p = surface.toLogical(e.clientX, e.clientY); out.x = p.x; out.y = p.y; };
  const press = (e: PointerEvent): void => { move(e); out.down = true; };
  const free = (e: PointerEvent): void => { out.down = false; if (e.pointerType !== 'mouse') { out.x = -1; out.y = -1; } };
  const out: Pointer = {
    x: -1, y: -1, down: false,
    destroy() {
      canvas.removeEventListener('pointermove', move); canvas.removeEventListener('pointerdown', press);
      window.removeEventListener('pointerup', free); window.removeEventListener('pointercancel', free);
    },
  };
  canvas.addEventListener('pointermove', move); canvas.addEventListener('pointerdown', press);
  window.addEventListener('pointerup', free); window.addEventListener('pointercancel', free);
  return out;
}

export interface ButtonLook { theme: ThemeContext; pointer: Pointer; primary?: boolean; enabled?: boolean; size?: number }
export function drawPush(c: C2D, r: Rect, label: string, o: ButtonLook): void {
  const { theme, pointer, primary = false, enabled = true, size = 18 } = o;
  const over = enabled && hit(r, pointer.x, pointer.y), down = over && pointer.down;
  const base = primary && enabled ? theme.accent : theme.surface, color = shade(base, over && !down ? 0.12 : 0), depth = 4, y = r.y + (down ? 3 : 0);
  c.globalAlpha = enabled ? 1 : 0.55;
  if (!down) { c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.roundRect(r.x + 2, r.y + 5, r.w, r.h, 11); c.fill(); }
  cached(c, `push:${r.w}:${r.h}:${color}:${down}`, r.x, y, r.w, r.h, (g) => block(g, 0, 0, r.w, r.h - (down ? 3 : 0), color, { radius: 11, depth: down ? 1 : depth, shadow: false }));
  centerText(c, label, r.x + r.w / 2, y + (r.h - depth) / 2 + 1, `700 ${size}px ${FONT}`, primary && enabled ? '#07110D' : enabled ? theme.text : theme.textMuted);
  c.globalAlpha = 1;
}

/** Točící se kolečko, když se čeká na server. */
export function drawWait(c: C2D, x: number, y: number, time: number, theme: ThemeContext, text = 'Načítám…'): void {
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + (theme.reducedMotion ? 0 : time * 4); c.fillStyle = withAlpha(theme.accent, 0.15 + (i / 10) * 0.85); c.beginPath(); c.arc(x + Math.cos(a) * 22, y + Math.sin(a) * 22, 3.6, 0, 7); c.fill(); }
  centerText(c, text, x, y + 52, `600 17px ${FONT}`, theme.textMuted);
}

export interface Fault { message: string; note: string; again: () => void }
export const faultButton = (w: number, h: number): Rect => ({ x: w / 2 - 105, y: h / 2 + 46, w: 210, h: 52 });

/** Hláška o výpadku přes ztmavenou hru; postup pod ní zůstává vidět. */
export function drawFault(c: C2D, w: number, h: number, fault: Fault, k: number, look: Omit<ButtonLook, 'primary'>): void {
  c.fillStyle = `rgba(4,6,10,${0.72 * k})`; c.fillRect(0, 0, w, h);
  c.save(); c.globalAlpha = Math.min(1, k); c.translate(0, (1 - k) * 24);
  drawPlate(c, { x: 40, y: h / 2 - 120, w: w - 80, h: 240 }, look.theme.surface, { lift: 10, border: '#F59E0B', glow: 0.6 });
  // Přerušený kabel.
  c.strokeStyle = '#F59E0B'; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(w / 2 - 54, h / 2 - 82); c.lineTo(w / 2 - 14, h / 2 - 82); c.moveTo(w / 2 + 14, h / 2 - 82); c.lineTo(w / 2 + 54, h / 2 - 82); c.stroke();
  c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2 - 6, h / 2 - 94); c.lineTo(w / 2 - 2, h / 2 - 88); c.moveTo(w / 2 + 6, h / 2 - 70); c.lineTo(w / 2 + 2, h / 2 - 76); c.stroke();
  c.font = `700 18px ${FONT}`; const lines = wrapLines(c, fault.message, w - 130);
  lines.forEach((line, i) => centerText(c, line, w / 2, h / 2 - 44 + i * 24, `700 18px ${FONT}`, look.theme.text));
  centerText(c, fault.note, w / 2, h / 2 - 34 + lines.length * 24, `500 15px ${FONT}`, look.theme.textMuted);
  drawPush(c, faultButton(w, h), 'Zkusit znovu', { ...look, primary: true }); c.restore();
}
