/**
 * Ovčák — pes běží za prstem / kurzorem (drž), nebo šipkami. Mezerník
 * (nebo dvojité ťuknutí) = štěk: ovce v okolí se na chvíli rozprchnou.
 *
 * Ovce jsou hejno: drží odstup, táhnou ke středu skupiny, srovnávají směr
 * a prchají před psem. Úroveň je hotová, když jsou všechny v ohradě.
 */

import {
  mountCanvasGame, drawHeader, herniPaleta, formatTime, starsFor,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createRng, type Rng } from '@vevit-games/engine/core';
import { manifest } from './manifest.js';

export { manifest };

const W = 760;
const H = 520;
const TOP = 44;

export const keymap: Partial<Keymap> = { a: ['Space'] };
export const controlHints = [
  { action: 'pointer', label: 'Pes běží za prstem', keys: 'drž / táhni' },
  { action: 'left', label: 'Pes', keys: 'šipky' },
  { action: 'a', label: 'Štěknout', keys: 'mezerník / dvojklik' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'a', label: 'Štěknout', icon: '🐾', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'drž a táhni', label: 'pes běží za prstem' },
];

interface Pen { x: number; y: number; w: number; h: number; gate: 'n' | 's' | 'e' | 'w' }
interface Level { name: string; sheep: number; pen: Pen; trees: [number, number, number][]; pond?: [number, number, number, number]; par: number }

const LEVELS: Level[] = [
  { name: 'Louka', sheep: 5, pen: { x: 600, y: 200, w: 120, h: 130, gate: 'w' }, trees: [], par: 30 },
  { name: 'Za stromem', sheep: 6, pen: { x: 610, y: 70, w: 120, h: 120, gate: 's' }, trees: [[450, 240, 40]], par: 35 },
  { name: 'Rybník', sheep: 7, pen: { x: 40, y: 360, w: 130, h: 120, gate: 'e' }, trees: [], pond: [300, 160, 180, 120], par: 45 },
  { name: 'Remízek', sheep: 8, pen: { x: 610, y: 360, w: 120, h: 120, gate: 'n' }, trees: [[300, 200, 34], [400, 330, 30], [520, 180, 36]], par: 50 },
  { name: 'Úzká brána', sheep: 9, pen: { x: 320, y: 70, w: 130, h: 110, gate: 's' }, trees: [[200, 300, 30], [560, 300, 30]], par: 55 },
  { name: 'Dlouhá cesta', sheep: 10, pen: { x: 30, y: 70, w: 120, h: 120, gate: 'e' }, trees: [[250, 260, 40], [420, 150, 32]], pond: [420, 320, 160, 110], par: 70 },
  { name: 'Hejno', sheep: 14, pen: { x: 600, y: 190, w: 130, h: 140, gate: 'w' }, trees: [[350, 120, 30], [350, 420, 30]], par: 65 },
  { name: 'Za vodou', sheep: 12, pen: { x: 610, y: 340, w: 120, h: 130, gate: 'w' }, trees: [[200, 140, 30]], pond: [400, 120, 120, 300], par: 75 },
  { name: 'Prostřed', sheep: 12, pen: { x: 315, y: 220, w: 130, h: 120, gate: 'n' }, trees: [[150, 140, 32], [620, 420, 32], [600, 130, 30]], par: 70 },
  { name: 'Velké stádo', sheep: 18, pen: { x: 30, y: 340, w: 130, h: 140, gate: 'e' }, trees: [[300, 300, 36], [480, 200, 34], [620, 380, 30]], pond: [520, 70, 160, 90], par: 90 },
];

interface Sheep { x: number; y: number; vx: number; vy: number; panic: number }

