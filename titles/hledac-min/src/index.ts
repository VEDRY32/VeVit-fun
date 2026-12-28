/** Hledač min — moderní vyvýšené dlaždice, čísla v paletě ověřené pro barvoslepé. */

import {
  backdrop, block, createLoop, createStage, createSurface, ease, herniPaleta, roundRect, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createHledacMin, DIFFICULTIES, type HledacConfig } from '@vevit-games/rules/hledac-min';
import { manifest } from './manifest.js';
import { drawBoard, drawDug, drawFlag, drawMine, drawNumber, drawQuestion, drawTile, toneOf } from './render.js';

const VIEW_W = 620;
const VIEW_H = 640;
const HEADER = 56;
/** Jak dlouho podržet prst, než položí vlajku (kroky po 1/60 s). */
const LONG_PRESS = 21;

const CONFIGS: Record<string, Partial<HledacConfig>> = {
  zacatecnik: DIFFICULTIES.zacatecnik,
  pokrocily: DIFFICULTIES.pokrocily,
  expert: DIFFICULTIES.expert,
  'bez-hadani': { ...DIFFICULTIES.zacatecnik, noGuessing: true },
  // Denní výzva: pro všechny stejné pokročilé pole bez nutnosti hádat.
  denni: { ...DIFFICULTIES.pokrocily, noGuessing: true },
};

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
  a: ['Space'], b: ['KeyF'],
};

