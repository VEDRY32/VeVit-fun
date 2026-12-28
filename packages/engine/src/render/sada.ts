/**
 * Kreslicí sada: pozadí, desky, kameny, stíny a pohyb pro 2D hry (D-030).
 *
 * Světlo jde ve všech hrách zleva shora. Drahé věci se vykreslí jednou do
 * pomocného plátna v rozlišení displeje a pak se jen kopírují.
 */

import { shade, withAlpha } from './draw.js';
import { follow } from './interpolace.js';

type C2D = CanvasRenderingContext2D;

// --- Mezipaměť -------------------------------------------------------------

/** Strop pro všechny uložené obrázky dohromady (4 B na pixel, tedy asi 64 MB). */
const MAX_PIXELS = 16_000_000;
const store = new Map<string, HTMLCanvasElement>();
let pixels = 0;

/** Rozlišení podle aktuálního zvětšení; po půlkách, ať animace měřítka nezaplní paměť. */
function density(c: C2D): number {
  const m = c.getTransform();
  return Math.min(3, Math.max(0.5, Math.ceil(Math.hypot(m.a, m.b) * 2 - 0.01) / 2));
}

function canvasOf(w: number, h: number, k: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * k));
  canvas.height = Math.max(1, Math.ceil(h * k));
  return canvas;
}

/**
 * Nakreslí `paint` jednou a pak ho jen kopíruje na `x, y`. Uvnitř se kreslí od
 * nuly a co přesáhne `w × h` o víc než `pad`, ořízne se. Klíč musí popsat
 * všechno, na čem obrázek závisí; rozměry a rozlišení se přidají samy.
 */
export function cached(c: C2D, key: string, x: number, y: number, w: number, h: number, paint: (g: C2D) => void, pad = 0): void {
  if (!(w > 0) || !(h > 0)) return;
  const k = density(c);
  const id = `${key}|${w.toFixed(1)}|${h.toFixed(1)}|${pad}|${k}`;
  let image = store.get(id);
  if (image) {
    // Přesun na konec: vyhazuje se to, co se nejdéle nepoužilo.
    store.delete(id);
  } else {
    image = canvasOf(w + pad * 2, h + pad * 2, k);
    const g = image.getContext('2d')!;
    g.scale(k, k);
    g.translate(pad, pad);
    paint(g);
    pixels += image.width * image.height;
    for (const [old, canvas] of store) {
      if (pixels <= MAX_PIXELS) break;
      pixels -= canvas.width * canvas.height;
      store.delete(old);
    }
  }
  store.set(id, image);
  c.drawImage(image, x - pad, y - pad, image.width / k, image.height / k);
}

/** Vrstva přes celou hru, která se překreslí, jen když se změní klíč. */
export interface Layer {
  draw(c: C2D, key: string, paint: (g: C2D) => void, x?: number, y?: number): void;
}

export function createLayer(w: number, h: number): Layer {
  let canvas: HTMLCanvasElement | null = null;
  let last = '';
  return {
    draw(c, key, paint, x = 0, y = 0) {
      const k = density(c);
      const id = `${k}|${key}`;
      if (!canvas || id !== last) {
        // Nová velikost plátno i vymaže.
        canvas ??= canvasOf(w, h, k);
        canvas.width = Math.ceil(w * k);
        canvas.height = Math.ceil(h * k);
        const g = canvas.getContext('2d')!;
        g.scale(k, k);
        paint(g);
        last = id;
      }
      c.drawImage(canvas, x, y, canvas.width / k, canvas.height / k);
    },
  };
}

// --- Povrchy ---------------------------------------------------------------

