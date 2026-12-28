/**
 * Společná grafická sada pro 2D hry: předkreslené vrstvy, tělesa s objemem,
 * pozadí s hloubkou a dojíždění animací.
 *
 * Světlo jde ve všech hrách zleva shora, stín padá doprava dolů. Co se
 * mezi snímky nemění, kreslí se jednou do pomocného plátna.
 */

import { shade, withAlpha } from './draw.js';

type C2D = CanvasRenderingContext2D;

const SCALE = 2;
const MAX_CACHED = 220;
const cache = new Map<string, HTMLCanvasElement>();

function canvas(w: number, h: number, scale: number): [HTMLCanvasElement, C2D] {
  const el = document.createElement('canvas');
  el.width = Math.max(1, Math.ceil(w * scale));
  el.height = Math.max(1, Math.ceil(h * scale));
  const g = el.getContext('2d')!;
  g.scale(scale, scale);
  return [el, g];
}

/**
 * Nakreslí `paint` jednou a pak už jen kopíruje. Klíč musí popisovat všechno,
 * na čem obrázek závisí. `x`, `y` je počátek souřadnic kresby, `pad` okraj navíc.
 */
export function cached(
  c: C2D, key: string, x: number, y: number, w: number, h: number,
  paint: (g: C2D) => void, pad = 0,
): void {
  const full = `${key}|${Math.round(w * 4)}|${Math.round(h * 4)}`;
  let image = cache.get(full);
  if (!image) {
    if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value!);
    const [el, g] = canvas(w + pad * 2, h + pad * 2, SCALE);
    g.translate(pad, pad);
    paint(g);
    image = el;
    cache.set(full, el);
  }
  c.drawImage(image, x - pad, y - pad, w + pad * 2, h + pad * 2);
}

/** Vrstva patřící jedné hře (deska, bludiště): překreslí se jen při změně klíče. */
export interface Layer {
  draw(c: C2D, key: string, paint: (g: C2D) => void, x?: number, y?: number): void;
}

export function createLayer(width: number, height: number, scale = SCALE): Layer {
  let made: [HTMLCanvasElement, C2D] | null = null;
  let last: string | null = null;
  return {
    draw(c, key, paint, x = 0, y = 0) {
      made ??= canvas(width, height, scale);
      if (key !== last) {
        last = key;
        const [el, g] = made;
        g.save();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, el.width, el.height);
        g.restore();
        g.save();
        paint(g);
        g.restore();
      }
      c.drawImage(made[0], x, y, width, height);
    },
  };
}

/** Stálá „náhoda" z celých čísel, 0..1 — textury nesmí mezi snímky blikat. */
export function grain(a: number, b = 0): number {
  let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface BackdropOptions {
  top: string;
  bottom: string;
  /** Barva měkkého světla vlevo nahoře. */
  light?: string;
  pattern?: 'zadny' | 'dlazdice' | 'mrizka' | 'tecky' | 'sum' | 'pruhy';
  cell?: number;
  vignette?: number;
}

/** Pozadí s přechodem, světlem zleva shora, jemným vzorem a ztmavením krajů. */
export function backdrop(c: C2D, w: number, h: number, o: BackdropOptions): void {
  const { top, bottom, light = '#ffffff', pattern = 'zadny', cell = 40, vignette = 0.45 } = o;
  cached(c, `poz:${top}${bottom}${light}${pattern}${cell}${vignette}`, 0, 0, w, h, (g) => {
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, top);
    base.addColorStop(1, bottom);
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    if (pattern === 'dlazdice' || pattern === 'mrizka') {
      for (let y = 0; y * cell < h; y++) {
        for (let x = 0; x * cell < w; x++) {
          if (pattern === 'dlazdice') {
            g.fillStyle = withAlpha('#ffffff', grain(x, y) * 0.035);
            g.fillRect(x * cell, y * cell, cell, cell);
          }
          g.fillStyle = withAlpha('#000000', 0.16);
          g.fillRect(x * cell, y * cell, cell, 1);
          g.fillRect(x * cell, y * cell, 1, cell);
          g.fillStyle = withAlpha('#ffffff', 0.025);
          g.fillRect(x * cell + 1, y * cell + 1, cell - 1, 1);
        }
      }
    } else if (pattern === 'tecky') {
      g.fillStyle = withAlpha('#ffffff', 0.06);
      for (let y = cell / 2; y < h; y += cell) for (let x = cell / 2; x < w; x += cell) g.fillRect(x - 1, y - 1, 2, 2);
    } else if (pattern === 'pruhy') {
      for (let y = 0; y < h; y += cell) {
        g.fillStyle = withAlpha('#ffffff', (y / cell) % 2 ? 0.03 : 0);
        g.fillRect(0, y, w, cell);
      }
    } else if (pattern === 'sum') {
      for (let i = 0; i < (w * h) / 260; i++) {
        g.fillStyle = withAlpha(grain(i, 7) > 0.5 ? '#ffffff' : '#000000', 0.05);
        g.fillRect(grain(i, 1) * w, grain(i, 2) * h, 1 + grain(i, 3) * 2, 1 + grain(i, 4) * 2);
      }
    }
    const beam = g.createRadialGradient(w * 0.25, h * 0.1, 0, w * 0.25, h * 0.1, Math.max(w, h) * 0.8);
    beam.addColorStop(0, withAlpha(light, 0.13));
    beam.addColorStop(1, withAlpha(light, 0));
    g.fillStyle = beam;
    g.fillRect(0, 0, w, h);
    if (vignette > 0) {
      const dark = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.58);
      dark.addColorStop(0, 'rgba(0,0,0,0)');
      dark.addColorStop(1, `rgba(0,0,0,${vignette})`);
      g.fillStyle = dark;
      g.fillRect(0, 0, w, h);
    }
  });
}