/** Stěny ohrady jako úsečky (brána = mezera uprostřed jedné strany). */
function penWalls(p: Pen): [number, number, number, number][] {
  const g = 56;
  const { x, y, w, h } = p;
  const out: [number, number, number, number][] = [];
  const side = (x0: number, y0: number, x1: number, y1: number, gate: boolean): void => {
    if (!gate) { out.push([x0, y0, x1, y1]); return; }
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, len = Math.hypot(x1 - x0, y1 - y0);
    const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
    out.push([x0, y0, mx - (ux * g) / 2, my - (uy * g) / 2], [mx + (ux * g) / 2, my + (uy * g) / 2, x1, y1]);
  };
  side(x, y, x + w, y, p.gate === 'n');
  side(x + w, y, x + w, y + h, p.gate === 'e');
  side(x, y + h, x + w, y + h, p.gate === 's');
  side(x, y, x, y + h, p.gate === 'w');
  return out;
}

const inPen = (p: Pen, s: { x: number; y: number }): boolean => s.x > p.x + 6 && s.x < p.x + p.w - 6 && s.y > p.y + 6 && s.y < p.y + p.h - 6;

function pushOutOfSegment(o: { x: number; y: number; vx: number; vy: number }, s: [number, number, number, number], r: number): void {
  const [x0, y0, x1, y1] = s;
  const dx = x1 - x0, dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((o.x - x0) * dx + (o.y - y0) * dy) / (dx * dx + dy * dy)));
  const px = x0 + dx * t, py = y0 + dy * t;
  const ox = o.x - px, oy = o.y - py, d = Math.hypot(ox, oy);
  if (d < r && d > 1e-6) {
    o.x = px + (ox / d) * r; o.y = py + (oy / d) * r;
    const vn = o.vx * (ox / d) + o.vy * (oy / d);
    if (vn < 0) { o.vx -= vn * (ox / d); o.vy -= vn * (oy / d); }
  }
}

function placeSheep(level: Level, rng: Rng): Sheep[] {
  const out: Sheep[] = [];
  const pen = level.pen;
  // Stádo začíná na opačné straně louky než ohrada.
  const cx = pen.x + pen.w / 2 > W / 2 ? 180 : W - 180;
  const cy = pen.y + pen.h / 2 > H / 2 ? 150 : H - 130;
  while (out.length < level.sheep) {
    const x = cx + rng.range(-70, 70), y = cy + rng.range(-60, 60);
    if (level.trees.some(([tx, ty, tr]) => Math.hypot(tx - x, ty - y) < tr + 12)) continue;
    if (level.pond && x > level.pond[0] - 10 && x < level.pond[0] + level.pond[2] + 10 && y > level.pond[1] - 10 && y < level.pond[1] + level.pond[3] + 10) continue;
    out.push({ x, y, vx: 0, vy: 0, panic: 0 });
  }
  return out;
}

function drawField(c: CanvasRenderingContext2D, level: Level, t: number): void {
  c.fillStyle = '#65A30D';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#5B9A0C';
  for (let i = 0; i < 60; i++) c.fillRect((i * 137) % W, TOP + ((i * 71) % (H - TOP)), 3, 7);
  c.fillStyle = '#FDE047';
  for (let i = 0; i < 25; i++) { c.beginPath(); c.arc((i * 211 + 40) % W, TOP + ((i * 97 + 30) % (H - TOP)), 2.5, 0, Math.PI * 2); c.fill(); }
  if (level.pond) {
    const [x, y, w, h] = level.pond;
    c.fillStyle = '#0284C7';
    c.beginPath(); c.roundRect(x, y, w, h, 30); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.3)';
    c.lineWidth = 2;
    for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + w / 2, y + h / 2, 10 + ((t * 12 + k * 14) % 40), 0, Math.PI * 2); c.stroke(); }
  }
  const p = level.pen;
  c.fillStyle = 'rgba(180,83,9,0.15)';
  c.fillRect(p.x, p.y, p.w, p.h);
  c.strokeStyle = '#92400E';
  c.lineWidth = 6;
  c.lineCap = 'round';
  for (const [x0, y0, x1, y1] of penWalls(p)) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  for (const [x, y, r] of level.trees) {
    c.fillStyle = 'rgba(0,0,0,0.2)';
    c.beginPath(); c.arc(x + 6, y + 8, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#166534';
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#15803D';
    c.beginPath(); c.arc(x - r * 0.3, y - r * 0.3, r * 0.55, 0, Math.PI * 2); c.fill();
  }
}

