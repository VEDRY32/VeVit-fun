/** Kresba hada, jídla a záhonu. Had klouže mezi políčky, pravidla dál skáčou po polích. */

import {
  herniPaleta, withAlpha, shade, orb, glow, groundShadow, grain, block, type Layer,
} from '@vevit-games/engine';
import type { Dir, Point } from '@vevit-games/rules/had';

type C2D = CanvasRenderingContext2D;

export const TRAVA = ['#1C3327', '#203A2C'] as const;

/** Záhon: šachovnice trávy se stébly, zdi jako kamenné kvádry. */
export function drawGround(layer: Layer, c: C2D, size: number, grid: number, walls: readonly Point[], tint?: readonly [string, string]): void {
  layer.draw(c, `${size}:${grid}:${walls.length}`, (g) => {
    const cell = size / grid;
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        g.fillStyle = TRAVA[(x + y) % 2]!;
        g.fillRect(x * cell, y * cell, cell + 0.5, cell + 0.5);
      }
    }
    if (tint) {
      g.fillStyle = withAlpha(tint[0], 0.06); g.fillRect(0, 0, size / 2, size);
      g.fillStyle = withAlpha(tint[1], 0.06); g.fillRect(size / 2, 0, size / 2, size);
    }
    g.lineWidth = 1.2; g.lineCap = 'round';
    for (let i = 0; i < grid * grid * 0.7; i++) {
      const x = grain(i, 1) * size, y = grain(i, 2) * size;
      g.strokeStyle = withAlpha(grain(i, 3) > 0.5 ? '#5FAE7A' : '#0D1C14', 0.22);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 2, y - 4); g.moveTo(x, y); g.lineTo(x + 2, y - 5); g.stroke();
      if (i % 23 === 0) {
        g.fillStyle = withAlpha(i % 46 ? herniPaleta.zluta : '#ffffff', 0.4);
        g.beginPath(); g.arc(x + 5, y, 1.5, 0, Math.PI * 2); g.fill();
      }
    }
    const light = g.createRadialGradient(size * 0.25, size * 0.15, 0, size / 2, size / 2, size * 0.8);
    light.addColorStop(0, 'rgba(255,244,200,0.12)'); light.addColorStop(0.55, 'rgba(0,0,0,0)'); light.addColorStop(1, 'rgba(0,0,0,0.42)');
    g.fillStyle = light; g.fillRect(0, 0, size, size);
    for (const w of walls) block(g, w.x * cell + 1, w.y * cell - 2, cell - 2, cell - 4, '#7C8497', { depth: 5, radius: 5, gloss: 0.15 });
  });
}

export function drawApple(c: C2D, x: number, y: number, r: number, color: string, time: number, golden = false): void {
  const bob = Math.sin(time * 4) * r * 0.1;
  groundShadow(c, x + r * 0.25, y + r * 0.85, r * 1.05, r * 0.42, 0.1 + bob / r);
  if (golden) glow(c, x, y, r * (3 + Math.sin(time * 6) * 0.4), herniPaleta.zluta, 0.7);
  orb(c, x, y - bob, r, color);
  c.strokeStyle = '#5B3A21'; c.lineWidth = r * 0.17; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x, y - bob - r * 0.8); c.quadraticCurveTo(x + r * 0.06, y - bob - r * 1.2, x + r * 0.28, y - bob - r * 1.35); c.stroke();
  c.fillStyle = '#6BCB77';
  c.beginPath(); c.ellipse(x - r * 0.35, y - bob - r * 1.12, r * 0.4, r * 0.19, 0.5, 0, Math.PI * 2); c.fill();
}

export function drawBonus(c: C2D, kind: 'magnet' | 'nuzky', x: number, y: number, r: number, left: number, time: number): void {
  const color = kind === 'magnet' ? herniPaleta.tyrkys : herniPaleta.ruzova;
  glow(c, x, y, r * 2.6, color, 0.45);
  orb(c, x, y, r, shade(color, -0.35));
  c.save();
  c.translate(x, y);
  c.strokeStyle = '#ffffff'; c.lineWidth = r * 0.28; c.lineCap = 'butt';
  if (kind === 'magnet') {
    c.rotate(Math.sin(time * 5) * 0.2);
    c.beginPath(); c.moveTo(-r * 0.42, r * 0.5); c.lineTo(-r * 0.42, 0); c.arc(0, 0, r * 0.42, Math.PI, 0); c.lineTo(r * 0.42, r * 0.5); c.stroke();
    c.fillStyle = herniPaleta.cervena;
    c.fillRect(-r * 0.56, r * 0.25, r * 0.28, r * 0.28); c.fillRect(r * 0.28, r * 0.25, r * 0.28, r * 0.28);
  } else {
    const open = 0.5 + Math.sin(time * 9) * 0.22;
    c.lineCap = 'round'; c.lineWidth = r * 0.17;
    for (const s of [-1, 1]) {
      c.beginPath(); c.moveTo(-s * r * 0.3 * open * 1.6, r * 0.38); c.lineTo(s * r * 0.55 * open, -r * 0.6); c.stroke();
      c.beginPath(); c.arc(s * r * 0.3, r * 0.45, r * 0.16, 0, Math.PI * 2); c.stroke();
    }
  }
  c.restore();
  c.strokeStyle = color; c.lineWidth = 2;
  c.beginPath(); c.arc(x, y, r * 1.35, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); c.stroke();
}