/** Stálá „náhoda" 0..1 podle dvou čísel: zrno dřeva, odstín dlaždice. */
export function grain(x: number, y: number): number {
  let h = Math.imul(Math.round(x * 64) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(Math.round(y * 64) + 0x3c6ef372, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

export interface BackdropOptions {
  top: string;
  bottom: string;
  /** Barva světla zleva shora. */
  light: string;
  pattern?: 'zadny' | 'sum' | 'tecky' | 'mrizka' | 'dlazdice';
  /** Rozteč vzoru. */
  cell?: number;
  /** Ztmavení okrajů 0..1. */
  vignette?: number;
}

export function backdrop(c: C2D, w: number, h: number, o: BackdropOptions): void {
  const { top, bottom, light, pattern = 'zadny', cell = 32, vignette = 0.4 } = o;
  cached(c, `pozadi:${top}${bottom}${light}${pattern}${cell}:${vignette}`, 0, 0, w, h, (g) => {
    const base = g.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, top);
    base.addColorStop(1, bottom);
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);

    if (pattern === 'sum') {
      const n = Math.min(2600, Math.round((w * h) / 160));
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? 'rgba(255,255,255,0.028)' : 'rgba(0,0,0,0.11)';
        g.fillRect(grain(i, 1) * w, grain(i, 2) * h, 1 + grain(i, 3) * 1.6, 1 + grain(i, 4) * 1.6);
      }
    } else if (pattern === 'tecky') {
      g.fillStyle = withAlpha(light, 0.07);
      for (let y = cell / 2; y < h; y += cell) {
        for (let x = cell / 2; x < w; x += cell) { g.beginPath(); g.arc(x, y, 1.4, 0, Math.PI * 2); g.fill(); }
      }
    } else if (pattern === 'mrizka') {
      g.fillStyle = withAlpha(light, 0.05);
      for (let x = 0; x < w; x += cell) g.fillRect(x, 0, 1, h);
      for (let y = 0; y < h; y += cell) g.fillRect(0, y, w, 1);
    } else if (pattern === 'dlazdice') {
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          g.fillStyle = grain(x, y) > 0.5 ? withAlpha(light, 0.02 + grain(y, x) * 0.03) : `rgba(0,0,0,${0.04 + grain(y, x) * 0.05})`;
          g.fillRect(x, y, cell, cell);
          g.fillStyle = 'rgba(0,0,0,0.28)';
          g.fillRect(x, y, cell, 1.5); g.fillRect(x, y, 1.5, cell);
          g.fillStyle = withAlpha(light, 0.07);
          g.fillRect(x + 1.5, y + 1.5, cell - 1.5, 1); g.fillRect(x + 1.5, y + 1.5, 1, cell - 1.5);
        }
      }
    }

    const far = Math.hypot(w, h);
    const lamp = g.createRadialGradient(w * 0.3, -h * 0.05, 0, w * 0.3, -h * 0.05, far * 0.75);
    lamp.addColorStop(0, withAlpha(light, 0.2));
    lamp.addColorStop(1, withAlpha(light, 0));
    g.fillStyle = lamp;
    g.fillRect(0, 0, w, h);

    if (vignette > 0) {
      const edge = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, far * 0.6);
      edge.addColorStop(0, 'rgba(0,0,0,0)');
      edge.addColorStop(1, `rgba(0,0,0,${vignette})`);
      g.fillStyle = edge;
      g.fillRect(0, 0, w, h);
    }
  });
}

/**
 * Obrys krajiny od `base` nahoru, vyplněný dolů k `base`.
 * `offset` posune tvar do strany, `seed` ho změní.
 */
export function ridge(
  c: C2D, w: number, base: number, height: number, offset: number, color: string,
  kind: 'kopce' | 'hory' | 'stromy', seed: number,
): void {
  const wave = (x: number): number => {
    const u = (x + offset) / 100 + seed * 7.3;
    return 0.5 + 0.26 * Math.sin(u * 1.1) + 0.16 * Math.sin(u * 2.3 + seed) + 0.08 * Math.sin(u * 4.7 + seed * 2);
  };
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, base);
  if (kind === 'hory') {
    const step = 46;
    const first = Math.floor(offset / step) - 1;
    for (let i = first; (i - 1) * step - offset <= w + step; i++) {
      const x = i * step - offset + (grain(i, seed) - 0.5) * step * 0.5;
      // Štít a sedlo se střídají, jinak by z hor byla pila.
      const k = i % 2 === 0 ? 0.6 + grain(i, seed + 1) * 0.4 : 0.18 + grain(i, seed + 2) * 0.34;
      c.lineTo(x, base - height * k);
    }
  } else {
    for (let x = 0; x <= w + 6; x += 6) c.lineTo(x, base - height * wave(x) * (kind === 'stromy' ? 0.62 : 1));
  }
  c.lineTo(w, base);
  c.closePath();
  c.fill();
  if (kind !== 'stromy') return;
  // Koruny stromů po hřebeni.
  const step = 17;
  for (let i = Math.floor(offset / step) - 1; i * step - offset <= w + step; i++) {
    const x = i * step - offset + grain(i, seed) * 9;
    const y = base - height * wave(x) * 0.62;
    const r = height * (0.1 + grain(i, seed + 3) * 0.09) + 4;
    c.beginPath();
    if (grain(i, seed + 5) > 0.45) {
      c.moveTo(x - r * 0.8, y + r); c.lineTo(x, y - r * 2.1); c.lineTo(x + r * 0.8, y + r);
    } else {
      c.arc(x, y - r * 0.4, r, 0, Math.PI * 2);
    }
    c.fill();
  }
}

