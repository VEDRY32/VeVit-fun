/**
 * Tři pohledy — vlevo půdorys: klik přidá kostku (s „Ubírat" ubere).
 * Uprostřed 3D stavba, vpravo výkresy a jak se s nimi tvoje stavba shoduje.
 */

import {
  block, clickedButton, createMotion, drawButton, herniPaleta, hitRect, hudText, mount3DGame, shade, starsFor, well, withAttractRenderer,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type Renderer3D, type TouchControls,
} from '@vevit-games/engine';
import { LEVEL_COUNT, puzzle, sameViews, views, type Puzzle, type Views } from '@vevit-games/rules/tri-pohledy';
import { manifest } from './manifest.js';
import { createMeshes, drawStudio, LEVEL_COLORS, prepare, type Meshes } from './render.js';

export { manifest };

const W = 820;
const H = 540;

export const keymap: Partial<Keymap> = { a: ['Space', 'Enter'], x: ['KeyX', 'Backspace'], l: ['KeyQ'], r: ['KeyE'] };
export const controlHints = [
  { action: 'pointer', label: 'Přidat kostku (v režimu Ubírat ubrat)', keys: 'klik do půdorysu' },
  { action: 'left', label: 'Kurzor / přidat / ubrat', keys: 'šipky, mezerník, X' },
  { action: 'l', label: 'Otočit pohled', keys: 'Q / E' },
];