function drawSheep(c: CanvasRenderingContext2D, s: Sheep, t: number, k: number): void {
  const a = Math.atan2(s.vy, s.vx);
  c.save();
  c.translate(s.x, s.y);
  c.rotate(a);
  c.fillStyle = 'rgba(0,0,0,0.2)';
  c.beginPath(); c.ellipse(2, 3, 12, 8, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#F5F5F4';
  for (const [dx, dy] of [[-5, -3], [-5, 3], [1, -4], [1, 4], [-2, 0]]) { c.beginPath(); c.arc(dx!, dy!, 6, 0, Math.PI * 2); c.fill(); }
  c.fillStyle = '#292524';
  c.beginPath(); c.ellipse(9, 0, 5, 4, 0, 0, Math.PI * 2); c.fill();
  if (Math.hypot(s.vx, s.vy) > 0.4) {
    const leg = Math.sin(t * 20 + k) * 2;
    c.fillRect(-6 + leg, -8, 2, 3); c.fillRect(-6 - leg, 5, 2, 3);
  }
  c.restore();
}

function drawDog(c: CanvasRenderingContext2D, x: number, y: number, a: number, bark: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  c.fillStyle = 'rgba(0,0,0,0.2)';
  c.beginPath(); c.ellipse(2, 3, 14, 7, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1C1917';
  c.beginPath(); c.ellipse(0, 0, 13, 7, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#FAFAF9';
  c.beginPath(); c.ellipse(4, 0, 5, 6, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#1C1917';
  c.beginPath(); c.arc(12, 0, 5, 0, Math.PI * 2); c.fill();
  c.fillRect(-18, -1.5, 7, 3);
  c.restore();
  if (bark > 0) {
    c.strokeStyle = `rgba(255,255,255,${bark / 30})`;
    c.lineWidth = 3;
    c.beginPath(); c.arc(x, y, 30 + (30 - bark) * 4, 0, Math.PI * 2); c.stroke();
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    let index = Math.min(LEVELS.length - 1, ctx.startLevel ?? 0);
    let level = LEVELS[index]!;
    const rng = ctx.rng;
    let sheep = placeSheep(level, rng);
    const dog = { x: W / 2, y: H - 60, vx: 0, vy: 0, a: -Math.PI / 2 };
    let target: { x: number; y: number } | null = null;
    let bark = 0;
    let barkCooldown = 0;
    let lastTap = -100;
    let levelStart = 0;
    let done = 0;
    let total = 0;

    const loadLevel = (i: number): void => {
      index = i;
      level = LEVELS[i]!;
      sheep = placeSheep(level, rng);
      dog.x = level.pen.x + level.pen.w / 2 > W / 2 ? W / 2 + 120 : W / 2 - 120;
      dog.y = H / 2;
      target = null;
      levelStart = api.ticks();
    };
    loadLevel(index);
    const doBark = (): void => {
      if (barkCooldown > 0) return;
      bark = 30;
      barkCooldown = 90;
      ctx.audio.play('error', 1.6);
      for (const s of sheep) if (Math.hypot(s.x - dog.x, s.y - dog.y) < 150) s.panic = 40;
    };

    return {
      update() {
        if (api.isFinished()) return;
        if (done > 0) {
          if (--done === 0) {
            if (index + 1 >= LEVELS.length) { api.finish({ win: true, score: total, stats: { urovne: LEVELS.length }, leaderboard: !ctx.startLevel }); return; }
            loadLevel(index + 1);
            ctx.audio.play('levelUp');
          }
          return;
        }
        const input = ctx.input;
        const p = input.pointer;
        if (p.pressed) {
          if (api.ticks() - lastTap < 18) doBark();
          lastTap = api.ticks();
        }
        if (p.down && p.y > TOP) target = { x: p.x, y: p.y };
        if (input.pressed('a')) doBark();
        let ax = 0, ay = 0;
        if (input.held('left')) ax -= 1;
        if (input.held('right')) ax += 1;
        if (input.held('up')) ay -= 1;
        if (input.held('down')) ay += 1;
        if (ax || ay) { target = null; dog.vx += ax * 0.6; dog.vy += ay * 0.6; }
        else if (target) {
          const dx = target.x - dog.x, dy = target.y - dog.y, d = Math.hypot(dx, dy);
          if (d > 4) { dog.vx += (dx / d) * Math.min(0.7, d * 0.02); dog.vy += (dy / d) * Math.min(0.7, d * 0.02); }
        }
        dog.vx *= 0.86; dog.vy *= 0.86;
        dog.x = Math.max(10, Math.min(W - 10, dog.x + dog.vx));
        dog.y = Math.max(TOP + 10, Math.min(H - 10, dog.y + dog.vy));
        if (Math.hypot(dog.vx, dog.vy) > 0.3) dog.a = Math.atan2(dog.vy, dog.vx);
        for (const [tx, ty, tr] of level.trees) { const d = Math.hypot(dog.x - tx, dog.y - ty); if (d < tr + 10) { dog.x = tx + ((dog.x - tx) / d) * (tr + 10); dog.y = ty + ((dog.y - ty) / d) * (tr + 10); } }
        for (const w of penWalls(level.pen)) pushOutOfSegment(dog, w, 10);
        if (bark > 0) bark--;
        if (barkCooldown > 0) barkCooldown--;

        // Hejno.
        for (const s of sheep) {
          let sx = 0, sy = 0, cx = 0, cy = 0, axs = 0, ays = 0, n = 0;
          for (const o of sheep) {
            if (o === s) continue;
            const dx = o.x - s.x, dy = o.y - s.y, d = Math.hypot(dx, dy);
            if (d > 70) continue;
            n++;
            cx += o.x; cy += o.y; axs += o.vx; ays += o.vy;
            if (d < 20 && d > 0) { sx -= (dx / d) * (20 - d) * 0.05; sy -= (dy / d) * (20 - d) * 0.05; }
          }
          let fx = sx, fy = sy;
          const penned = inPen(level.pen, s);
          if (n) {
            fx += (cx / n - s.x) * 0.0016 + (axs / n - s.vx) * 0.03;
            fy += (cy / n - s.y) * 0.0016 + (ays / n - s.vy) * 0.03;
          }
          const dx = s.x - dog.x, dy = s.y - dog.y, d = Math.hypot(dx, dy);
          const fear = s.panic > 0 ? 170 : 115;
          if (d < fear && d > 0) { const k = ((fear - d) / fear) * (s.panic > 0 ? 0.42 : 0.3); fx += (dx / d) * k; fy += (dy / d) * k; }
          // Klidná ovce se pase (jen trochu se hne).
          fx += rng.range(-0.03, 0.03);
          fy += rng.range(-0.03, 0.03);
          s.vx = (s.vx + fx) * (penned ? 0.86 : 0.92);
          s.vy = (s.vy + fy) * (penned ? 0.86 : 0.92);
          const sp = Math.hypot(s.vx, s.vy), max = s.panic > 0 ? 2.6 : 1.8;
          if (sp > max) { s.vx *= max / sp; s.vy *= max / sp; }
          s.x += s.vx; s.y += s.vy;
          if (s.panic > 0) s.panic--;
          s.x = Math.max(12, Math.min(W - 12, s.x));
          s.y = Math.max(TOP + 12, Math.min(H - 12, s.y));
          for (const [tx, ty, tr] of level.trees) { const dd = Math.hypot(s.x - tx, s.y - ty); if (dd < tr + 9) { s.x = tx + ((s.x - tx) / dd) * (tr + 9); s.y = ty + ((s.y - ty) / dd) * (tr + 9); } }
          if (level.pond) {
            const [px, py, pw, ph] = level.pond;
            if (s.x > px - 8 && s.x < px + pw + 8 && s.y > py - 8 && s.y < py + ph + 8) {
              const opts = [[s.x - (px - 8), -1, 0], [px + pw + 8 - s.x, 1, 0], [s.y - (py - 8), 0, -1], [py + ph + 8 - s.y, 0, 1]] as const;
              const [depth, ox, oy] = [...opts].sort((a, b) => a[0] - b[0])[0]!;
              s.x += ox * depth; s.y += oy * depth;
            }
          }
          for (const w of penWalls(level.pen)) pushOutOfSegment(s, w, 9);
        }
        if (level.pond) {
          const [px, py, pw, ph] = level.pond;
          if (dog.x > px && dog.x < px + pw && dog.y > py && dog.y < py + ph) { dog.vx *= 0.7; dog.vy *= 0.7; }
        }
        const inside = sheep.filter((s) => inPen(level.pen, s)).length;
        if (inside === sheep.length) {
          const seconds = (api.ticks() - levelStart) / 60;
          const stars = starsFor(seconds, level.par, level.par * 2);
          total += Math.round(seconds * 1000);
          ctx.emit({ type: 'level', index, stars });
          ctx.audio.play('clear');
          api.juice.float(W / 2, H / 2, `${level.name}: hotovo!`, herniPaleta.zluta, 30);
          done = 110;
        }
        api.score(total + api.ticks() - levelStart);
      },
      draw(c, t) {
        drawField(c, level, t);
        sheep.forEach((s, k) => drawSheep(c, s, t, k));
        drawDog(c, dog.x, dog.y, dog.a, bark);
        const inside = sheep.filter((s) => inPen(level.pen, s)).length;
        drawHeader(c, W, `${index + 1}. ${level.name} · v ohradě ${inside}/${sheep.length}`, formatTime(((api.ticks() - levelStart) * 1000) / 60), ctx.theme);
        if (index === 0 && api.ticks() - levelStart < 300) {
          c.fillStyle = 'rgba(2,6,23,0.6)';
          c.fillRect(W / 2 - 220, H - 48, 440, 32);
          c.fillStyle = '#F8FAFC';
          c.font = '600 14px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Drž prst / myš — pes běží za ním. Ovce utíkají od psa.', W / 2, H - 27);
        }
      },
    };
  });
}

let attract: { sheep: Sheep[]; rng: Rng } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract) { const rng = createRng('ovcak'); attract = { sheep: placeSheep(LEVELS[6]!, rng), rng }; }
  const dog = { x: W / 2 + Math.cos(t * 0.6) * 260, y: H / 2 + Math.sin(t * 0.6) * 170 };
  for (const s of attract.sheep) {
    const dx = s.x - dog.x, dy = s.y - dog.y, d = Math.hypot(dx, dy);
    if (d < 120) { s.vx += (dx / d) * 0.2; s.vy += (dy / d) * 0.2; }
    s.vx += (W / 2 - s.x) * 0.0004; s.vy += (H / 2 - s.y) * 0.0004;
    s.vx *= 0.93; s.vy *= 0.93; s.x += s.vx; s.y += s.vy;
  }
  c.save();
  c.scale(canvas.width / W, canvas.height / H);
  drawField(c, LEVELS[6]!, t);
  attract.sheep.forEach((s, k) => drawSheep(c, s, t, k));
  drawDog(c, dog.x, dog.y, t * 0.6 + Math.PI / 2, 0);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
