/**
 * Vektorové ilustrace na karty.
 *
 * Každý motiv je funkce, která nakreslí barevný obrázek do čtverce 100×100
 * v počátku. Žádné obrázky ani cizí assety — kreslí se procedurálně (zadání
 * sekce 2). Karty se musí poznat na první pohled, proto má každý motiv
 * vlastní obrys, barvu i pozadí; žádné dva se neliší jen odstínem.
 */

import { grain, shade } from '@vevit-games/engine';

type C2D = CanvasRenderingContext2D;
type P = readonly [number, number];

const INK = '#2A2530';

/** Pomocníci: plná elipsa, mnohoúhelník a čára; barva vždy prvním údajem. */
function pens(c: C2D) {
  const oval = (color: string, x: number, y: number, rx: number, ry = rx, rot = 0): void => {
    c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill();
  };
  const poly = (color: string, ...pts: P[]): void => {
    c.fillStyle = color; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill();
  };
  const line = (color: string, width: number, ...pts: P[]): void => {
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke();
  };
  const curve = (color: string, width: number, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number): void => {
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke();
  };
  const path = (color: string, d: string): void => { c.fillStyle = color; c.fill(new Path2D(d)); };
  const eye = (x: number, y: number, r = 3.6): void => { oval(INK, x, y, r); oval('#ffffff', x - r * 0.3, y - r * 0.35, r * 0.34); };
  return { c, oval, poly, line, curve, path, eye };
}
type Pens = ReturnType<typeof pens>;
type Draw = (p: Pens) => void;

/** Kmen, po kterém lezou datlové. */
const trunk = ({ path, curve }: Pens): void => {
  path('#8A6242', 'M66 0 L90 0 L93 100 L62 100 Z');
  for (const y of [14, 38, 63, 86]) curve('#6B4830', 2, 72, y, 78, y + 5, 86, y - 2);
};

