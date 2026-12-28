/** Bublinář — míř myší / prstem a pusť, nebo šipkami a mezerníkem. Odraz od stěn pomáhá. */

import {
  mountCanvasGame, drawHeader, createParticles, herniPaleta, withAlpha, shade,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { COLS, colorsLeft, createGrid, EMPTY, get, isEmpty, isShifted, neighbors, place, pushRow, type Grid } from '@vevit-games/rules/bublinar';
import { manifest } from './manifest.js';

export { manifest };

const VW = 520;
const VH = 680;
const R = 20;
const D = R * 2;
const RH = D * 0.866;
const X0 = 20;
const Y0 = 52;
const SX = VW / 2;
const SY = VH - 58;
const DEATH = VH - 120;
const COLORS = [herniPaleta.cervena, herniPaleta.modra, herniPaleta.zelena, herniPaleta.zluta, herniPaleta.fialova, herniPaleta.tyrkys];
const MARKS = ['●', '▲', '■', '◆', '★', '✚'];

export const controlHints = [
  { action: 'pointer', label: 'Míření a výstřel', keys: 'táhni a pusť' },
  { action: 'left', label: 'Natočení', keys: '← →' },
  { action: 'a', label: 'Výstřel', keys: 'mezerník' },
];

export const touchHints = [
  { action: 'pointer', keys: 'táhni a pusť', label: 'míření a výstřel' },
];

const cellPos = (g: Grid, r: number, c: number): [number, number] => [X0 + R + c * D + (isShifted(g, r) ? R : 0), Y0 + R + r * RH];

function drawBubble(c: CanvasRenderingContext2D, x: number, y: number, color: number, colorblind: boolean, alpha = 1): void {
  const base = COLORS[color]!;
  c.globalAlpha = alpha;
  const g = c.createRadialGradient(x - R * 0.35, y - R * 0.35, 2, x, y, R);
  g.addColorStop(0, shade(base, 0.45));
  g.addColorStop(1, shade(base, -0.15));
  c.fillStyle = g;
  c.beginPath(); c.arc(x, y, R - 1, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.55)';
  c.beginPath(); c.arc(x - R * 0.35, y - R * 0.38, R * 0.2, 0, Math.PI * 2); c.fill();
  if (colorblind) {
    c.fillStyle = 'rgba(0,0,0,0.55)';
    c.font = '700 14px system-ui, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(MARKS[color]!, x, y + 1);
    c.textBaseline = 'alphabetic';
  }
  c.globalAlpha = 1;
}

function drawGrid(c: CanvasRenderingContext2D, g: Grid, colorblind: boolean): void {
  c.fillStyle = '#0F172A';
  c.fillRect(X0, Y0 - 8, COLS * D, VH - Y0);
  g.cells.forEach((row, r) => row.forEach((v, col) => { if (v !== EMPTY) { const [x, y] = cellPos(g, r, col); drawBubble(c, x, y, v, colorblind); } }));
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const rng = ctx.rng;
    const fx = createParticles(rng.fork('fx'), 500);
    const cb = ctx.theme.colorblind;
    let level = 1;
    let colorCount = 4;
    let grid = createGrid(rng, 6, colorCount);
    let angle = -Math.PI / 2;
    let current = rng.int(0, colorCount);
    let next = rng.int(0, colorCount);
    let shot: { x: number; y: number; vx: number; vy: number; color: number } | null = null;
    let misses = 0;
    let score = 0;
    let shots = 0;
    const falling: { x: number; y: number; vy: number; color: number }[] = [];

    const pickColor = (): number => { const left = colorsLeft(grid); return left.length ? rng.pick(left) : rng.int(0, colorCount); };
    const reload = (): void => {
      current = colorsLeft(grid).includes(next) ? next : pickColor();
      next = pickColor();
    };

    const land = (x: number, y: number, color: number): void => {
      // Nejbližší volné pole, které se drží stropu nebo jiné bubliny.
      let best: [number, number] | null = null;
      let bestD = Infinity;
      const rows = grid.cells.length + 1;
      for (let r = 0; r <= rows; r++) for (let col = 0; col < COLS; col++) {
        if (isShifted(grid, r) && col === COLS - 1) continue;
        if (get(grid, r, col) !== EMPTY) continue;
        if (r > 0 && !neighbors(grid, r, col).some(([nr, nc]) => get(grid, nr, nc) !== EMPTY)) continue;
        const [cx, cy] = cellPos(grid, r, col);
        const d = Math.hypot(cx - x, cy - y);
        if (d < bestD) { bestD = d; best = [r, col]; }
      }
      if (!best) return;
      const before = grid.cells.map((row) => [...row]);
      const res = place(grid, best[0], best[1], color);
      if (res.popped.length) {
        const gain = res.popped.length * 10 + res.dropped.length * res.dropped.length * 10;
        score += gain;
        const [px, py] = cellPos(grid, best[0], best[1]);
        api.juice.float(px, py, `+${gain}`, '#FDE68A', 16 + Math.min(12, res.dropped.length));
        for (const [pr, pc] of res.popped) { const [bx, by] = cellPos(grid, pr, pc); fx.emit({ x: bx, y: by, count: 8, color: COLORS[color]!, speed: 2.5, life: 26 }); }
        for (const [dr, dc] of res.dropped) { const [bx, by] = cellPos(grid, dr, dc); falling.push({ x: bx, y: by, vy: rng.range(-2, 0), color: before[dr]![dc]! }); }
        ctx.audio.play(res.dropped.length ? 'clear' : 'hit');
        if (res.dropped.length >= 4) api.juice.shake(4);
      } else {
        ctx.audio.play('lock');
        misses++;
        if (misses >= Math.max(3, 7 - level)) { misses = 0; pushRow(grid, rng, colorCount); ctx.audio.play('rotate'); api.juice.shake(3); }
      }
      if (isEmpty(grid)) {
        score += 500 * level;
        api.juice.float(VW / 2, VH / 2, `Čisto! +${500 * level}`, herniPaleta.zelena, 28);
        ctx.audio.play('levelUp');
        ctx.emit({ type: 'level', index: level - 1, stars: 3 });
        level++;
        colorCount = Math.min(COLORS.length, 3 + Math.ceil(level / 2));
        grid = createGrid(rng, Math.min(10, 5 + level), colorCount);
        misses = 0;
      }
      api.score(score);
      reload();
      const lowest = grid.cells.reduce((m, row, r) => (row.some((v) => v !== EMPTY) ? r : m), -1);
      if (lowest >= 0 && cellPos(grid, lowest, 0)[1] + R > DEATH) api.finish({ win: false, score, stats: { uroven: level, vystrely: shots } });
    };

    return {
      update() {
        fx.update();
        for (const f of falling) { f.vy += 0.4; f.y += f.vy; }
        while (falling.length && falling[0]!.y > VH + 30) falling.shift();
        if (api.isFinished()) return;
        const input = ctx.input;
        const p = input.pointer;
        if (input.held('left')) angle -= 0.03;
        if (input.held('right')) angle += 0.03;
        if (p.down || p.released) angle = Math.atan2(Math.min(p.y, SY - 10) - SY, p.x - SX);
        angle = Math.max(-Math.PI + 0.12, Math.min(-0.12, angle));
        if (!shot && ((p.released && p.y < SY + 30) || input.pressed('a'))) {
          shot = { x: SX, y: SY, vx: Math.cos(angle) * 11, vy: Math.sin(angle) * 11, color: current };
          shots++;
          ctx.audio.play('move');
        }
        if (!shot) return;
        for (let k = 0; k < 4 && shot; k++) {
          shot.x += shot.vx / 4;
          shot.y += shot.vy / 4;
          if (shot.x < X0 + R) { shot.x = X0 + R; shot.vx = -shot.vx; ctx.audio.play('tick'); }
          if (shot.x > X0 + COLS * D - R) { shot.x = X0 + COLS * D - R; shot.vx = -shot.vx; ctx.audio.play('tick'); }
          let hit = shot.y <= Y0 + R;
          if (!hit) {
            grid.cells.forEach((row, r) => row.forEach((v, col) => {
              if (hit || v === EMPTY) return;
              const [x, y] = cellPos(grid, r, col);
              if (Math.hypot(x - shot!.x, y - shot!.y) < D * 0.82) hit = true;
            }));
          }
          if (hit) { const s = shot; shot = null; land(s.x, s.y, s.color); }
        }
      },
      draw(c) {
        c.fillStyle = '#020617';
        c.fillRect(0, 0, VW, VH);
        drawGrid(c, grid, cb);
        c.strokeStyle = withAlpha(herniPaleta.cervena, 0.5);
        c.setLineDash([6, 6]);
        c.beginPath(); c.moveTo(X0, DEATH); c.lineTo(X0 + COLS * D, DEATH); c.stroke();
        c.setLineDash([]);
        for (const f of falling) drawBubble(c, f.x, f.y, f.color, false, 0.8);
        // Mířidlo s jedním odrazem.
        if (!api.isFinished()) {
          c.strokeStyle = 'rgba(255,255,255,0.35)';
          c.setLineDash([4, 8]);
          c.lineWidth = 2;
          c.beginPath();
          let x = SX, y = SY, vx = Math.cos(angle), vy = Math.sin(angle);
          c.moveTo(x, y);
          for (let s = 0; s < 70; s++) {
            x += vx * 8; y += vy * 8;
            if (x < X0 + R || x > X0 + COLS * D - R) { vx = -vx; c.lineTo(x, y); }
            if (y < Y0 + R) break;
          }
          c.lineTo(x, y);
          c.stroke();
          c.setLineDash([]);
          drawBubble(c, SX, SY, current, cb);
          drawBubble(c, SX + 70, SY + 14, next, cb, 0.7);
        }
        if (shot) drawBubble(c, shot.x, shot.y, shot.color, cb);
        fx.render(c);
        drawHeader(c, VW, `Skóre ${score}`, `Úroveň ${level} · strop za ${Math.max(3, 7 - level) - misses}`, ctx.theme);
      },
    };
  });
}

let attract: Grid | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract) attract = createGrid(createRng('bublinar-ukazka'), 7, 5);
  c.save();
  c.scale(canvas.width / VW, canvas.height / VH);
  c.fillStyle = '#020617';
  c.fillRect(0, 0, VW, VH);
  drawGrid(c, attract, false);
  const a = -Math.PI / 2 + Math.sin(t) * 0.8;
  c.strokeStyle = 'rgba(255,255,255,0.4)';
  c.setLineDash([4, 8]);
  c.lineWidth = 3;
  c.beginPath(); c.moveTo(SX, SY); c.lineTo(SX + Math.cos(a) * 300, SY + Math.sin(a) * 300); c.stroke();
  c.setLineDash([]);
  drawBubble(c, SX, SY, Math.floor(t) % 5, false);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