export const controlHints = [
  { action: 'pointer', label: 'Odkrýt pole', keys: 'klik' },
  { action: 'b', label: 'Vlajka', keys: 'pravý klik / F' },
  { action: 'left', label: 'Kurzor', keys: '← ↑ → ↓' },
  { action: 'a', label: 'Odkrýt kurzorem', keys: 'mezerník' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'y', label: 'Vlajka / odkrýt', icon: '⚑', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'odkrýt pole' },
  { action: 'pointer', keys: 'podrž', label: 'položit vlajku' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  backdrop(c, width, height, { top: '#22364A', bottom: '#0C141E', light: '#9FD0FF', pattern: 'tecky', cell: 26 });
  const cols = 10, rows = 6, cell = Math.min(width / (cols + 0.6), height / (rows + 0.6)), ox = (width - cols * cell) / 2, oy = (height - rows * cell) / 2;
  drawBoard(c, ox, oy, cols * cell, rows * cell);
  // Skutečné počty kolem pevně rozmístěných min; odkrývá se od středu ve vlně.
  const mines = [2, 7, 13, 28, 39, 41, 46, 50, 58], wave = Math.min(7.5, (t * 2.2) % 11);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const px = ox + x * cell, py = oy + y * cell, i = y * cols + x, mine = mines.includes(i), k = Math.max(0, Math.min(1, (wave - Math.hypot(x - 4.6, y - 2.6)) * 1.6));
    const count = mines.filter((m) => m !== i && Math.abs((m % cols) - x) <= 1 && Math.abs(Math.floor(m / cols) - y) <= 1).length;
    drawDug(c, px, py, cell); if (!mine) drawNumber(c, count, px, py, cell);
    if (mine || k < 1) { c.save(); if (!mine) { c.globalAlpha = 1 - k; c.translate(px + cell / 2, py + cell / 2 - k * cell * 0.3); c.scale(1 - k * 0.3, 1 - k * 0.3); c.translate(-px - cell / 2, -py - cell / 2); } drawTile(c, px, py, cell, 0, toneOf(x, y)); c.restore(); if (mine && k > 0) drawFlag(c, px, py, cell, k, t); }
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;
  const stage = createStage(ctx, VIEW_W, VIEW_H);
  const config = CONFIGS[ctx.mode] ?? DIFFICULTIES.zacatecnik;

  const makeGame = () => createHledacMin(ctx.seed, config);
  let game = makeGame();
  let finished = false;
  let overTicks = 0;

  // Dotykový režim: přepínač určuje, jestli tap odkrývá, nebo dává vlajku.
  let flagMode = false;
  let cursorX = 0;
  let cursorY = 0;
  let showCursor = false;

  /**
   * Prst na ploše. Pole se odkryje až při zvednutí a do té doby ho jde
   * posunutím změnit; `held` znamená, že podržení už položilo vlajku.
   */
  let press: {
    id: number; start: { x: number; y: number }; cell: { x: number; y: number } | null;
    ticks: number; moved: boolean; held: boolean;
  } | null = null;

  const cell = Math.min(
    (VIEW_W - 36) / game.config.width,
    (VIEW_H - HEADER - 36) / game.config.height,
  );
  const boardW = cell * game.config.width;
  const boardH = cell * game.config.height;
  const originX = (VIEW_W - boardW) / 2;
  const originY = HEADER + (VIEW_H - HEADER - boardH) / 2;

  const toCell = (px: number, py: number): { x: number; y: number } | null => {
    const x = Math.floor((px - originX) / cell);
    const y = Math.floor((py - originY) / cell);
    if (x < 0 || y < 0 || x >= game.config.width || y >= game.config.height) return null;
    return { x, y };
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play(game.state.won ? 'win' : 'lose');
    if (game.state.won) stage.celebrate();
    const durationMs = game.elapsedMs();
    if (game.state.won) {
      void ctx.scores.submit({
        runId: null, mode: ctx.mode, score: durationMs, durationMs,
        stats: { miny: game.config.mines },
      });
      ctx.emit({ type: 'win', score: durationMs, durationMs });
    } else {
      ctx.emit({ type: 'gameover', score: durationMs, durationMs });
    }
  };

  /** Čas, kdy se změna pole ukáže; odkrývání se šíří od místa kliknutí. */
  const total = game.config.width * game.config.height;
  const shown = game.state.cells.slice();
  const changedAt = new Float64Array(total).fill(-9);
  const boomed = new Set<number>();
  let source = 0;
  let hover = -1;

  /** Porovná pole se stavem na obraze a novým změnám naplánuje animaci. */
  const sync = (): void => {
    const { cells, explodedAt, counts } = game.state;
    const sx = source % game.config.width, sy = Math.floor(source / game.config.width);
    let opened = 0;
    for (let i = 0; i < total; i++) {
      if (cells[i] === shown[i]) continue;
      const far = Math.hypot((i % game.config.width) - sx, Math.floor(i / game.config.width) - sy);
      const flag = cells[i] === 'flagged' || cells[i] === 'hidden' || cells[i] === 'question';
      changedAt[i] = stage.time + (flag || ctx.theme.reducedMotion ? 0 : counts[i] === -1 ? 0.25 + far * 0.09 : far * 0.028);
      if (explodedAt === i) changedAt[i] = stage.time;
      if (cells[i] === 'revealed') opened++;
      shown[i] = cells[i]!;
    }
    if (explodedAt === null && opened > 6) ctx.audio.play('whoosh', 1.3);
  };

  const drawCells = (c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number): void => {
    const cursor = showCursor ? game.index(cursorX, cursorY) : hover;
    // Při najetí na číslo se prosvítí skrytá pole kolem něj.
    const near = cursor >= 0 && game.state.cells[cursor] === 'revealed' && game.state.counts[cursor]! > 0 ? game.neighbours(cursor) : [];
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = game.index(x, y), state = game.state.cells[i]!, px = originX + x * cell, py = originY + y * cell;
      const age = stage.time - changedAt[i]!, count = game.state.counts[i]!, open = state === 'revealed';
      if (open) {
        drawDug(c, px, py, cell, game.state.explodedAt === i && age > 0);
        if (count === -1) {
          drawMine(c, px, py, cell, age < 0 ? 0 : 1 + 0.4 * ease.pulse(Math.min(1, age * 4)));
          if (age >= 0 && age < 1 && !boomed.has(i)) {
            boomed.add(i);
            stage.particles.emit({ x: px + cell / 2, y: py + cell / 2, count: game.state.explodedAt === i ? 46 : 12, color: i % 2 ? '#FFB347' : '#FF6A3D', speed: game.state.explodedAt === i ? 5 : 2.4, life: 34, size: cell * 0.16, gravity: 0.05, shape: 'kruh', glow: true });
          }
        } else drawNumber(c, count, px, py, cell);
        if (age < 0.22) {
          const k = Math.max(0, age / 0.22);
          c.save(); c.globalAlpha *= 1 - k; c.translate(px + cell / 2, py + cell / 2 - k * cell * 0.35); c.scale(1 - k * 0.35, 1 - k * 0.35); c.translate(-px - cell / 2, -py - cell / 2); drawTile(c, px, py, cell, 0, toneOf(x, y)); c.restore();
        }
      } else {
        drawTile(c, px, py, cell, game.state.over ? 0 : i === hover ? 1 : near.includes(i) ? 0.9 : 0, toneOf(x, y));
        if (state === 'flagged' || state === 'wrongFlag') drawFlag(c, px, py, cell, state === 'wrongFlag' ? 1 : Math.min(1, Math.max(0, age / 0.32)), ctx.theme.reducedMotion ? 0 : stage.time, state === 'wrongFlag');
        else if (state === 'question') drawQuestion(c, px, py, cell);
      }
    }
  };

  /** Lupa nad prstem: na expertu má pole na telefonu jen pár milimetrů. */
  const drawLoupe = (c: CanvasRenderingContext2D): void => {
    if (!press?.cell || press.held) return;
    const { x, y } = press.cell;
    const cssCell = (cell * surface.canvas.getBoundingClientRect().width) / VIEW_W;
    if (cssCell >= 30) return;
    const zoom = 88 / cell;
    const radius = 132;
    const cx = Math.min(VIEW_W - radius - 4, Math.max(radius + 4, originX + (x + 0.5) * cell));
    const above = originY + y * cell - radius - 60;
    // U horního okraje by lupa vyjela ven, proto se odsune do strany níž.
    const side = cx < VIEW_W / 2 ? 1 : -1;
    const fits = above >= radius + 4;
    const lx = fits ? cx : Math.min(VIEW_W - radius - 4, Math.max(radius + 4, cx + side * (radius + 90)));
    const ly = fits ? above : radius + 4;
    c.save();
    c.beginPath();
    c.arc(lx, ly, radius, 0, Math.PI * 2);
    c.fillStyle = ctx.theme.background;
    c.fill();
    c.save();
    c.clip();
    c.translate(lx, ly);
    c.scale(zoom, zoom);
    c.translate(-(originX + (x + 0.5) * cell), -(originY + (y + 0.5) * cell));
    drawCells(
      c, Math.max(0, x - 2), Math.max(0, y - 2),
      Math.min(game.config.width, x + 3), Math.min(game.config.height, y + 3),
    );
    c.strokeStyle = ctx.theme.accent;
    c.lineWidth = 3 / zoom;
    c.strokeRect(originX + x * cell, originY + y * cell, cell, cell);
    c.restore();
    c.strokeStyle = ctx.theme.accent;
    c.lineWidth = 3;
    c.beginPath();
    c.arc(lx, ly, radius, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  };

  const draw = (c: CanvasRenderingContext2D): void => {
    sync();
    backdrop(c, VIEW_W, VIEW_H, { top: '#22364A', bottom: '#0C141E', light: '#9FD0FF', pattern: 'tecky', cell: 26 });

    // Hlavička: zbývající miny, čas a tlačítko režimu.
    const remaining = game.config.mines - game.state.flagsUsed;
    for (const x of [14, VIEW_W - 124]) { c.fillStyle = 'rgba(4,8,14,0.6)'; roundRect(c, x, 11, 110, 34, 9); c.fill(); }
    drawFlag(c, 20, 11, 34, 1, 0);
    c.textBaseline = 'middle';
    c.font = '700 20px Inter, system-ui, sans-serif';
    c.textAlign = 'left'; c.fillStyle = remaining < 0 ? herniPaleta.cervena : '#F1F5F9'; c.fillText(String(remaining), 60, HEADER / 2 + 1);
    c.textAlign = 'right'; c.fillStyle = '#F1F5F9'; c.fillText(`${(game.elapsedMs() / 1000).toFixed(1)} s`, VIEW_W - 26, HEADER / 2 + 1);
    block(c, VIEW_W / 2 - 88, 11, 176, 31, flagMode ? '#B4304A' : '#3E5A78', { radius: 9, depth: 3 });
    c.textAlign = 'center'; c.font = '600 13px Inter, system-ui, sans-serif'; c.fillStyle = '#FFFFFF';
    c.fillText(flagMode ? '⚑ Klik pokládá vlajku' : 'Klik odkrývá', VIEW_W / 2, HEADER / 2);

    drawBoard(c, originX, originY, boardW, boardH);
    drawCells(c, 0, 0, game.config.width, game.config.height);
    if (showCursor) { c.strokeStyle = herniPaleta.zluta; c.lineWidth = 2.5; roundRect(c, originX + cursorX * cell + 1, originY + cursorY * cell + 1, cell - 2, cell - 2, cell * 0.14); c.stroke(); }
    // Držení prstu: prstenec ukazuje, kdy se položí vlajka.
    if (press?.cell && !press.held && !press.moved && press.ticks > 5) { const r = cell * 0.62; c.strokeStyle = withAlpha(herniPaleta.cervena, 0.95); c.lineWidth = 4; c.beginPath(); c.arc(originX + (press.cell.x + 0.5) * cell, originY + (press.cell.y + 0.5) * cell, r, -Math.PI / 2, -Math.PI / 2 + (press.ticks / LONG_PRESS) * Math.PI * 2); c.stroke(); }
    stage.particles.render(c);
    drawLoupe(c);
  };

  /** Odkrytí nebo dokrytí okolí čísla se zvukem a otřesem při výbuchu. */
  const dig = (x: number, y: number): void => {
    source = game.index(x, y);
    const before = game.state.revealedCount;
    if (game.state.cells[source] === 'revealed') game.chord(x, y);
    else game.reveal(x, y);
    if (game.state.explodedAt !== null) { source = game.state.explodedAt; stage.juice.shake(9); ctx.audio.play('explode'); }
    else ctx.audio.play(game.state.revealedCount > before ? 'click' : 'tick');
  };
  const flag = (x: number, y: number): void => {
    const was = game.state.flagsUsed;
    game.toggleFlag(x, y);
    ctx.audio.play(game.state.flagsUsed > was ? 'place' : 'tick');
  };

  const onPointerDown = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch' || press || game.state.over) return;
    const start = surface.toLogical(e.clientX, e.clientY);
    press = { id: e.pointerId, start, cell: toCell(start.x, start.y), ticks: 0, moved: false, held: false };
  };
  const onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'mouse') { const at = surface.toLogical(e.clientX, e.clientY), over = toCell(at.x, at.y); hover = over ? game.index(over.x, over.y) : -1; }
    if (press?.id !== e.pointerId) return;
    const local = surface.toLogical(e.clientX, e.clientY);
    // Prst se při držení vždycky trochu chvěje; to ještě není posun.
    if (!press.moved && Math.hypot(local.x - press.start.x, local.y - press.start.y) < 14) return;
    press.moved = true;
    press.cell = toCell(local.x, local.y);
  };
  const onPointerCancel = (e: PointerEvent): void => {
    if (press?.id === e.pointerId) press = null;
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') {
      if (press?.id !== e.pointerId) return;
      const { held } = press;
      press = null;
      if (held) return;
    }
    if (game.state.over) return;
    const rect = surface.canvas.getBoundingClientRect();
    const local = surface.toLogical(e.clientX, e.clientY);
    if (rect.width === 0) return;

    // Klik do hlavičky přepíná režim vlajky (hlavně pro dotyk).
    if (local.y < HEADER) {
      flagMode = !flagMode;
      return;
    }

    const target = toCell(local.x, local.y);
    if (!target) return;
    showCursor = false;

    const rightClick = e.button === 2;
    if (rightClick || flagMode) {
      flag(target.x, target.y);
      return;
    }

    dig(target.x, target.y);
  };

  const onContextMenu = (e: Event): void => e.preventDefault();
  surface.canvas.addEventListener('pointerdown', onPointerDown);
  surface.canvas.addEventListener('pointermove', onPointerMove);
  surface.canvas.addEventListener('pointercancel', onPointerCancel);
  surface.canvas.addEventListener('pointerup', onPointerUp);
  surface.canvas.addEventListener('contextmenu', onContextMenu);

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        game.tick();

        if (input.pressed('y')) flagMode = !flagMode;
        if (press?.cell && !press.held && !press.moved && !flagMode && ++press.ticks >= LONG_PRESS) {
          press.held = true;
          flag(press.cell.x, press.cell.y);
          if (!ctx.theme.reducedMotion) navigator.vibrate?.(18);
        }

        // Ovládání klávesnicí — plnohodnotná alternativa k myši.
        if (input.pressed('left')) { cursorX = Math.max(0, cursorX - 1); showCursor = true; }
        if (input.pressed('right')) { cursorX = Math.min(game.config.width - 1, cursorX + 1); showCursor = true; }
        if (input.pressed('up')) { cursorY = Math.max(0, cursorY - 1); showCursor = true; }
        if (input.pressed('down')) { cursorY = Math.min(game.config.height - 1, cursorY + 1); showCursor = true; }
        if (input.pressed('a')) {
          dig(cursorX, cursorY);
        }
        if (input.pressed('b')) {
          flag(cursorX, cursorY);
        }

        // Chvíli počkat, ať je vidět vlna výbuchů nebo poslední odkrytí.
        if (game.state.over && ++overTicks > (game.state.won ? 25 : 80)) finish();
      },
      frozen: stage.juice.frozen,
      render(_alpha, dt) { stage.frame(surface, dt, draw); },
    },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );

  loop.start();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
    destroy() {
      loop.stop();
      surface.canvas.removeEventListener('pointerdown', onPointerDown);
      surface.canvas.removeEventListener('pointermove', onPointerMove);
      surface.canvas.removeEventListener('pointercancel', onPointerCancel);
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.canvas.removeEventListener('contextmenu', onContextMenu);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