const DRAWINGS: Record<string, readonly [background: string, draw: Draw]> = {
  jezek: ['#D8ECC4', ({ oval, poly, eye, curve }) => {
    for (let i = 0; i < 15; i++) {
      const a = Math.PI * 0.93 + (i / 14) * Math.PI * 1.02, b = a + 0.17;
      poly(i % 2 ? '#6B4A32' : '#54392A', [46 + Math.cos(a) * 27, 60 + Math.sin(a) * 24], [46 + Math.cos(a + 0.06) * 41, 60 + Math.sin(a + 0.06) * 38], [46 + Math.cos(b) * 27, 60 + Math.sin(b) * 24]);
    }
    oval('#6B4A32', 46, 60, 31, 26);
    for (let i = 0; i < 9; i++) curve('#8F6B4C', 2, 26 + (i % 5) * 9, 45 + Math.floor(i / 5) * 12, 25 + (i % 5) * 9, 49 + Math.floor(i / 5) * 12, 22 + (i % 5) * 9, 52 + Math.floor(i / 5) * 12);
    oval('#E2BE93', 69, 66, 19, 15, 0.15); oval('#E2BE93', 50, 77, 24, 9);
    oval(INK, 88, 68, 4.4); eye(73, 61); oval('#C89B6C', 62, 54, 5.5); oval('#54392A', 34, 86, 6, 3.6); oval('#54392A', 60, 87, 6, 3.6);
  }],
  liska: ['#CBE4F2', ({ path, eye, oval }) => {
    path('#D9652B', 'M14 14 L38 32 L62 32 L86 14 L84 50 L50 90 L16 50 Z');
    path('#3B2B2B', 'M20 23 L33 34 L22 42 Z M80 23 L67 34 L78 42 Z');
    path('#FBF3E8', 'M17 52 Q36 50 45 68 L50 90 Z M83 52 Q64 50 55 68 L50 90 Z');
    eye(37, 51, 4.3); eye(63, 51, 4.3); oval(INK, 50, 86, 6, 4.8);
  }],
  sova: ['#3E4C74', ({ oval, poly, path, eye }) => {
    oval('#7C5A3E', 50, 56, 31, 36); path('#7C5A3E', 'M22 40 L20 12 L42 26 Z M78 40 L80 12 L58 26 Z');
    oval('#D9BE93', 50, 70, 20, 21);
    for (let i = 0; i < 9; i++) path('#A8835A', `M${38 + (i % 3) * 12} ${60 + Math.floor(i / 3) * 9} q-4 5 0 7 q4 -2 0 -7`);
    path('#5E4230', 'M20 48 Q10 74 27 86 Q31 66 27 48 Z M80 48 Q90 74 73 86 Q69 66 73 48 Z');
    for (const x of [37, 63]) { oval('#F4E8CF', x, 41, 14); oval('#F2B632', x, 41, 9.5); eye(x, 41, 5.6); }
    poly('#E9982C', [45, 50], [55, 50], [50, 60]); oval('#E9982C', 40, 92, 6, 3); oval('#E9982C', 60, 92, 6, 3);
  }],
  bobr: ['#BFE3E0', ({ c, oval, eye, path }) => {
    c.save(); c.translate(80, 74); c.rotate(-0.5); oval('#4A3730', 0, 0, 13, 22);
    c.strokeStyle = '#6A5046'; c.lineWidth = 1.4; for (let i = -14; i <= 14; i += 7) { c.beginPath(); c.moveTo(-11, i); c.lineTo(11, i + 5); c.moveTo(-11, i + 5); c.lineTo(11, i); c.stroke(); } c.restore();
    oval('#8A5A38', 26, 26, 8); oval('#8A5A38', 66, 26, 8); oval('#9A6742', 46, 50, 32, 33);
    oval('#D2A679', 46, 64, 19, 15); eye(34, 44, 4.2); eye(58, 44, 4.2); oval(INK, 46, 56, 7, 5);
    path('#FFFDF2', 'M39 69 h6.4 v15 h-6.4 z M46.6 69 h6.4 v15 h-6.4 z');
  }],
  rys: ['#F3DDA9', ({ path, oval, eye, line }) => {
    path('#C98B4C', 'M18 44 L20 14 L42 28 Z M82 44 L80 14 L58 28 Z'); line(INK, 3, [20, 16], [16, 3]); line(INK, 3, [80, 16], [84, 3]);
    path('#C98B4C', 'M50 24 Q84 24 84 54 L92 72 L78 72 Q68 88 50 88 Q32 88 22 72 L8 72 L16 54 Q16 24 50 24 Z');
    path('#F7E7CC', 'M50 60 Q66 58 72 72 Q64 86 50 86 Q36 86 28 72 Q34 58 50 60 Z');
    for (const [x, y] of [[40, 32], [50, 30], [60, 32], [26, 50], [74, 50], [24, 60], [76, 60]] as P[]) oval('#7A4A22', x, y, 2.6, 3.8);
    for (const x of [36, 64]) { oval('#D9E070', x, 52, 7, 5.5); oval(INK, x, 52, 2, 5); }
    path('#B4523F', 'M44 65 h12 l-6 7 z'); line(INK, 1.4, [40, 73], [22, 70]); line(INK, 1.4, [60, 73], [78, 70]); void eye;
  }],
  vydra: ['#F4E9CF', ({ path, oval, eye, line, curve }) => {
    path('#7A5B4A', 'M16 74 Q14 40 36 26 Q50 12 66 22 Q80 32 72 48 Q64 56 58 66 Q54 76 56 78 Z');
    path('#D8BEA0', 'M40 74 Q36 50 52 44 Q66 46 62 54 Q50 64 52 76 Z');
    oval('#5F4537', 45, 22, 4.6); oval('#5F4537', 68, 25, 4.2); eye(60, 32, 3.4); eye(73, 34, 2.8); oval(INK, 71, 42, 5, 3.8);
    line('#5F4537', 1.2, [66, 46], [54, 50]); line('#5F4537', 1.2, [76, 46], [86, 50]);
    path('#4FA3CC', 'M0 72 Q12 64 25 72 T50 72 T75 72 T100 72 V100 H0 Z'); curve('#D9F2FF', 2.4, 8, 84, 20, 78, 32, 84); curve('#D9F2FF', 2.4, 56, 88, 70, 82, 84, 88);
  }],
  los: ['#C6D8B4', ({ path, oval, eye }) => {
    path('#C9A06A', 'M42 34 Q22 36 12 24 L4 28 L4 10 L12 18 L14 4 L22 17 L28 4 L32 18 Q40 20 46 30 Z M58 34 Q78 36 88 24 L96 28 L96 10 L88 18 L86 4 L78 17 L72 4 L68 18 Q60 20 54 30 Z');
    oval('#6B4B36', 25, 44, 11, 5, 0.3); oval('#6B4B36', 75, 44, 11, 5, -0.3);
    path('#7D5A42', 'M35 34 Q50 24 65 34 L66 58 Q74 88 50 94 Q26 88 34 58 Z'); oval('#A78263', 50, 78, 18, 14);
    eye(40, 48, 3.8); eye(60, 48, 3.8); oval(INK, 43, 77, 3, 4); oval(INK, 57, 77, 3, 4);
  }],
  zajic: ['#F6CFC9', ({ oval, eye, path, line }) => {
    oval('#A79C94', 36, 25, 9, 25, -0.12); oval('#A79C94', 64, 25, 9, 25, 0.12); oval('#F2B8B4', 36, 26, 4.5, 18, -0.12); oval('#F2B8B4', 64, 26, 4.5, 18, 0.12);
    oval('#B9AEA5', 50, 66, 29, 27); oval('#F5EFE8', 42, 77, 11, 9.5); oval('#F5EFE8', 58, 77, 11, 9.5);
    eye(38, 60, 4.8); eye(62, 60, 4.8); path('#E27A86', 'M44 69 h12 l-6 7 z'); path('#ffffff', 'M46 84 h8 v8 h-8 z'); line('#C9C0B8', 1, [50, 84], [50, 92]);
  }],
  datel: ['#C9E7C2', (p) => {
    const { c, oval, path, eye, line } = p;
    c.translate(100, 0); c.scale(-1, 1); // Leze z druhé strany než strakapoud.
    trunk(p); path('#2B2C36', 'M54 34 Q62 58 50 84 L38 97 Q32 62 40 34 Z'); path('#444654', 'M50 44 Q60 60 47 82 Q40 62 50 44 Z');
    oval('#2B2C36', 45, 27, 15, 13); path('#DE3B36', 'M31 22 Q36 4 56 14 L60 22 Q46 16 31 22 Z');
    path('#E8E0CC', 'M58 24 L74 30 L57 33 Z'); oval('#FFF3C9', 49, 27, 4.4); eye(50, 27, 2.6); line('#7D7F8E', 3, [55, 62], [66, 60]); line('#7D7F8E', 3, [54, 70], [66, 70]);
  }],
  kamzik: ['#D5DCEC', ({ path, eye, oval, curve }) => {
    path('#8E9AB4', 'M0 100 L26 62 L44 86 L70 54 L100 92 V100 Z');
    curve(INK, 5, 42, 32, 38, 6, 28, 12); curve(INK, 5, 58, 32, 62, 6, 72, 12);
    oval('#A8764A', 25, 38, 12, 5.5, 0.35); oval('#A8764A', 75, 38, 12, 5.5, -0.35);
    path('#F3E3C8', 'M34 34 Q50 24 66 34 L61 76 Q50 90 39 76 Z'); path('#5B3A28', 'M34 34 L43 34 L46 74 L39 76 Z M66 34 L57 34 L54 74 L61 76 Z');
    path('#A8764A', 'M41 29 Q50 24 59 29 L54 44 L46 44 Z'); eye(41, 48, 3.4); eye(59, 48, 3.4); oval(INK, 50, 79, 6, 4.4);
  }],
  krtek: ['#BFE0F5', ({ oval, path, line, eye }) => {
    path('#6DB24F', 'M0 74 H100 V100 H0 Z'); path('#7A5234', 'M6 88 Q22 60 50 62 Q78 60 94 88 Z');
    oval('#3B3A45', 50, 50, 26, 30); path('#7A5234', 'M10 90 Q26 72 50 74 Q74 72 90 90 V96 H10 Z');
    oval('#F2A7A9', 50, 46, 8, 6.4); eye(38, 38, 2.8); eye(62, 38, 2.8); line('#EDEAF0', 1.2, [40, 50], [26, 48]); line('#EDEAF0', 1.2, [60, 50], [74, 48]);
    for (const [x, k] of [[24, -1], [76, 1]] as P[]) { oval('#F2A7A9', x, 72, 10, 8); for (let i = -1; i <= 1; i++) line('#FFE6DC', 3, [x + i * 6, 76], [x + i * 7 + k, 83]); }
    for (const [x, y] of [[20, 86], [40, 82], [66, 84], [82, 88]] as P[]) oval('#5E3D26', x, y, 3.4, 2.4);
  }],
  capek: ['#F9D98C', ({ path, line, eye, oval, curve }) => {
    line('#E2553C', 3.4, [47, 66], [45, 94], [37, 95]); line('#E2553C', 3.4, [56, 66], [58, 80], [50, 84]);
    path('#ffffff', 'M22 58 Q38 36 58 48 Q60 32 56 22 Q56 10 67 11 Q77 14 73 28 Q74 52 64 64 Q48 74 22 58 Z');
    path('#2F2E3A', 'M10 60 Q30 46 52 56 Q42 70 10 60 Z'); path('#E2553C', 'M74 15 L98 30 L73 23 Z'); eye(68, 18, 2.6); curve('#DCD6CC', 1.6, 34, 53, 46, 49, 55, 54); oval('#ffffff', 60, 50, 5);
  }],
  tchor: ['#DCD3EF', ({ oval, path, eye }) => {
    oval('#4A3A35', 24, 30, 11); oval('#4A3A35', 76, 30, 11); oval('#F3EADB', 24, 31, 6.5); oval('#F3EADB', 76, 31, 6.5);
    path('#4A3A35', 'M50 18 Q86 20 84 52 Q78 84 50 88 Q22 84 16 52 Q14 20 50 18 Z'); path('#F3EADB', 'M22 44 Q36 28 50 42 Q64 28 78 44 Q80 60 50 58 Q20 60 22 44 Z');
    path('#2B2126', 'M26 46 Q38 38 46 52 Q36 60 26 46 Z M74 46 Q62 38 54 52 Q64 60 74 46 Z'); oval('#F3EADB', 50, 73, 17, 12); eye(37, 49, 3.4); eye(63, 49, 3.4); oval('#D7828A', 50, 65, 6, 4.4);
  }],
  sokol: ['#A9D3F5', ({ path, oval, eye, poly }) => {
    path('#5D6A82', 'M50 34 Q30 20 2 30 L8 38 L4 44 L14 48 L12 55 L24 56 L26 62 L42 58 Z M50 34 Q70 20 98 30 L92 38 L96 44 L86 48 L88 55 L76 56 L74 62 L58 58 Z');
    path('#5D6A82', 'M40 74 L34 96 L44 91 L50 97 L56 91 L66 96 L60 74 Z'); oval('#EFE7D8', 50, 55, 13, 24); for (let i = 0; i < 4; i++) poly('#8C7A68', [42 + (i % 2) * 3, 50 + i * 7], [58 - (i % 2) * 3, 50 + i * 7], [50, 54 + i * 7]);
    oval('#46516A', 50, 28, 11.5, 11); oval('#EFE7D8', 50, 35, 7, 5); eye(44.5, 27, 2.5); eye(55.5, 27, 2.5); poly('#F2B632', [46, 31], [54, 31], [50, 40]);
  }],
  strakapoud: ['#FBE3B9', (p) => {
    const { oval, path, eye, line } = p;
    trunk(p); path('#F6F1E7', 'M56 34 Q62 56 52 72 Q42 82 34 72 Q30 50 40 32 Z'); path('#24242D', 'M40 34 Q22 52 27 84 L33 98 L42 82 Q48 54 46 36 Z');
    path('#E23D36', 'M34 72 Q44 82 53 70 L46 92 L36 90 Z'); for (let i = 0; i < 4; i++) line('#F6F1E7', 3, [29, 56 + i * 8], [39, 53 + i * 8]);
    oval('#F6F1E7', 47, 24, 14, 12); path('#24242D', 'M33 24 Q34 8 50 10 Q58 12 60 18 Q46 16 42 28 Q38 34 33 24 Z M46 31 Q54 28 60 30 L52 38 Z'); path('#E23D36', 'M33 22 Q30 32 40 36 L42 27 Z');
    path('#4A4A55', 'M59 20 L76 26 L59 30 Z'); eye(52, 23, 2.8); line('#7D7F8E', 3, [54, 60], [65, 58]);
  }],
  kuna: ['#D3EBDD', ({ path, oval, eye, line }) => {
    line('#7B5A3C', 8, [2, 82], [98, 76]); line('#7B5A3C', 4, [74, 78], [88, 62]); oval('#6DB24F', 90, 60, 7, 4, -0.6);
    path('#7A4B2B', 'M2 60 Q-2 40 14 42 Q18 60 34 56 Q58 42 66 28 Q82 14 92 28 Q94 40 80 44 Q76 58 72 78 L64 78 L64 64 Q48 70 40 70 L36 80 L28 80 L28 68 Q8 74 2 60 Z');
    path('#F6D47C', 'M66 44 Q74 40 80 44 Q78 56 72 62 Q64 58 66 44 Z'); oval('#7A4B2B', 68, 19, 6, 7, -0.4); oval('#E8C9A0', 68, 20, 3, 4, -0.4); oval('#7A4B2B', 83, 16, 5, 6, 0.3); eye(80, 28, 3); oval(INK, 93, 32, 3.4, 2.8);
  }],
  jablko: ['#D9F0C9', ({ path, oval, curve }) => {
    path('#D93A34', 'M50 32 Q32 18 18 34 Q8 52 24 78 Q36 96 50 86 Q64 96 76 78 Q92 52 82 34 Q68 18 50 32 Z'); path('#F2665A', 'M30 32 Q18 38 20 56 Q28 38 40 34 Z'); curve('#6B4428', 4.5, 50, 34, 48, 20, 54, 10); path('#58A83F', 'M53 22 Q66 6 84 14 Q74 30 53 22 Z'); oval('#ffffff55', 30, 44, 4, 8, 0.5);
  }],
  hruska: ['#FAD3DC', ({ path, oval, curve }) => {
    path('#C8CC3A', 'M50 18 Q62 18 63 34 Q64 46 74 56 Q84 90 50 92 Q16 90 26 56 Q36 46 37 34 Q38 18 50 18 Z'); path('#E3E56C', 'M42 26 Q40 46 32 58 Q28 72 34 80 Q36 56 46 44 Z'); curve('#6B4428', 4.5, 50, 20, 50, 10, 57, 5); path('#58A83F', 'M55 14 Q72 6 82 18 Q66 26 55 14 Z'); for (let i = 0; i < 6; i++) oval('#9DA02A', 54 + grain(i, 1) * 16, 60 + grain(i, 2) * 22, 1.3);
  }],
  tresne: ['#FFF0B8', ({ oval, curve, path }) => {
    curve('#5E8A34', 3.6, 32, 62, 38, 30, 60, 14); curve('#5E8A34', 3.6, 70, 66, 70, 36, 60, 14); path('#58A83F', 'M60 15 Q82 2 95 18 Q80 32 60 15 Z');
    for (const [x, y] of [[31, 72], [70, 77]] as P[]) { oval('#A81D33', x, y, 18, 17); oval('#D2324A', x - 3, y - 3, 13, 12); oval('#FFB9C2', x - 7, y - 8, 4, 2.6, -0.6); }
  }],
  jahoda: ['#CDEFEA', ({ path, oval }) => {
    path('#E3323C', 'M50 94 Q16 68 17 40 Q24 24 50 30 Q76 24 83 40 Q84 68 50 94 Z'); path('#F2606A', 'M26 38 Q24 54 34 68 Q32 48 40 36 Z');
    for (const [x, y] of [[34, 46], [50, 43], [66, 46], [41, 58], [58, 58], [32, 60], [68, 60], [50, 70], [42, 74], [59, 73], [50, 84]] as P[]) oval('#FFE08A', x, y, 1.9, 2.8);
    path('#4C9A3B', 'M50 8 L55 22 L72 14 L66 28 L86 32 L64 38 L50 32 L36 38 L14 32 L34 28 L28 14 L45 22 Z');
  }],
  hrozen: ['#F3E0F7', ({ oval, path, curve }) => {
    curve('#6B4428', 4, 50, 26, 50, 14, 58, 6); path('#58A83F', 'M48 20 Q24 2 14 22 Q22 34 30 28 Q36 34 48 20 Z');
    const rows: P[] = [[4, 34], [5, 47], [4, 60], [3, 73], [2, 85]];
    for (const [n, y] of rows) for (let i = 0; i < n; i++) { const x = 50 + (i - (n - 1) / 2) * 14.5; oval('#5B3590', x, y, 8.4); oval('#7E55B8', x - 1.6, y - 1.8, 5.6); oval('#D9C6F2', x - 3, y - 3.4, 1.8); }
  }],
  houba: ['#DCE8D0', ({ path, oval }) => {
    path('#F5EDDC', 'M40 50 Q42 76 34 92 H66 Q58 76 60 50 Z'); path('#E2D5BC', 'M54 50 Q54 78 60 92 H66 Q58 76 60 50 Z'); path('#D9342F', 'M8 54 Q10 14 50 12 Q90 14 92 54 Q50 64 8 54 Z'); path('#F6EAD4', 'M22 57 Q50 64 78 57 Q50 72 22 57 Z');
    for (const [x, y, r] of [[30, 34, 6], [52, 24, 7], [72, 38, 6], [48, 46, 5], [20, 48, 4], [84, 50, 3.4]] as const) oval('#FFFDF5', x, y, r, r * 0.85); path('#5FA548', 'M20 100 Q24 84 28 92 Q34 82 38 93 Q50 84 60 93 Q68 82 72 92 Q78 84 80 100 Z');
  }],
  slunecnice: ['#B7DDF8', ({ c, oval, line, path }) => {
    line('#4C9A3B', 6, [50, 60], [50, 100]); path('#58A83F', 'M50 88 Q30 72 20 84 Q34 98 50 88 Z');
    for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; c.save(); c.translate(50, 44); c.rotate(a); oval(i % 2 ? '#F7B928' : '#F29F1B', 27, 0, 14, 6.4); c.restore(); }
    oval('#5E3820', 50, 44, 18); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i) * 3.2; oval('#8F5E34', 50 + Math.cos(a) * r, 44 + Math.sin(a) * r, 1.5); }
  }],
  raketa: ['#27315E', ({ path, oval, c }) => {
    for (let i = 0; i < 12; i++) oval('#ffffff', grain(i, 1) * 100, grain(i, 2) * 100, 0.8 + grain(i, 3));
    c.translate(50, 50); c.rotate(0.55); c.translate(-50, -50);
    path('#F2A12E', 'M40 78 Q50 112 60 78 Z'); path('#FFE58A', 'M45 78 Q50 97 55 78 Z'); path('#D93A34', 'M36 56 L20 82 L38 77 Z M64 56 L80 82 L62 77 Z'); path('#EEF1F8', 'M50 4 Q70 28 66 78 H34 Q30 28 50 4 Z'); path('#C3CBDD', 'M50 4 Q70 28 66 78 H56 Q62 30 50 4 Z'); path('#D93A34', 'M50 4 Q60 14 63 27 H37 Q40 14 50 4 Z'); oval('#3A4870', 50, 43, 10); oval('#7CC8F2', 50, 43, 7); oval('#ffffff', 47, 40, 2.2);
  }],
  planeta: ['#1F1C3E', ({ c, oval }) => {
    for (let i = 0; i < 14; i++) oval('#ffffff', grain(i, 5) * 100, grain(i, 6) * 100, 0.7 + grain(i, 7));
    c.save(); c.translate(50, 50); c.rotate(-0.35); c.lineWidth = 7; c.strokeStyle = '#E7C68A'; c.beginPath(); c.ellipse(0, 0, 43, 13, 0, Math.PI, Math.PI * 2); c.stroke();
    oval('#D98743', 0, 0, 25); c.save(); c.beginPath(); c.arc(0, 0, 25, 0, Math.PI * 2); c.clip(); for (const [y, h, color] of [[-16, 6, '#F0B06C'], [-4, 5, '#B9652F'], [7, 7, '#F0B06C']] as const) { c.fillStyle = color; c.fillRect(-30, y, 60, h); } oval('#00000044', 16, 12, 26); c.restore();
    c.strokeStyle = '#E7C68A'; c.beginPath(); c.ellipse(0, 0, 43, 13, 0, 0, Math.PI); c.stroke(); c.strokeStyle = '#FBE8BE'; c.lineWidth = 2; c.beginPath(); c.ellipse(0, 0, 43, 13, 0, 0, Math.PI); c.stroke(); c.restore();
  }],
  mesic: ['#33467E', ({ path, oval, poly }) => {
    path('#FBE59A', 'M62 10 A41 41 0 1 0 90 68 A33 33 0 0 1 62 10 Z'); for (const [x, y, r] of [[30, 50, 5], [42, 74, 6], [40, 30, 3.6], [62, 82, 3.4]] as const) oval('#E3C56E', x, y, r);
    for (const [x, y, s] of [[76, 30, 8], [88, 52, 4.5], [66, 48, 4]] as const) poly('#ffffff', [x, y - s], [x + s * 0.28, y - s * 0.28], [x + s, y], [x + s * 0.28, y + s * 0.28], [x, y + s], [x - s * 0.28, y + s * 0.28], [x - s, y], [x - s * 0.28, y - s * 0.28]);
  }],
  vlak: ['#CFE3F7', ({ c, path, oval, line }) => {
    line('#7D6A58', 4, [2, 90], [98, 90]); oval('#ffffff', 26, 13, 9); oval('#ffffff', 38, 9, 7); oval('#ffffff', 14, 18, 6);
    path('#2F2E3A', 'M20 24 H34 L31 42 H23 Z'); path('#2C7A54', 'M10 42 H58 V74 H10 Z'); path('#D93A34', 'M54 22 H92 V74 H54 Z'); path('#2F2E3A', 'M50 16 H96 V24 H50 Z'); path('#FBE9B0', 'M62 32 H84 V50 H62 Z'); path('#F2B632', 'M10 54 H58 V59 H10 Z'); path('#3D3B48', 'M4 76 L16 66 V78 Z');
    for (const [x, r] of [[24, 9], [44, 9], [76, 14]] as P[]) { oval('#2F2E3A', x, 89 - r, r); oval('#C6CAD6', x, 89 - r, r * 0.45); } c.globalAlpha = 1; line('#C6CAD6', 3, [24, 80], [76, 76]);
  }],
  kolo: ['#F9DDBE', ({ c, line, oval, curve }) => {
    for (const x of [24, 76]) { c.strokeStyle = '#2F2E3A'; c.lineWidth = 5; c.beginPath(); c.arc(x, 66, 19, 0, Math.PI * 2); c.stroke(); for (let i = 0; i < 8; i++) line('#9A9DAA', 1.1, [x, 66], [x + Math.cos(i * 0.785) * 17, 66 + Math.sin(i * 0.785) * 17]); oval('#2F2E3A', x, 66, 3); }
    line('#1F8FBF', 5, [24, 66], [40, 38], [66, 38], [48, 66], [24, 66]); line('#1F8FBF', 5, [40, 38], [48, 66]); line('#1F8FBF', 5, [76, 66], [64, 28]); curve('#2F2E3A', 4.5, 64, 28, 76, 22, 78, 32); line('#2F2E3A', 6, [32, 32], [46, 31]); oval('#F2B632', 48, 66, 5.5);
  }],
  lod: ['#FCE6C6', ({ path, line, curve }) => {
    line('#6B4428', 4, [50, 8], [50, 70]); path('#ffffff', 'M54 12 Q86 34 84 62 H54 Z'); path('#D93A34', 'M46 18 Q22 40 20 62 H46 Z'); path('#F2B632', 'M50 6 L66 11 L50 16 Z'); path('#8A4F2B', 'M10 68 H92 Q86 88 72 88 H28 Q16 86 10 68 Z'); path('#6B3A1E', 'M12 74 H90 L88 79 H14 Z'); path('#3E94C4', 'M0 84 Q12 76 25 84 T50 84 T75 84 T100 84 V100 H0 Z'); curve('#D9F2FF', 2.2, 14, 94, 24, 89, 34, 94);
  }],
  letadlo: ['#9CD0F7', ({ c, path, oval }) => {
    oval('#ffffff', 20, 82, 14, 7); oval('#ffffff', 34, 78, 10, 7); oval('#ffffff', 82, 20, 12, 6);
    c.translate(50, 50); c.rotate(-0.5); c.translate(-50, -50);
    path('#3568B8', 'M44 44 L30 10 L42 10 L64 44 Z'); path('#F3F6FB', 'M6 46 Q10 38 24 39 H76 Q94 41 96 50 Q94 58 76 60 H22 Q10 58 6 46 Z'); path('#D93A34', 'M6 46 L2 22 L14 22 L26 40 Z'); path('#3568B8', 'M40 54 L24 92 L38 92 L66 55 Z'); for (let i = 0; i < 5; i++) oval('#3A4870', 36 + i * 9, 48, 2.8); path('#7CC8F2', 'M82 43 Q92 45 93 50 H80 Z');
  }],
  balon: ['#CBE8D8', ({ path, line }) => {
    line('#6B4428', 1.6, [34, 60], [43, 80]); line('#6B4428', 1.6, [66, 60], [57, 80]); path('#E2553C', 'M50 4 Q86 6 85 38 Q80 58 60 66 H40 Q20 58 15 38 Q14 6 50 4 Z'); path('#F7C948', 'M50 4 Q68 8 68 38 Q66 58 57 66 H43 Q34 58 32 38 Q32 8 50 4 Z'); path('#3E94C4', 'M50 4 Q58 10 58 38 Q57 58 53 66 H47 Q43 58 42 38 Q42 10 50 4 Z'); path('#9A6A3C', 'M41 80 H59 L57 95 H43 Z'); path('#7B5230', 'M41 80 H59 V84 H41 Z');
  }],
  dum: ['#BFE3FA', ({ path, oval, line }) => {
    path('#6DB24F', 'M0 82 H100 V100 H0 Z'); path('#8A4F2B', 'M68 14 H79 V36 H68 Z'); path('#F6E3BE', 'M18 46 H82 V88 H18 Z'); path('#C6472F', 'M50 10 L94 50 H6 Z'); path('#A3361F', 'M50 10 L94 50 H84 L50 19 L16 50 H6 Z'); path('#7B4A28', 'M42 60 H58 V88 H42 Z'); oval('#F2B632', 54, 75, 1.8); for (const x of [23, 63]) { path('#7CC8F2', `M${x} 57 h14 v14 h-14 z`); line('#ffffff', 2, [x + 7, 57], [x + 7, 71]); line('#ffffff', 2, [x, 64], [x + 14, 64]); }
  }],
};