/** Měkký stín na zemi, `rx` a `ry` jsou poloměry. S výškou `lift` 0..1 slábne a šíří se. */
export function groundShadow(c: C2D, x: number, y: number, rx: number, ry: number, lift = 0, strength = 0.5): void {
  const up = Math.max(0, Math.min(1, lift));
  const alpha = strength * (1 - up * 0.55);
  if (rx <= 0 || ry <= 0 || alpha <= 0) return;
  const k = 1.2 + up * 0.35;
  c.save();
  c.globalAlpha *= Math.min(1, alpha);
  c.translate(x, y);
  c.scale((rx * k) / 32, (ry * k) / 32);
  c.translate(-32, -32);
  // Rozmazaná skvrna: vždy stejný obrázek, mění se jen její rozměr.
  spot ??= (() => {
    const image = canvasOf(64, 64, 1);
    const g = image.getContext('2d')!;
    const f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    f.addColorStop(0, 'rgba(0,0,0,1)');
    f.addColorStop(0.55, 'rgba(0,0,0,0.72)');
    f.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = f;
    g.fillRect(0, 0, 64, 64);
    return image;
  })();
  c.drawImage(spot, 0, 0);
  c.restore();
}
let spot: HTMLCanvasElement | undefined;

/** Rám herní desky; `w × h` je vnitřek, `t` šířka lišty kolem něj. */
export function boardFrame(c: C2D, x: number, y: number, w: number, h: number, t: number, color: string): void {
  const pad = t + 22;
  cached(c, `ram:${t}:${color}`, x - pad, y - pad, w + pad * 2, h + pad * 2, (g) => {
    g.translate(pad, pad);
    const outer = (grow: number): void => g.roundRect(-t - grow, -t - grow, w + (t + grow) * 2, h + (t + grow) * 2, t * 0.7 + grow);
    for (let i = 5; i >= 1; i--) {
      g.fillStyle = 'rgba(0,0,0,0.09)';
      g.save(); g.translate(4, 7); g.beginPath(); outer(i * 2); g.fill(); g.restore();
    }
    const face = g.createLinearGradient(-t, -t, w + t, h + t);
    face.addColorStop(0, shade(color, 0.2));
    face.addColorStop(0.5, color);
    face.addColorStop(1, shade(color, -0.25));
    g.fillStyle = face;
    g.beginPath(); outer(0); g.fill();
    // Léta po délce lišt.
    g.save();
    g.beginPath(); outer(0); g.clip();
    for (let i = 0; i < t * 1.4; i++) {
      g.strokeStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.07)';
      g.lineWidth = 1;
      const d = grain(i, 1) * t;
      g.strokeRect(-d, -d, w + d * 2, h + d * 2);
    }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.2)';
    g.lineWidth = 1.2;
    g.beginPath(); outer(-0.8); g.stroke();
    // Vnitřní hrana: deska leží níž než rám.
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 2;
    g.strokeRect(-1, -1, w + 2, h + 2);
  });
}

export interface BlockOptions {
  radius?: number;
  /** Výška boční hrany; počítá se do `h`. */
  depth?: number;
  shadow?: boolean;
  /** Síla odlesku na horní polovině 0..1. */
  gloss?: number;
}

