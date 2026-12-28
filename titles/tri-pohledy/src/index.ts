/**
 * Tři pohledy — vlevo půdorys: klik přidá kostku (s „Ubírat" ubere).
 * Uprostřed 3D stavba, vpravo výkresy a jak se s nimi tvoje stavba shoduje.
 */

import {
  box, compose, mat4, mount3DGame, hudText, withAttractRenderer, drawButton, clickedButton, hitRect, starsFor, herniPaleta, paleta,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type Renderer3D, type Mesh, type Vec3, type TouchControls,
} from '@vevit-games/engine';
import { LEVEL_COUNT, puzzle, sameViews, views, type Puzzle, type Views } from '@vevit-games/rules/tri-pohledy';
import { manifest } from './manifest.js';

export { manifest };

const W = 820;
const H = 540;
const LEVEL_COLORS = ['#60A5FA', '#34D399', '#FBBF24', '#F87171', '#A78BFA', '#F472B6'];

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

function drawStack(r: Renderer3D, cube: Mesh, heights: number[], size: number, ghost?: number[]): void {
  const byLevel: number[][] = LEVEL_COLORS.map(() => []);
  const local = mat4();
  const off = (size - 1) / 2;
  heights.forEach((h, i) => {
    const x = (i % size) - off, z = Math.floor(i / size) - off;
    for (let y = 0; y < h; y++) byLevel[y % LEVEL_COLORS.length]!.push(...compose(local, [x, y + 0.5, z], [0, 0, 0], 0.94));
  });
  byLevel.forEach((list, k) => { if (list.length) r.drawInstanced(cube, new Float32Array(list), { color: LEVEL_COLORS[k]! }); });
  if (ghost) {
    const list: number[] = [];
    ghost.forEach((h, i) => { if (h > 0 && heights[i] === 0) list.push(...compose(local, [(i % size) - off, 0.02, Math.floor(i / size) - off], [0, 0, 0], [0.94, 0.04, 0.94])); });
    if (list.length) r.drawInstanced(cube, new Float32Array(list), { color: '#94A3B8', alpha: 0.35 });
  }
  r.draw(cube, compose(local, [0, -0.08, 0], [0, 0, 0], [size + 0.4, 0.12, size + 0.4]), { color: paleta.pult });
}

const cam = (size: number, yaw: number): { eye: Vec3; target: Vec3; fov: number } => {
  const d = size * 1.9 + 3;
  return { eye: [Math.sin(yaw) * d, size * 1.25 + 2, Math.cos(yaw) * d], target: [0, size * 0.32, 0], fov: 42 };
};

/** Panel jednoho pohledu: cílový obrys + shoda tvé stavby. */
function drawView(c: CanvasRenderingContext2D, title: string, x: number, y: number, cols: number, rows: number, cell: number, target: (col: number, row: number) => boolean, mine: (col: number, row: number) => boolean, muted: string): boolean {
  hudText(c, title, x, y - 10, 'left', 13, muted);
  let ok = true;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    const t = target(col, row), m = mine(col, row);
    if (t !== m) ok = false;
    const px = x + col * cell, py = y + row * cell;
    c.fillStyle = t ? (m ? '#3B82F6' : 'rgba(59,130,246,0.35)') : m ? 'rgba(248,113,113,0.85)' : 'rgba(30,41,59,0.85)';
    c.fillRect(px + 1, py + 1, cell - 2, cell - 2);
  }
  c.strokeStyle = ok ? herniPaleta.zelena : 'rgba(148,163,184,0.5)';
  c.lineWidth = ok ? 3 : 1;
  c.strokeRect(x - 2, y - 2, cols * cell + 4, rows * cell + 4);
  return ok;
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    r.setFog(60, 120);
    const cube = r.createMesh(box(1, 1, 1));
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
        if (input.held('l')) yaw -= 0.03;
        if (input.held('r')) yaw += 0.03;
        yaw += 0.002;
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
      render() {
        r.begin(cam(p.size, yaw), api.view.aspect);
        drawStack(r, cube, heights, p.size, p.views.top.map((t) => (t ? 1 : 0)));
      },
      hud(c) {
        const n = p.size;
        hudText(c, `Výkres ${level + 1}/${LEVEL_COUNT}`, 24, 24);
        hudText(c, `výška až ${p.max} · ${n}×${n}`, 24, 46, 'left', 13, '#CBD5E1');
        hudText(c, `${score}`, W - 20, 24, 'right');
        // Půdorys k úpravám.
        const cell = gridCell();
        c.fillStyle = 'rgba(2,6,23,0.75)';
        c.fillRect(GX - 10, GY - 30, Math.max(cell * n, 250) + 20, cell * n + 92);
        hudText(c, 'Půdorys (tvoje stavba)', GX, GY - 14, 'left', 13, '#CBD5E1');
        heights.forEach((h, i) => {
          const x = GX + (i % n) * cell, y = GY + Math.floor(i / n) * cell;
          c.fillStyle = h ? LEVEL_COLORS[(h - 1) % LEVEL_COLORS.length]! : '#1E293B';
          c.fillRect(x + 2, y + 2, cell - 4, cell - 4);
          if (h) hudText(c, String(h), x + cell / 2, y + cell / 2 + 1, 'center', Math.round(cell * 0.4), '#0F172A');
          if (i === cursor) { c.strokeStyle = '#F8FAFC'; c.lineWidth = 2; c.strokeRect(x + 1, y + 1, cell - 2, cell - 2); }
        });
        for (const b of buttons()) drawButton(c, b, ctx.theme);
        // Výkresy.
        const mine: Views = views(heights, n);
        const vc = Math.min(22, Math.floor(150 / Math.max(n, p.max)));
        const RX = W - 172;
        c.fillStyle = 'rgba(2,6,23,0.75)';
        c.fillRect(RX - 12, 70, 172, H - 90);
        let y = 100;
        const okTop = drawView(c, 'Shora', RX, y, n, n, vc, (col, row) => p.views.top[row * n + col]!, (col, row) => mine.top[row * n + col]!, '#CBD5E1');
        y += vc * n + 36;
        const okFront = drawView(c, 'Zepředu', RX, y, n, p.max, vc, (col, row) => p.views.front[col]! >= p.max - row, (col, row) => mine.front[col]! >= p.max - row, '#CBD5E1');
        y += vc * p.max + 36;
        const okSide = drawView(c, 'Zboku', RX, y, n, p.max, vc, (col, row) => p.views.side[n - 1 - col]! >= p.max - row, (col, row) => mine.side[n - 1 - col]! >= p.max - row, '#CBD5E1');
        const done = [okTop, okFront, okSide].filter(Boolean).length;
        hudText(c, `Shoda ${done}/3`, W / 2, H - 24, 'center', 15, done === 3 ? '#86EFAC' : '#E2E8F0');
        if (level === 0 && heights.every((h) => h === 0)) hudText(c, 'Klikáním do půdorysu stavíš sloupce kostek', W / 2, 70, 'center', 14, '#E2E8F0');
      },
    };
  });
}

let attractCube: Mesh | null = null;
let attractR: Renderer3D | null = null;
export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (attractR !== r) { attractR = r; attractCube = r.createMesh(box(1, 1, 1)); }
    const p = puzzle(10);
    r.setBackground(paleta.noc);
    r.setLight([-0.35, -1, -0.45], 1);
    r.setFog(60, 120);
    r.begin(cam(p.size, time * 0.4), aspect);
    drawStack(r, attractCube!, p.target, p.size);
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