export const touchControls: TouchControls = {
  left: [
    { action: 'l', label: 'Otočit', icon: '⟲' },
  ],
  right: [
    { action: 'r', label: 'Otočit', icon: '⟳' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'do půdorysu = přidat kostku' },
];

/** Panel jednoho pohledu: cílový obrys + shoda tvé stavby. */
function drawView(c: CanvasRenderingContext2D, title: string, x: number, y: number, cols: number, rows: number, cell: number, target: (col: number, row: number) => boolean, mine: (col: number, row: number) => boolean, muted: string): boolean {
  hudText(c, title, x, y - 10, 'left', 13, muted);
  let ok = true;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const t = target(col, row), m = mine(col, row);
    if (t !== m) ok = false;
    const px = x + col * cell, py = y + row * cell;
    c.fillStyle = t ? (m ? '#3FBF7F' : '#5F78A8') : m ? '#E5575C' : 'rgba(30,41,59,0.85)';
    c.fillRect(px + 1, py + 1, cell - 2, cell - 2);
    if (t !== m) {
      // Rozdíl má i značku: tečka chybí, křížek přebývá.
      c.strokeStyle = c.fillStyle = '#FFFFFF';
      c.lineWidth = 1.6;
      c.beginPath();
      if (t) { c.arc(px + cell / 2, py + cell / 2, cell * 0.1, 0, Math.PI * 2); c.fill(); }
      else { const q = cell * 0.26; c.moveTo(px + q, py + q); c.lineTo(px + cell - q, py + cell - q); c.moveTo(px + cell - q, py + q); c.lineTo(px + q, py + cell - q); c.stroke(); }
    }
  }
  c.strokeStyle = ok ? herniPaleta.zelena : 'rgba(148,163,184,0.5)';
  c.lineWidth = ok ? 3 : 1;
  c.strokeRect(x - 2, y - 2, cols * cell + 4, rows * cell + 4);
  return ok;
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    prepare(r);
    const meshes = createMeshes(r);
    const motion = createMotion(ctx.theme.reducedMotion);
    let time = 0;
    let idle = 0;
    let level = Math.min(LEVEL_COUNT - 1, ctx.startLevel ?? 0);
    let p: Puzzle = puzzle(level);
    let heights = Array<number>(p.size * p.size).fill(0);
    let cursor = 0;
    let remove = false;
    let yaw = 0.6;
    let solved = 0;
    let levelStart = 0;
    let score = 0;

    const gridCell = (): number => Math.min(46, Math.floor(250 / p.size));
    const GX = 24, GY = 96;
    const buttons = (): CanvasButton[] => [
      { id: 'ubirat', label: remove ? '− Ubírat' : '+ Přidávat', x: GX, y: GY + gridCell() * p.size + 16, w: 120, h: 34, active: remove },
      { id: 'smazat', label: 'Smazat vše', x: GX + 130, y: GY + gridCell() * p.size + 16, w: 120, h: 34 },
    ];
    const change = (i: number, d: number): void => {
      const v = heights[i]! + d;
      if (v < 0 || v > p.max) { ctx.audio.play('error'); return; }
      heights[i] = v;
      if (d > 0) motion.play(`pad${i}`, 0.34);
      ctx.audio.play(d > 0 ? 'lock' : 'move');
      if (sameViews(views(heights, p.size), p.views)) {
        const seconds = (api.ticks() - levelStart) / 60;
        const par = p.size * p.size * 2.5;
        const stars = starsFor(seconds, par, par * 2);
        score += 100 + stars * 50;
        api.score(score);
        ctx.emit({ type: 'level', index: level, stars });
        ctx.audio.play('clear');
        api.juice.flash('#BBF7D0', 0.2);
        api.juice.float(W / 2, 110, 'Sedí!', herniPaleta.zelena, 36);
        solved = 100;
      }
    };
    const loadLevel = (l: number): void => {
      level = l;
      p = puzzle(level);
      heights = Array<number>(p.size * p.size).fill(0);
      cursor = 0;
      levelStart = api.ticks();
    };

    return {
      update() {
        if (api.isFinished()) return;
        const input = ctx.input;
        const turning = input.held('l') || input.held('r');
        if (input.held('l')) yaw -= 0.03;
        if (input.held('r')) yaw += 0.03;
        // Bez dotyku se pohled jen lehce houpe, stěny s výkresy zůstávají vidět.
        idle = turning ? 0 : idle + 1;
        if (idle > 180 && !ctx.theme.reducedMotion) yaw += Math.cos(idle / 260) * 0.0006;
        if (solved > 0) {
          if (--solved === 0) {
            if (level + 1 >= LEVEL_COUNT) { api.finish({ win: true, score, stats: { urovne: level + 1 } }); return; }
            loadLevel(level + 1);
            ctx.audio.play('levelUp');
          }
          return;
        }
        const n = p.size;
        if (input.repeated('left') && cursor % n > 0) cursor--;
        if (input.repeated('right') && cursor % n < n - 1) cursor++;
        if (input.repeated('up') && cursor >= n) cursor -= n;
        if (input.repeated('down') && cursor < n * (n - 1)) cursor += n;
        if (input.pressed('a')) change(cursor, 1);
        if (input.pressed('x')) change(cursor, -1);
        const ptr = input.pointer;
        if (!ptr.released) return;
        const b = clickedButton(ptr, buttons());
        if (b?.id === 'ubirat') { remove = !remove; ctx.audio.play('click'); return; }
        if (b?.id === 'smazat') { heights.fill(0); ctx.audio.play('rotate'); return; }
        const cell = gridCell();
        if (hitRect(ptr, GX, GY, cell * n, cell * n)) {
          const i = Math.floor((ptr.y - GY) / cell) * n + Math.floor((ptr.x - GX) / cell);
          cursor = i;
          change(i, remove ? -1 : 1);
        }
      },
      render(_time, { dt }) {
        time += dt;
        motion.tick(dt);
        drawStudio(r, meshes, {
          size: p.size, max: p.max, heights, mine: views(heights, p.size), goal: p.views, yaw: solved > 0 ? yaw + ((100 - solved) / 100) ** 2 * 1.2 : yaw,
          aspect: api.view.aspect, motion, cursor: solved > 0 ? -1 : cursor, time: ctx.theme.reducedMotion ? 0 : time, low: ctx.theme.lowQuality,
        });
      },
      hud(c) {
        const n = p.size;
        hudText(c, `Výkres ${level + 1}/${LEVEL_COUNT}`, 24, 24);
        hudText(c, `výška až ${p.max} · ${n}×${n}`, 24, 46, 'left', 13, '#CBD5E1');
        hudText(c, `${score}`, W - 20, 24, 'right');
        // Půdorys k úpravám.
        const cell = gridCell();
        block(c, GX - 10, GY - 32, 270, cell * n + 94, '#27334A', { radius: 14, depth: 5, gloss: 0 });
        hudText(c, 'Půdorys (tvoje stavba)', GX, GY - 14, 'left', 13, '#CBD5E1');
        heights.forEach((h, i) => {
          const x = GX + (i % n) * cell, y = GY + Math.floor(i / n) * cell;
          if (h) block(c, x + 3, y + 2, cell - 6, cell - 9, shade(LEVEL_COLORS[(h - 1) % LEVEL_COLORS.length]!, 0), { radius: 6, depth: 4 });
          else well(c, x + 2, y + 2, cell - 4, cell - 4, p.views.top[i] ? '#46597F' : '#18202F', 6);
          if (h) hudText(c, String(h), x + cell / 2, y + cell / 2 - 1, 'center', Math.round(cell * 0.42), '#0F172A');
          if (i === cursor) { c.strokeStyle = '#F8FAFC'; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, cell - 2, cell - 2); }
        });
        for (const b of buttons()) drawButton(c, b, ctx.theme);
        // Výkresy.
        const mine: Views = views(heights, n);
        const vc = Math.min(22, Math.floor(150 / Math.max(n, p.max)));
        const RX = W - 172;
        block(c, RX - 14, 70, 176, H - 92, '#27334A', { radius: 14, depth: 5, gloss: 0 });
        let y = 100;
        const okTop = drawView(c, 'Shora', RX, y, n, n, vc, (col, row) => p.views.top[row * n + col]!, (col, row) => mine.top[row * n + col]!, '#CBD5E1');
        y += vc * n + 36;
        const okFront = drawView(c, 'Zepředu', RX, y, n, p.max, vc, (col, row) => p.views.front[col]! >= p.max - row, (col, row) => mine.front[col]! >= p.max - row, '#CBD5E1');
        y += vc * p.max + 36;
        const okSide = drawView(c, 'Zboku', RX, y, n, p.max, vc, (col, row) => p.views.side[n - 1 - col]! >= p.max - row, (col, row) => mine.side[n - 1 - col]! >= p.max - row, '#CBD5E1');
        const done = [okTop, okFront, okSide].filter(Boolean).length;
        hudText(c, `Shoda ${done}/3 · zeleně sedí, modře chybí, červeně přebývá`, W / 2, H - 24, 'center', 14, done === 3 ? '#86EFAC' : '#E2E8F0');
        if (level === 0 && heights.every((h) => h === 0)) hudText(c, 'Klikáním do půdorysu stavíš sloupce kostek', W / 2, 70, 'center', 14, '#E2E8F0');
      },
    };
  });
}

let attractMeshes: Meshes | null = null;
let attractR: Renderer3D | null = null;
const show = createMotion(true);
export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (attractR !== r) { attractR = r; attractMeshes = createMeshes(r); }
    const p = puzzle(10);
    // Stavba roste po patrech a zase mizí.
    const level = Math.min(p.max, Math.floor(1 + (time * 0.8) % (p.max + 2)));
    const heights = p.target.map((h) => Math.min(h, level));
    prepare(r);
    drawStudio(r, attractMeshes!, { size: p.size, max: p.max, heights, mine: views(heights, p.size), goal: p.views, yaw: 0.65 + Math.sin(time * 0.4) * 0.35, aspect, motion: show, cursor: -1, time, low: false });
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