/** Vystouplý kvádr: tlačítko, dlaždice, panel. */
export function block(c: C2D, x: number, y: number, w: number, h: number, color: string, o: BlockOptions = {}): void {
  const { radius = 8, depth = 4, shadow = true, gloss = 0.14 } = o;
  const top = Math.max(1, h - depth);
  const r = Math.max(0, Math.min(radius, w / 2, top / 2));
  if (shadow) {
    c.fillStyle = 'rgba(0,0,0,0.16)';
    for (const q of [2.5, 0]) { c.beginPath(); c.roundRect(x + 2 - q, y + 4 - q, w + q * 2, h + q * 2, r + q); c.fill(); }
  }
  c.fillStyle = shade(color, -0.42);
  c.beginPath(); c.roundRect(x, y + depth, w, top, r); c.fill();
  const face = c.createLinearGradient(0, y, 0, y + top);
  face.addColorStop(0, shade(color, 0.12));
  face.addColorStop(1, shade(color, -0.08));
  c.fillStyle = face;
  c.beginPath(); c.roundRect(x, y, w, top, r); c.fill();
  if (gloss > 0) {
    c.fillStyle = `rgba(255,255,255,${gloss * 0.5})`;
    c.beginPath(); c.roundRect(x + 2, y + 1.5, Math.max(1, w - 4), top * 0.42, Math.max(0, r - 1)); c.fill();
  }
  c.strokeStyle = 'rgba(255,255,255,0.14)';
  c.lineWidth = 1;
  c.beginPath(); c.roundRect(x + 0.5, y + 0.5, Math.max(1, w - 1), Math.max(1, top - 1), r); c.stroke();
}

/** Zapuštěné políčko: tmavší nahoře vlevo, světlá spodní hrana. */
export function well(c: C2D, x: number, y: number, w: number, h: number, color: string, radius = 5): void {
  if (w <= 0 || h <= 0) return;
  const r = Math.min(radius, w / 2, h / 2);
  c.fillStyle = 'rgba(255,255,255,0.07)';
  c.beginPath(); c.roundRect(x, y + 1, w, h, r); c.fill();
  c.fillStyle = shade(color, -0.4);
  c.beginPath(); c.roundRect(x, y, w, h, r); c.fill();
  const edge = Math.min(2.5, h * 0.12);
  const face = c.createLinearGradient(0, y, 0, y + h);
  face.addColorStop(0, shade(color, -0.12));
  face.addColorStop(1, shade(color, 0.05));
  c.fillStyle = face;
  c.beginPath(); c.roundRect(x + edge * 0.6, y + edge, w - edge * 0.6, h - edge, r); c.fill();
}

/** Koule se světlem zleva shora; `shine` je síla odlesku. */
export function orb(c: C2D, x: number, y: number, r: number, color: string, shine = 0.5): void {
  if (r <= 0) return;
  const f = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  f.addColorStop(0, shade(color, 0.42));
  f.addColorStop(0.45, color);
  f.addColorStop(1, shade(color, -0.42));
  c.fillStyle = f;
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
  if (shine <= 0) return;
  c.fillStyle = `rgba(255,255,255,${Math.min(1, shine)})`;
  c.beginPath(); c.ellipse(x - r * 0.36, y - r * 0.45, r * 0.24, r * 0.15, -0.7, 0, Math.PI * 2); c.fill();
}