export interface SnakeView {
  body: readonly Point[];
  /** Pole, které ocas právě opustil. */
  oldTail: Point | null;
  /** Dokončená část přesunu 0..1. */
  p: number;
  color: string;
  direction: Dir;
  /** Kam se had dívá (jídlo) v polích. */
  look?: Point | undefined;
  /** Sousta putující tělem, vzdálenost od hlavy v polích. */
  bulges?: readonly number[];
  dead?: boolean;
  time: number;
  grid: number;
}

const DIR: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Had jako jedna hladká křivka; při průchodu okrajem se nakreslí na obou stranách. */
export function drawSnake(c: C2D, view: SnakeView, cell: number): void {
  const { body, grid, p, color } = view;
  const n = body.length;
  if (n === 0) return;
  // Rozbalení přes okraj: sousední body se nikdy neliší o víc než jedno pole.
  const raw: Point[] = [];
  const push = (q: Point): void => {
    const last = raw[raw.length - 1];
    if (!last) { raw.push({ ...q }); return; }
    const fix = (v: number, near: number): number => { let r = v; while (r - near > grid / 2) r -= grid; while (near - r > grid / 2) r += grid; return r; };
    raw.push({ x: fix(q.x, last.x), y: fix(q.y, last.y) });
  };
  body.forEach(push);
  if (view.oldTail) push(view.oldTail);
  const lerp = (a: Point, b: Point): Point => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p });
  const pts = raw.map((q) => ({ x: q.x, y: q.y }));
  if (pts.length > 1) pts[0] = lerp(raw[1]!, raw[0]!);
  if (view.oldTail && raw.length > 1) pts[pts.length - 1] = lerp(raw[raw.length - 1]!, raw[raw.length - 2]!);
  for (const q of pts) { q.x = (q.x + 0.5) * cell; q.y = (q.y + 0.5) * cell; }

  // Hladká osa těla vzorkovaná po malých krocích.
  const axis: { x: number; y: number }[] = [];
  const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  axis.push(pts[0]!);
  for (let i = 1; i < pts.length - 1; i++) {
    const a = i === 1 ? pts[0]! : mid(pts[i - 1]!, pts[i]!);
    const b = i === pts.length - 2 ? pts[i + 1]! : mid(pts[i]!, pts[i + 1]!);
    for (let k = 1; k <= 5; k++) {
      const t = k / 5, u = 1 - t;
      axis.push({ x: u * u * a.x + 2 * u * t * pts[i]!.x + t * t * b.x, y: u * u * a.y + 2 * u * t * pts[i]!.y + t * t * b.y });
    }
  }
  if (pts.length === 2) axis.push(pts[1]!);
  const count = axis.length;
  const width = cell * 0.4;
  const radius = (i: number): number => {
    const tail = Math.min(1, (count - i) / Math.min(16, count));
    let r = width * (0.28 + 0.72 * Math.sqrt(tail));
    for (const b of view.bulges ?? []) r += cell * 0.13 * Math.exp(-(((i / 5 - b) * 1.5) ** 2));
    return r;
  };

  const shifts = new Set<string>();
  for (const q of axis) shifts.add(`${-Math.floor(q.x / (grid * cell)) * grid * cell},${-Math.floor(q.y / (grid * cell)) * grid * cell}`);
  c.save();
  c.beginPath(); c.rect(0, 0, grid * cell, grid * cell); c.clip();
  for (const key of shifts) {
    const [sx, sy] = key.split(',').map(Number) as [number, number];
    c.save();
    c.translate(sx, sy);
    const blob = (grow: number, dx: number, dy: number, fill: string): void => {
      c.fillStyle = fill;
      c.beginPath();
      for (let i = count - 1; i >= 0; i--) {
        const q = axis[i]!, r = radius(i) + grow;
        c.moveTo(q.x + dx + r, q.y + dy); c.arc(q.x + dx, q.y + dy, r, 0, Math.PI * 2);
      }
      c.fill();
    };
    blob(1, cell * 0.12, cell * 0.17, 'rgba(0,0,0,0.38)');
    blob(1.2, 0, 0, shade(color, -0.55));
    blob(-0.4, 0, 0, color);
    // Hřbet: světlejší pruh a kosočtverce šupin.
    c.strokeStyle = withAlpha('#ffffff', 0.24); c.lineWidth = width * 0.55; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath();
    axis.slice(0, Math.max(2, count - 5)).forEach((q, i) => (i ? c.lineTo(q.x - width * 0.18, q.y - width * 0.22) : c.moveTo(q.x - width * 0.18, q.y - width * 0.22)));
    c.stroke();
    c.fillStyle = shade(color, -0.38);
    for (let i = 7; i < count - 5; i += 5) {
      const q = axis[i]!, a = axis[i - 1]!;
      const ang = Math.atan2(a.y - q.y, a.x - q.x);
      c.save(); c.translate(q.x, q.y); c.rotate(ang);
      c.beginPath(); c.moveTo(width * 0.62, 0); c.lineTo(0, width * 0.42); c.lineTo(-width * 0.62, 0); c.lineTo(0, -width * 0.42); c.fill();
      c.restore();
    }
    drawHead(c, view, pts[0]!, cell);
    c.restore();
  }
  c.restore();
}