/** Hvězdy ve třech hloubkách; `sx`, `sy` je posun kamery. */
export function stars(c: C2D, w: number, h: number, sx = 0, sy = 0, time = 0, count = 90): void {
  c.save();
  for (let i = 0; i < count; i++) {
    const depth = 0.25 + grain(i, 3) * 0.75;
    const x = (((grain(i, 1) * w - sx * depth) % w) + w) % w;
    const y = (((grain(i, 2) * h - sy * depth) % h) + h) % h;
    const twinkle = 0.75 + 0.25 * Math.sin(time * (0.8 + grain(i, 5) * 2) + i);
    c.globalAlpha = depth * 0.75 * twinkle;
    c.fillStyle = grain(i, 4) > 0.82 ? '#BFDBFE' : grain(i, 4) < 0.1 ? '#FDE68A' : '#ffffff';
    const s = 0.7 + depth * 1.3;
    c.fillRect(x, y, s, s);
  }
  c.restore();
}

/** Hřeben kopců, stromů nebo domů v dálce; tvar se po `offset` posouvá. */
export function ridge(
  c: C2D, w: number, base: number, height: number, offset: number, color: string,
  kind: 'kopce' | 'hory' | 'stromy' | 'mesto' = 'kopce', seed = 0,
): void {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, base);
  if (kind === 'kopce') {
    for (let x = 0; x <= w + 8; x += 8) {
      const t = (x + offset) / height;
      c.lineTo(x, base - height * (0.55 + 0.28 * Math.sin(t * 0.55 + seed) + 0.17 * Math.sin(t * 1.31 + seed * 2)));
    }
  } else {
    const step = kind === 'hory' ? height * 1.1 : kind === 'stromy' ? height * 0.42 : height * 0.5;
    const first = Math.floor(offset / step) - 1;
    for (let i = first; (i - 1) * step - offset < w; i++) {
      const x = i * step - offset;
      const k = height * (0.5 + 0.5 * grain(i, seed + 11));
      if (kind === 'mesto') {
        const bw = step * (0.72 + 0.28 * grain(i, seed + 5));
        c.lineTo(x, base); c.lineTo(x, base - k); c.lineTo(x + bw, base - k); c.lineTo(x + bw, base);
      } else if (kind === 'stromy') {
        c.lineTo(x, base); c.lineTo(x + step * 0.5, base - k); c.lineTo(x + step, base);
      } else {
        c.lineTo(x, base - height * 0.18); c.lineTo(x + step * (0.35 + 0.3 * grain(i, seed)), base - k);
      }
    }
  }
  c.lineTo(w, base);
  c.closePath();
  c.fill();
}

export interface BlockOptions {
  radius?: number;
  /** Výška boku v pixelech; blok pak působí jako kvádr. */
  depth?: number;
  shadow?: boolean;
  /** Lesklý horní pruh. */
  gloss?: number;
}