/** Hrací kámen shora s hranou `thickness`, vysoustruženými kruhy a stínem na desce. */
export function stone(c: C2D, x: number, y: number, r: number, color: string, thickness = 5): void {
  cached(c, `kamen:${color}:${thickness}`, x - r, y - r, r * 2, r * 2, (g) => {
    g.translate(r, r);
    groundShadow(g, 2.5, thickness + 2.5, r, r * 0.98, 0, 0.6);
    const side = g.createLinearGradient(-r, 0, r, 0);
    side.addColorStop(0, shade(color, -0.25));
    side.addColorStop(0.35, shade(color, -0.12));
    side.addColorStop(1, shade(color, -0.55));
    g.fillStyle = side;
    g.beginPath(); g.arc(0, thickness, r, 0, Math.PI); g.lineTo(-r, 0); g.arc(0, 0, r, Math.PI, 0); g.closePath(); g.fill();
    const face = g.createRadialGradient(-r * 0.4, -r * 0.45, r * 0.1, 0, 0, r * 1.1);
    face.addColorStop(0, shade(color, 0.3));
    face.addColorStop(0.6, color);
    face.addColorStop(1, shade(color, -0.2));
    g.fillStyle = face;
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill();
    for (const k of [0.8, 0.56]) {
      g.lineWidth = Math.max(1, r * 0.05);
      g.strokeStyle = 'rgba(0,0,0,0.24)';
      g.beginPath(); g.arc(0, 0, r * k, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.2)';
      g.beginPath(); g.arc(0.6, 1, r * k, 0, Math.PI * 2); g.stroke();
    }
    g.strokeStyle = 'rgba(255,255,255,0.3)';
    g.lineWidth = 1;
    g.beginPath(); g.arc(0, 0, r - 0.6, Math.PI * 0.95, Math.PI * 1.75); g.stroke();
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

// --- Pohyb -----------------------------------------------------------------

const clamp = (t: number): number => (t < 0 ? 0 : t > 1 ? 1 : t);

/** Průběhy animací; vstup se ořízne na 0..1. */
export const ease = {
  out: (t: number): number => 1 - (1 - clamp(t)) ** 3,
  inOut: (t: number): number => { const k = clamp(t); return k * k * (3 - 2 * k); },
  /** Přejede cíl a vrátí se. */
  back: (t: number): number => { const k = clamp(t) - 1; return 1 + 2.7 * k ** 3 + 1.7 * k * k; },
  /** Dopadne a dvakrát poskočí. */
  bounce: (t: number): number => {
    const k = clamp(t);
    if (k < 1 / 2.75) return 7.5625 * k * k;
    if (k < 2 / 2.75) return 7.5625 * (k - 1.5 / 2.75) ** 2 + 0.75;
    if (k < 2.5 / 2.75) return 7.5625 * (k - 2.25 / 2.75) ** 2 + 0.9375;
    return 7.5625 * (k - 2.625 / 2.75) ** 2 + 0.984375;
  },
  /** Nahoru a zpátky: 0 → 1 → 0. */
  pulse: (t: number): number => Math.sin(clamp(t) * Math.PI),
};

/**
 * Dojíždění hodnot k cíli podle klíče — kámen k novému poli, číslo ke skóre.
 * Patří jen do vykreslení; logika drží skutečný stav.
 */
export interface Motion {
  /** Spustí jednorázovou animaci; záporné zpoždění ji rozběhne z prostředka. */
  play(key: string, seconds: number, delay?: number): void;
  /** Průběh animace 0..1; dohraná nebo nikdy nespuštěná vrací 1. */
  t(key: string): number;
  /** Běží, nebo čeká na zpožděný start. */
  running(key: string): boolean;
  /** Hodnota dojíždějící k cíli; poprvé začne na `from`, jinak rovnou v cíli. */
  to(key: string, target: number, rate: number, from?: number): number;
  /** Nastaví dojíždějící hodnotu hned. */
  set(key: string, value: number): void;
  tick(dt: number): void;
  clear(): void;
}

export function createMotion(reduced = false): Motion {
  const plays = new Map<string, { at: number; seconds: number }>();
  const values = new Map<string, { value: number; target: number; rate: number }>();
  return {
    play(key, seconds, delay = 0) {
      if (!reduced) plays.set(key, { at: 0 - delay, seconds });
    },
    t(key) {
      const p = plays.get(key);
      return p ? clamp(p.at / p.seconds) : 1;
    },
    running: (key) => plays.has(key),
    to(key, target, rate, from = target) {
      if (reduced) return target;
      let v = values.get(key);
      if (!v) values.set(key, v = { value: from, target, rate });
      v.target = target;
      v.rate = rate;
      return v.value;
    },
    set(key, value) {
      values.set(key, { value, target: value, rate: values.get(key)?.rate ?? 0 });
    },
    tick(dt) {
      for (const [key, p] of plays) {
        p.at += dt;
        if (p.at >= p.seconds) plays.delete(key);
      }
      for (const v of values.values()) {
        v.value += (v.target - v.value) * follow(v.rate, dt);
        if (Math.abs(v.target - v.value) < 1e-3) v.value = v.target;
      }
    },
    clear() {
      plays.clear();
      values.clear();
    },
  };
}