function drawHead(c: C2D, view: SnakeView, at: Point, cell: number): void {
  const { color, time } = view;
  const [dx, dy] = DIR[view.direction];
  const look = view.look;
  const gx = look ? (look.x + 0.5) * cell - at.x : dx;
  const gy = look ? (look.y + 0.5) * cell - at.y : dy;
  const far = Math.hypot(gx, gy) || 1;
  const near = look ? Math.max(0, 1 - far / (cell * 2.4)) : 0;
  c.save();
  c.translate(at.x, at.y);
  c.rotate(Math.atan2(dy, dx));
  const r = cell * 0.46;
  if (!view.dead && Math.sin(time * 5) > 0.55 && near < 0.2) {
    c.strokeStyle = herniPaleta.cervena; c.lineWidth = Math.max(1.2, cell * 0.06); c.lineCap = 'round';
    c.beginPath(); c.moveTo(r * 1.05, 0); c.lineTo(r * 1.65, 0); c.lineTo(r * 1.95, -r * 0.2); c.moveTo(r * 1.65, 0); c.lineTo(r * 1.95, r * 0.2); c.stroke();
  }
  const skin = c.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, 0, r * 1.3);
  skin.addColorStop(0, shade(color, 0.35)); skin.addColorStop(0.6, color); skin.addColorStop(1, shade(color, -0.4));
  c.fillStyle = shade(color, -0.55);
  c.beginPath(); c.ellipse(r * 0.18, 0, r * 1.2, r * 1.04, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = skin;
  c.beginPath(); c.ellipse(r * 0.18, 0, r * 1.12, r * 0.95, 0, 0, Math.PI * 2); c.fill();
  if (near > 0) {
    // Tlama se otevírá, čím je sousto blíž.
    c.fillStyle = '#5B1220';
    c.beginPath(); c.moveTo(r * 0.45, 0); c.lineTo(r * 1.4, -r * 0.62 * near); c.lineTo(r * 1.4, r * 0.62 * near); c.fill();
  } else {
    c.fillStyle = shade(color, -0.6);
    c.beginPath(); c.arc(r * 1.05, -r * 0.2, r * 0.07, 0, Math.PI * 2); c.arc(r * 1.05, r * 0.2, r * 0.07, 0, Math.PI * 2); c.fill();
  }
  const angle = Math.atan2(gy, gx) - Math.atan2(dy, dx);
  for (const s of [-1, 1]) {
    const ex = r * 0.3, ey = s * r * 0.56;
    if (view.dead) {
      c.strokeStyle = '#1B1B22'; c.lineWidth = r * 0.14;
      c.beginPath(); c.moveTo(ex - r * 0.2, ey - r * 0.2); c.lineTo(ex + r * 0.2, ey + r * 0.2); c.moveTo(ex + r * 0.2, ey - r * 0.2); c.lineTo(ex - r * 0.2, ey + r * 0.2); c.stroke();
      continue;
    }
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(ex, ey, r * 0.32, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#10131A';
    c.beginPath(); c.arc(ex + Math.cos(angle) * r * 0.13, ey + Math.sin(angle) * r * 0.13, r * 0.17, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}