/** Plastický blok — dlaždice, kámen, tlačítko. */
export function block(c: C2D, x: number, y: number, w: number, h: number, color: string, o: BlockOptions = {}): void {
  const { radius = Math.min(w, h) * 0.18, depth = 0, shadow = true, gloss = 0.3 } = o;
  cached(c, `blok:${color}:${radius}:${depth}:${shadow}:${gloss}`, x, y, w, h + depth, (g) => {
    if (shadow) {
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.5)';
      g.shadowBlur = 6 * SCALE;
      g.shadowOffsetX = 2 * SCALE;
      g.shadowOffsetY = 3 * SCALE;
      g.fillStyle = shade(color, -0.5);
      g.beginPath(); g.roundRect(0, 0, w, h + depth, radius); g.fill();
      g.restore();
    }
    if (depth > 0) {
      g.fillStyle = shade(color, -0.45);
      g.beginPath(); g.roundRect(0, depth * 0.5, w, h + depth * 0.5, radius); g.fill();
    }
    const fill = g.createLinearGradient(0, 0, w * 0.35, h);
    fill.addColorStop(0, shade(color, 0.22));
    fill.addColorStop(0.5, color);
    fill.addColorStop(1, shade(color, -0.24));
    g.fillStyle = fill;
    g.beginPath(); g.roundRect(0, 0, w, h, radius); g.fill();
    g.save();
    g.clip();
    if (gloss > 0) {
      const shine = g.createLinearGradient(0, 0, 0, h * 0.55);
      shine.addColorStop(0, withAlpha('#ffffff', gloss));
      shine.addColorStop(1, withAlpha('#ffffff', 0));
      g.fillStyle = shine;
      g.beginPath(); g.roundRect(w * 0.05, h * 0.05, w * 0.9, h * 0.42, radius * 0.8); g.fill();
    }
    g.lineWidth = 1.5;
    g.strokeStyle = withAlpha('#ffffff', 0.32);
    g.beginPath(); g.moveTo(0.5, h - radius); g.lineTo(0.5, radius); g.quadraticCurveTo(0.5, 0.5, radius, 0.5); g.lineTo(w - radius, 0.5); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.3)';
    g.beginPath(); g.moveTo(radius, h - 0.5); g.lineTo(w - radius, h - 0.5); g.quadraticCurveTo(w - 0.5, h - 0.5, w - 0.5, h - radius); g.lineTo(w - 0.5, radius); g.stroke();
    g.restore();
  }, shadow ? 12 : 1);
}

/** Zapuštěné pole — dno desky, dřez, prázdná buňka. */
export function well(c: C2D, x: number, y: number, w: number, h: number, color: string, radius = 6): void {
  cached(c, `dul:${color}:${radius}`, x, y, w, h, (g) => {
    g.fillStyle = color;
    g.beginPath(); g.roundRect(0, 0, w, h, radius); g.fill();
    g.save(); g.clip();
    g.shadowColor = 'rgba(0,0,0,0.65)';
    g.shadowBlur = 7 * SCALE; g.shadowOffsetX = 2 * SCALE; g.shadowOffsetY = 3 * SCALE;
    g.strokeStyle = shade(color, -0.4); g.lineWidth = 2;
    g.beginPath(); g.roundRect(-1, -1, w + 2, h + 2, radius); g.stroke();
    g.restore();
    g.strokeStyle = withAlpha('#ffffff', 0.07); g.lineWidth = 1;
    g.beginPath(); g.moveTo(radius, h - 0.5); g.lineTo(w - radius, h - 0.5); g.stroke();
  }, 1);
}

