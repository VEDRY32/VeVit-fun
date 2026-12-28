/** Bublinář — míř myší / prstem a pusť, nebo šipkami a mezerníkem. Odraz od stěn pomáhá. */

import {
  mountCanvasGame, drawHeader, createParticles, createMotion, ease, herniPaleta, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { COLS, colorsLeft, createGrid, EMPTY, get, isEmpty, isShifted, neighbors, place, pushRow, type Grid } from '@vevit-games/rules/bublinar';
import { manifest } from './manifest.js';
import { COLORS, R, drawAim, drawBubble, drawCannon, drawPop, drawTank } from './render.js';

export { manifest };

const VW = 520;
const VH = 680;
const D = R * 2;
const RH = D * 0.866;
const X0 = 20;
const Y0 = 52;
const SX = VW / 2;
const SY = VH - 58;
const DEATH = VH - 120;
const NEXT = { x: SX + 92, y: SY + 24 };

export const controlHints = [
  { action: 'pointer', label: 'Míření a výstřel', keys: 'táhni a pusť' },
  { action: 'left', label: 'Natočení', keys: '← →' },
  { action: 'a', label: 'Výstřel', keys: 'mezerník' },
  { action: 'b', label: 'Prohodit bubliny', keys: 'X / klik na další' },
];

export const keymap: Partial<Keymap> = { a: ['Space', 'ArrowUp'], b: ['KeyX', 'ArrowDown'] };

export const touchHints = [
  { action: 'pointer', keys: 'táhni a pusť', label: 'míření a výstřel' },
  { action: 'pointer', keys: 'ťukni na další', label: 'prohodí bubliny' },
];

const cellPos = (g: Grid, r: number, c: number): [number, number] => [X0 + R + c * D + (isShifted(g, r) ? R : 0), Y0 + R + r * RH];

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
    const falling: { x: number; y: number; vx: number; vy: number; color: number; bounced: boolean }[] = [];
    let pops: { x: number; y: number; color: number; age: number }[] = [];
    const motion = createMotion(ctx.theme.reducedMotion);
    /** Směr a síla zachvění sousedů po dopadu. */
    const wobble = new Map<string, [number, number]>();
    let trail: { x: number; y: number }[] = [];
    let chain = 0;

    const pickColor = (): number => { const left = colorsLeft(grid); return left.length ? rng.pick(left) : rng.int(0, colorCount); };
    const reload = (): void => {
      current = colorsLeft(grid).includes(next) ? next : pickColor();
      next = pickColor();
    };

    /** Volné pole pro bublinu, která narazila do `hit` (nebo do stropu). */
    const slot = (x: number, y: number, hit: [number, number] | null): [number, number] | null => {
      const free: [number, number][] = hit
        ? neighbors(grid, hit[0], hit[1])
        : Array.from({ length: COLS - (isShifted(grid, 0) ? 1 : 0) }, (_, col) => [0, col] as [number, number]);
      let best: [number, number] | null = null;
      let bestD = Infinity;
      for (const [r, col] of free) {
        if (get(grid, r, col) !== EMPTY) continue;
        const [cx, cy] = cellPos(grid, r, col);
        const d = Math.hypot(cx - x, cy - y);
        if (d < bestD) { bestD = d; best = [r, col]; }
      }
      return best;
    };
    /** Do čeho bublina na daném místě naráží: pole, strop, nebo nic. */
    const touch = (x: number, y: number): { cell: [number, number] | null } | null => {
      let best: [number, number] | null = null;
      let bestD = D * 0.84;
      const near = Math.round((y - Y0 - R) / RH);
      for (let r = Math.max(0, near - 2); r <= near + 2; r++) grid.cells[r]?.forEach((v, col) => {
        if (v === EMPTY) return;
        const [cx, cy] = cellPos(grid, r, col);
        const d = Math.hypot(cx - x, cy - y);
        if (d < bestD) { bestD = d; best = [r, col]; }
      });
      return best ? { cell: best } : y <= Y0 + R ? { cell: null } : null;
    };
    /** Dráha výstřelu s odrazy; stejný výpočet jako let, takže náhled nelže. */
    const path = (): { points: { x: number; y: number }[]; end: { x: number; y: number } | null } => {
      let x = SX, y = SY, vx = Math.cos(angle) * 2.75;
      const vy = Math.sin(angle) * 2.75;
      const points = [{ x, y }];
      for (let k = 0; k < 900; k++) {
        x += vx; y += vy;
        if (x < X0 + R || x > X0 + COLS * D - R) { x = x < X0 + R ? X0 + R : X0 + COLS * D - R; vx = -vx; points.push({ x, y }); }
        const hit = touch(x, y);
        if (!hit) continue;
        points.push({ x, y });
        const cell = slot(x, y, hit.cell);
        const end = cell ? cellPos(grid, cell[0], cell[1]) : null;
        return { points, end: end ? { x: end[0], y: end[1] } : null };
      }
      return { points, end: null };
    };

    const land = (x: number, y: number, color: number, hit: [number, number] | null): void => {
      const best = slot(x, y, hit);
      if (!best) return;
      const before = grid.cells.map((row) => [...row]);
      const [lx, ly] = cellPos(grid, best[0], best[1]);
      wobble.clear();
      grid.cells.forEach((row, r) => row.forEach((v, col) => {
        if (v === EMPTY) return;
        const [cx, cy] = cellPos(grid, r, col);
        const d = Math.hypot(cx - lx, cy - ly);
        if (d > 0 && d < D * 2.4) wobble.set(`${r},${col}`, [((cx - lx) / d) * (7 - d / 18), ((cy - ly) / d) * (7 - d / 18)]);
      }));
      motion.play('chveni', 0.42);
      const res = place(grid, best[0], best[1], color);
      if (res.popped.length) {
        chain++;
        const gain = (res.popped.length * 10 + res.dropped.length * res.dropped.length * 10) * Math.min(4, chain);
        score += gain;
        const [px, py] = cellPos(grid, best[0], best[1]);
        api.juice.float(px, py, chain > 1 ? `+${gain} série ×${Math.min(4, chain)}` : `+${gain}`, '#FDE68A', 16 + Math.min(12, res.dropped.length));
        for (const [pr, pc] of res.popped) { const [bx, by] = cellPos(grid, pr, pc); pops.push({ x: bx, y: by, color, age: -Math.round(Math.hypot(bx - px, by - py) / 11) }); fx.emit({ x: bx, y: by, count: 7, color: COLORS[color]!, speed: 2.5, life: 26, size: 4, gravity: 0.08, shape: 'kruh' }); }
        for (const [dr, dc] of res.dropped) { const [bx, by] = cellPos(grid, dr, dc); falling.push({ x: bx, y: by, vx: rng.range(-1.6, 1.6), vy: rng.range(-2.4, 0), color: before[dr]![dc]!, bounced: false }); }
        ctx.audio.play(res.dropped.length ? 'clear' : 'hit');
        if (res.dropped.length >= 4) api.juice.shake(4);
      } else {
        ctx.audio.play('place');
        chain = 0;
        misses++;
        if (misses >= Math.max(3, 7 - level)) { misses = 0; pushRow(grid, rng, colorCount); wobble.clear(); motion.play('strop', 0.35); ctx.audio.play('slide'); api.juice.shake(3); }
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
        for (const f of falling) {
          f.vy += 0.4; f.x += f.vx; f.y += f.vy;
          if (f.x < X0 + R || f.x > X0 + COLS * D - R) { f.vx = -f.vx * 0.8; f.x = Math.max(X0 + R, Math.min(X0 + COLS * D - R, f.x)); }
          // Odskok od kopule děla.
          const dx = f.x - SX, dy = f.y - SY - 14, d = Math.hypot(dx, dy) || 1;
          if (!f.bounced && d < 58 && f.vy > 0) { f.bounced = true; f.vx = (dx / d) * 4; f.vy = -Math.abs(f.vy) * 0.5; ctx.audio.play('bounce', 1.2); }
        }
        for (let k = falling.length - 1; k >= 0; k--) if (falling[k]!.y > VH + 30) falling.splice(k, 1);
        for (const q of pops) q.age++;
        pops = pops.filter((q) => q.age < 16);
        if (api.isFinished()) return;
        const input = ctx.input;
        const p = input.pointer;
        if (input.held('left')) angle -= 0.03;
        if (input.held('right')) angle += 0.03;
        const onNext = p.x > NEXT.x - 30 && p.y > NEXT.y - 30;
        if (!shot && (input.pressed('b') || (p.released && onNext))) { const k = current; current = next; next = k; motion.play('vymena', 0.22); ctx.audio.play('click'); return; }
        if ((p.down || p.released) && !onNext) angle = Math.atan2(Math.min(p.y, SY - 10) - SY, p.x - SX);
        angle = Math.max(-Math.PI + 0.12, Math.min(-0.12, angle));
        if (!shot && ((p.released && !onNext && p.y < SY + 30) || input.pressed('a'))) {
          shot = { x: SX, y: SY, vx: Math.cos(angle) * 11, vy: Math.sin(angle) * 11, color: current };
          shots++;
          trail = [];
          motion.play('vystrel', 0.22);
          ctx.audio.play('shoot', 0.8);
        }
        if (!shot) return;
        trail.push({ x: shot.x, y: shot.y });
        if (trail.length > 7) trail.shift();
        for (let k = 0; k < 4 && shot; k++) {
          shot.x += shot.vx / 4;
          shot.y += shot.vy / 4;
          if (shot.x < X0 + R) { shot.x = X0 + R; shot.vx = -shot.vx; ctx.audio.play('bounce', 1.5); }
          if (shot.x > X0 + COLS * D - R) { shot.x = X0 + COLS * D - R; shot.vx = -shot.vx; ctx.audio.play('bounce', 1.5); }
          const hit = touch(shot.x, shot.y);
          if (hit) { const s = shot; shot = null; land(s.x, s.y, s.color, hit.cell); }
        }
      },
      draw(c, time, { alpha, dt }) {
        motion.tick(dt);
        const still = ctx.theme.reducedMotion;
        const k = alpha - 1;
        drawTank(c, VW, VH, X0, Y0 - 6, COLS * D, still ? 0 : time);
        const lowest = grid.cells.length ? cellPos(grid, grid.cells.length - 1, 0)[1] + R : 0;
        const danger = lowest > DEATH - RH * 2.5;
        c.strokeStyle = withAlpha(herniPaleta.cervena, danger ? 0.6 + 0.35 * Math.sin(time * 7) : 0.45);
        c.lineWidth = 2;
        c.setLineDash([8, 7]);
        c.beginPath(); c.moveTo(X0, DEATH); c.lineTo(X0 + COLS * D, DEATH); c.stroke();
        c.setLineDash([]);
        // Nová řada shora přijede, sousedé dopadu se zachvějí.
        const drop = motion.running('strop') ? -RH * (1 - ease.out(motion.t('strop'))) : 0;
        const shiver = motion.running('chveni') ? Math.sin(motion.t('chveni') * Math.PI * 3) * (1 - motion.t('chveni')) : 0;
        c.save();
        c.beginPath(); c.rect(X0, Y0, COLS * D, VH); c.clip();
        grid.cells.forEach((row, r) => row.forEach((v, col) => {
          if (v === EMPTY) return;
          const [x, y] = cellPos(grid, r, col);
          const w = shiver ? wobble.get(`${r},${col}`) : undefined;
          drawBubble(c, x + (w ? w[0] * shiver : 0), y + drop + (w ? w[1] * shiver : 0), v, cb);
        }));
        c.restore();
        for (const q of pops) if (q.age >= 0) drawPop(c, q.x, q.y, q.color, Math.min(1, (q.age + alpha) / 16)); else drawBubble(c, q.x, q.y, q.color, cb);
        for (const f of falling) drawBubble(c, f.x + f.vx * k, f.y + f.vy * k, f.color, false);
        if (!api.isFinished() && !shot) { const aim = path(); drawAim(c, aim.points, current, still ? 0 : time, aim.end); }
        drawCannon(c, SX, SY, angle, motion.running('vystrel') ? 1 - motion.t('vystrel') : 0);
        const swap = motion.running('vymena') ? 1 - ease.out(motion.t('vymena')) : 0;
        if (!shot) drawBubble(c, SX + (NEXT.x - SX) * swap, SY + (NEXT.y - SY) * swap, current, cb, 1 - swap * 0.2);
        drawBubble(c, NEXT.x + (SX - NEXT.x) * swap, NEXT.y + (SY - NEXT.y) * swap, next, cb, 0.8 + swap * 0.2);
        c.font = '600 11px Inter, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillStyle = 'rgba(255,255,255,0.65)';
        c.fillText('další ⇄', NEXT.x, NEXT.y + 30);
        if (shot) {
          trail.forEach((q, i) => drawBubble(c, q.x, q.y, shot!.color, false, 0.4 + i * 0.07, 0.08 + i * 0.04));
          drawBubble(c, shot.x + shot.vx * k, shot.y + shot.vy * k, shot.color, cb);
        }
        // Kolik minutí zbývá do posunu stropu.
        const limit = Math.max(3, 7 - level);
        for (let i = 0; i < limit; i++) { c.fillStyle = i < limit - misses ? herniPaleta.tyrkys : 'rgba(255,255,255,0.16)'; c.beginPath(); c.arc(X0 + 14 + i * 14, VH - 18, 4.5, 0, Math.PI * 2); c.fill(); }
        c.textAlign = 'left';
        c.fillStyle = 'rgba(255,255,255,0.65)';
        c.fillText('do posunu stropu', X0 + 9, VH - 31);
        fx.render(c, alpha);
        drawHeader(c, VW, `Skóre ${score}`, chain > 1 ? `Úroveň ${level} · série ×${Math.min(4, chain)}` : `Úroveň ${level}`, ctx.theme);
      },
    };
  });
}

let attract: Grid | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract) attract = createGrid(createRng('bublinar-ukazka'), 4, 5);
  c.save();
  const scale = canvas.width / VW;
  const h = canvas.height / scale;
  const gun = h - 34;
  c.scale(scale, scale);
  const grid = attract;
  drawTank(c, VW, h, X0, Y0 - 6, COLS * D, t);
  grid.cells.forEach((row, r) => row.forEach((v, col) => { if (v !== EMPTY) { const [x, y] = cellPos(grid, r, col); drawBubble(c, x, y, v, false); } }));
  const a = -Math.PI / 2 + Math.sin(t * 0.8) * 0.7;
  const color = Math.floor(t / 2) % 5;
  const reach = (gun - Y0 - 4 * RH - R) / -Math.sin(a);
  drawAim(c, [{ x: SX, y: gun }, { x: SX + Math.cos(a) * reach, y: gun + Math.sin(a) * reach }], color, t, null);
  drawCannon(c, SX, gun, a, 0);
  drawBubble(c, SX, gun, color, false);
  c.restore();
}

export const hintAnchor = 'vlevo-nahore' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints, hintAnchor };