/** Motivy ve vzduchu a ve vesmíru nestojí na zemi. */
const FLOATING = new Set(['raketa', 'planeta', 'mesic', 'letadlo', 'balon', 'sokol']);

/** Barva podkladu karty; pomáhá motiv poznat ještě dřív než obrys. */
export const backgroundOf = (motif: string): string => DRAWINGS[motif]?.[0] ?? '#E8E4DA';

/** Motiv bez vlastní kresby dostane aspoň jméno, ať se nikdy nespletou dva stejné znaky. */
const nameplate = (motif: string): Draw => ({ c }) => {
  c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = `700 ${Math.min(26, 150 / Math.max(4, motif.length))}px Inter, system-ui, sans-serif`;
  c.fillText(motif, 50, 52);
};

export const hasDrawing = (motif: string): boolean => motif in DRAWINGS;

export function drawMotif(c: C2D, motif: string, x: number, y: number, size: number): void {
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  // Měkký stín pod kresbou ji oddělí od podkladu.
  if (!FLOATING.has(motif)) {
    c.fillStyle = shade(backgroundOf(motif), -0.14);
    c.beginPath(); c.ellipse(50, 92, 34, 5, 0, 0, Math.PI * 2); c.fill();
  }
  (DRAWINGS[motif]?.[1] ?? nameplate(motif))(pens(c));
  c.restore();
}