/** Koule s odleskem; `rim` přidá odražené světlo zespodu. */
export function orb(c: C2D, x: number, y: number, r: number, color: string, rim = 0.25): void {
  if (r <= 0) return;
  // Poloměr se zaokrouhlí, aby pulzující koule nezaplnila mezipaměť.
  const q = Math.max(1, Math.round(r));
  const d = q * 2;
  c.save();
  c.translate(x - r, y - r);
  c.scale(r / q, r / q);
  cached(c, `koule:${color}:${rim}`, 0, 0, d, d, (g) => {
    const f = g.createRadialGradient(q * 0.62, q * 0.55, q * 0.05, q, q, q);
    f.addColorStop(0, shade(color, 0.55));
    f.addColorStop(0.35, color);
    f.addColorStop(0.82, shade(color, -0.42));
    f.addColorStop(1, shade(color, -0.42 + rim));
    g.fillStyle = f;
    g.beginPath(); g.arc(q, q, q, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath(); g.ellipse(q * 0.62, q * 0.5, q * 0.2, q * 0.12, -0.6, 0, Math.PI * 2); g.fill();
  }, 1);
  c.restore();
}

/** Stín na zemi pod předmětem; `lift` je výška nad zemí (0 = stojí, 1 = vysoko). */
export function groundShadow(c: C2D, x: number, y: number, rx: number, ry: number, lift = 0, strength = 0.45): void {
  const k = Math.max(0, 1 - lift * 0.7);
  if (k <= 0) return;
  c.save();
  c.globalAlpha *= strength * k;
  c.translate(x + lift * rx * 0.3, y);
  const s = 1 + lift * 0.35;
  cached(c, 'zem-stin', -rx * s, -ry * s, rx * s * 2, ry * s * 2, (g) => {
    const w = rx * s, h = ry * s;
    g.translate(w, h); g.scale(1, h / w);
    const f = g.createRadialGradient(0, 0, 0, 0, 0, w);
    f.addColorStop(0, 'rgba(0,0,0,1)'); f.addColorStop(0.55, 'rgba(0,0,0,0.65)'); f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f; g.beginPath(); g.arc(0, 0, w, 0, Math.PI * 2); g.fill();
  });
  c.restore();
}

/** Deska stolní hry s rámem; vnitřek si dokreslí volající. */
export function boardFrame(c: C2D, x: number, y: number, w: number, h: number, frame = 14, wood = '#7A4F2E'): void {
  cached(c, `ram:${wood}:${frame}`, x - frame, y - frame, w + frame * 2, h + frame * 2, (g) => {
    const W = w + frame * 2, H = h + frame * 2;
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 18 * SCALE; g.shadowOffsetX = 5 * SCALE; g.shadowOffsetY = 9 * SCALE;
    g.fillStyle = shade(wood, -0.3);
    g.beginPath(); g.roundRect(0, 0, W, H, frame * 0.7); g.fill();
    g.restore();
    const f = g.createLinearGradient(0, 0, W, H);
    f.addColorStop(0, shade(wood, 0.18)); f.addColorStop(0.5, wood); f.addColorStop(1, shade(wood, -0.32));
    g.fillStyle = f;
    g.beginPath(); g.roundRect(0, 0, W, H, frame * 0.7); g.fill();
    g.save(); g.clip();
    for (let i = 0; i < H / 3; i++) {
      g.strokeStyle = withAlpha(grain(i, 2) > 0.5 ? '#000000' : '#ffffff', 0.05);
      g.lineWidth = 0.6 + grain(i, 3);
      const yy = i * 3 + grain(i, 1) * 3;
      g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(W * 0.3, yy + 3 * grain(i, 4), W * 0.6, yy - 3 * grain(i, 5), W, yy); g.stroke();
    }
    g.restore();
    g.strokeStyle = withAlpha('#ffffff', 0.2); g.lineWidth = 1;
    g.beginPath(); g.roundRect(0.5, 0.5, W - 1, H - 1, frame * 0.7); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2;
    g.strokeRect(frame - 1, frame - 1, w + 2, h + 2);
  }, 36);
}

/** Hrací kámen (dáma, mlýn, reversi) s hranou a soustředným vroubkem. */
export function stone(c: C2D, x: number, y: number, r: number, color: string, thickness = r * 0.24): void {
  cached(c, `kamen:${color}:${Math.round(thickness)}`, x - r, y - r - thickness, r * 2, r * 2 + thickness, (g) => {
    g.save();
    g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 5 * SCALE; g.shadowOffsetX = 2 * SCALE; g.shadowOffsetY = 3 * SCALE;
    g.fillStyle = shade(color, -0.45);
    g.beginPath(); g.arc(r, r + thickness, r - 0.5, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillRect(0.5, r, r * 2 - 1, thickness);
    const f = g.createLinearGradient(r * 0.3, 0, r * 1.7, r * 2);
    f.addColorStop(0, shade(color, 0.3)); f.addColorStop(0.5, color); f.addColorStop(1, shade(color, -0.25));
    g.fillStyle = f;
    g.beginPath(); g.arc(r, r, r - 0.5, 0, Math.PI * 2); g.fill();
    for (const k of [0.74, 0.5]) {
      g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1.2;
      g.beginPath(); g.arc(r, r, r * k, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.22)';
      g.beginPath(); g.arc(r + 0.8, r + 0.8, r * k, 0, Math.PI * 2); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(r, r, r - 1.4, Math.PI * 0.95, Math.PI * 1.65); g.stroke();
  }, 12);
}

/** Cedule přes hru: výsledek kola, vynechaný tah. `k` je zvětšení z animace. */
export function banner(c: C2D, x: number, y: number, text: string, sub: string, k: number, color: string): void {
  if (k <= 0) return;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '500 15px Inter, system-ui, sans-serif';
  const small = sub ? c.measureText(sub).width : 0;
  c.font = '800 26px Inter, system-ui, sans-serif';
  const w = Math.max(c.measureText(text).width, small) + 56, h = sub ? 84 : 58;
  c.fillStyle = 'rgba(10,16,26,0.88)';
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 16); c.fill();
  c.strokeStyle = color; c.lineWidth = 2; c.stroke();
  c.fillStyle = color;
  c.fillText(text, 0, sub ? -12 : 1);
  if (sub) { c.fillStyle = '#E4EAF4'; c.font = '500 15px Inter, system-ui, sans-serif'; c.fillText(sub, 0, 19); }
  c.restore();
}

/**
 * Dojíždění hodnot k cíli podle klíče — kámen k novému poli, číslo ke skóre.
 * Patří jen do vykreslení; logika drží skutečný stav.
 */
export interface Motion {
  /** Vrátí hodnotu blížící se k `target`; první volání skočí rovnou na cíl (nebo na `from`). */
  to(key: string, target: number, rate?: number, from?: number): number;
  /** Nastaví hodnotu bez animace. */
  set(key: string, value: number): void;
  /** Spustí časovanou animaci; `t(key)` pak jde od 0 do 1. */
  play(key: string, seconds: number, delay?: number): void;
  /** Průběh animace 0..1; bez spuštění vrací 1. */
  t(key: string): number;
  /** Právě běží. */
  running(key: string): boolean;
  /** Jednou za snímek, na začátku `draw`. */
  tick(dt: number): void;
  clear(): void;
}

export function createMotion(reduced = false): Motion {
  const values = new Map<string, { v: number; seen: number }>();
  const plays = new Map<string, { at: number; len: number }>();
  let step = 0;
  let frame = 0;
  return {
    to(key, target, rate = 14, from) {
      let item = values.get(key);
      if (!item) { item = { v: reduced ? target : from ?? target, seen: frame }; values.set(key, item); }
      item.seen = frame;
      item.v = reduced ? target : item.v + (target - item.v) * (1 - Math.exp(-rate * step));
      if (Math.abs(target - item.v) < 0.001) item.v = target;
      return item.v;
    },
    set(key, value) { values.set(key, { v: value, seen: frame }); },
    play(key, seconds, delay = 0) { if (!reduced) plays.set(key, { at: -delay, len: seconds }); },
    t(key) {
      const p = plays.get(key);
      return p ? Math.max(0, Math.min(1, p.at / p.len)) : 1;
    },
    running: (key) => plays.has(key),
    tick(dt) {
      step = dt;
      frame++;
      for (const [key, p] of plays) { p.at += dt; if (p.at >= p.len) plays.delete(key); }
      // Hodnoty, na které se dlouho nikdo nezeptal, patří předmětům, co už zmizely.
      if (frame % 240 === 0) for (const [key, item] of values) if (frame - item.seen > 240) values.delete(key);
    },
    clear() { values.clear(); plays.clear(); },
  };
}

/** Průběhy animací 0..1 → 0..1. */
export const ease = {
  out: (t: number): number => 1 - (1 - t) ** 3,
  inOut: (t: number): number => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  /** Přejede cíl a vrátí se. */
  back: (t: number): number => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
  /** Dopad s odskokem. */
  bounce: (t: number): number => {
    if (t < 1 / 2.75) return 7.5625 * t * t;
    if (t < 2 / 2.75) return 7.5625 * (t - 1.5 / 2.75) ** 2 + 0.75;
    if (t < 2.5 / 2.75) return 7.5625 * (t - 2.25 / 2.75) ** 2 + 0.9375;
    return 7.5625 * (t - 2.625 / 2.75) ** 2 + 0.984375;
  },
  /** 0 → 1 → 0. */
  pulse: (t: number): number => Math.sin(Math.PI * t),
};

/** Konfety při výhře; čas je v sekundách od začátku, tvar je vždy stejný. */
export function confetti(c: C2D, w: number, h: number, t: number, colors: readonly string[], count = 90): void {
  if (t < 0 || t > 3.2) return;
  c.save();
  c.globalAlpha *= Math.min(1, (3.2 - t) * 1.4);
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const vx = -side * (0.15 + grain(i, 1) * 0.75) * w * 0.62;
    const vy = -(0.75 + grain(i, 2) * 0.7) * h;
    const drag = (1 - Math.exp(-1.7 * t)) / 1.7;
    const x = (side > 0 ? w * 1.02 : -w * 0.02) + vx * drag;
    const y = h * 0.8 + vy * drag + 0.5 * h * 0.55 * t * t;
    if (y > h + 12) continue;
    c.save();
    c.translate(x + Math.sin(t * 5 + i) * 5, y);
    c.rotate(t * (3 + grain(i, 3) * 6) + i);
    c.scale(1, Math.cos(t * (6 + grain(i, 4) * 7) + i));
    c.fillStyle = colors[i % colors.length]!;
    c.fillRect(-4, -2.5, 8, 5);
    c.restore();
  }
  c.restore();
}
