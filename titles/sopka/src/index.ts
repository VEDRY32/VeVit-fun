/**
 * Sopka — vyber nástroj (Kopat / Stavět) a táhni po mapě. Každé pole =
 * jedna lopata z rozpočtu. „Erupce!" ji spustí hned, jinak po odpočtu.
 * Šipky ukazují, kudy by teklo z kopce.
 */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, createParticles,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { createSopka, GH, GW, housesAlive, LEVEL_COUNT, type SopkaState } from '@vevit-games/rules/sopka';
import { manifest } from './manifest.js';

export { manifest };

const W = 760;
const H = 580;
const CELL = 18;
const OX = (W - GW * CELL) / 2;
const OY = 50;

export const keymap: Partial<Keymap> = { a: ['Space'], b: ['KeyZ', 'Tab'], start: ['Enter'] };
export const controlHints = [
  { action: 'pointer', label: 'Kopat / stavět tahem po mapě', keys: 'táhni' },
  { action: 'b', label: 'Přepnout nástroj', keys: 'Z' },
  { action: 'start', label: 'Spustit erupci', keys: 'Enter' },
];

export const touchHints = [
  { action: 'pointer', keys: 'táhni', label: 'po mapě = kopat nebo stavět' },
];

function terrainColor(h: number): [number, number, number] {
  const stops: [number, [number, number, number]][] = [[0, [101, 163, 13]], [4, [77, 124, 15]], [7, [120, 113, 108]], [10, [87, 83, 78]], [14, [68, 64, 60]]];
  for (let k = 1; k < stops.length; k++) {
    const [h1, c1] = stops[k]!, [h0, c0] = stops[k - 1]!;
    if (h <= h1) { const t = Math.max(0, (h - h0) / (h1 - h0)); return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t]; }
  }
  return stops[stops.length - 1]![1];
}

function drawMap(c: CanvasRenderingContext2D, s: SopkaState, t: number, arrows: boolean): void {
  const { height: hh, lava } = s;
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const i = y * GW + x;
    const h = hh[i]!;
    const [r, g, b] = terrainColor(h);
    const up = y > 0 ? hh[i - GW]! : h, left = x > 0 ? hh[i - 1]! : h;
    const shadeK = Math.max(-0.25, Math.min(0.25, (up + left - 2 * h) * -0.08));
    c.fillStyle = `rgb(${Math.round(r * (1 + shadeK))},${Math.round(g * (1 + shadeK))},${Math.round(b * (1 + shadeK))})`;
    c.fillRect(OX + x * CELL, OY + y * CELL, CELL + 0.5, CELL + 0.5);
    // Vrstevnice.
    if (x < GW - 1 && Math.floor(h) !== Math.floor(hh[i + 1]!)) { c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(OX + (x + 1) * CELL - 1, OY + y * CELL, 1, CELL); }
    if (y < GH - 1 && Math.floor(h) !== Math.floor(hh[i + GW]!)) { c.fillStyle = 'rgba(0,0,0,0.14)'; c.fillRect(OX + x * CELL, OY + (y + 1) * CELL - 1, CELL, 1); }
  }
  if (arrows) {
    c.strokeStyle = 'rgba(255,255,255,0.22)';
    c.lineWidth = 1.5;
    for (let y = 1; y < GH; y += 2) for (let x = 1; x < GW; x += 2) {
      const i = y * GW + x;
      let best = hh[i]!, bx = 0, by = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        if (hh[ny * GW + nx]! < best) { best = hh[ny * GW + nx]!; bx = dx; by = dy; }
      }
      if (!bx && !by) continue;
      const cx = OX + (x + 0.5) * CELL, cy = OY + (y + 0.5) * CELL;
      c.beginPath(); c.moveTo(cx - bx * 5, cy - by * 5); c.lineTo(cx + bx * 6, cy + by * 6); c.stroke();
    }
  }
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const l = lava[y * GW + x]!;
    if (l < 0.01) continue;
    const k = Math.min(1, l * 2.2);
    const flick = 0.85 + Math.sin(t * 6 + x * 1.3 + y * 0.7) * 0.15;
    c.fillStyle = `rgba(${255},${Math.round(90 + 120 * k * flick)},${Math.round(20 * k)},${0.55 + 0.45 * k})`;
    c.fillRect(OX + x * CELL, OY + y * CELL, CELL + 0.5, CELL + 0.5);
  }
  const [sx, sy] = s.source;
  c.fillStyle = s.phase === 'priprava' ? '#1C1917' : '#FDBA74';
  c.beginPath(); c.arc(OX + (sx + 0.5) * CELL, OY + (sy + 0.5) * CELL, CELL * 0.9, 0, Math.PI * 2); c.fill();
  for (const house of s.houses) {
    const x = OX + house.x * CELL, y = OY + house.y * CELL;
    if (house.alive) {
      c.fillStyle = '#FEF3C7';
      c.fillRect(x + 3, y + 7, CELL - 6, CELL - 8);
      c.fillStyle = '#B91C1C';
      c.beginPath(); c.moveTo(x + 1, y + 8); c.lineTo(x + CELL / 2, y + 1); c.lineTo(x + CELL - 1, y + 8); c.fill();
      c.fillStyle = '#1E3A8A';
      c.fillRect(x + CELL / 2 - 2, y + 11, 4, 5);
    } else {
      c.fillStyle = '#292524';
      c.fillRect(x + 3, y + 10, CELL - 6, CELL - 11);
      c.fillStyle = '#57534E';
      c.fillRect(x + 4, y + 6, 3, 5);
    }
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    let level = Math.min(LEVEL_COUNT - 1, ctx.startLevel ?? 0);
    let game = createSopka(level);
    let tool: 'kopat' | 'stavet' = 'stavet';
    const fx = createParticles(ctx.rng.fork('fx'), 400);
    const stroke = new Set<number>();
    let cursor = { x: GW / 2, y: GH - 6 };
    let result: null | 'ok' | 'fail' = null;
    let total = 0;

    const buttons = (): CanvasButton[] => {
      const y = H - 46;
      if (result) return result === 'ok'
        ? [{ id: 'dal', label: level + 1 >= LEVEL_COUNT ? 'Dokončit' : 'Další vesnice', x: W - 190, y, w: 170, h: 36, active: true }]
        : [{ id: 'znovu', label: 'Zkusit znovu', x: W - 360, y, w: 160, h: 36, active: true }, { id: 'konec', label: 'Konec', x: W - 190, y, w: 170, h: 36 }];
      const s = game.state;
      return [
        { id: 'kopat', label: '⛏ Kopat', x: 20, y, w: 120, h: 36, active: tool === 'kopat' },
        { id: 'stavet', label: '▲ Stavět', x: 150, y, w: 120, h: 36, active: tool === 'stavet' },
        ...(s.phase === 'priprava' ? [{ id: 'start', label: 'Erupce!', x: W - 150, y, w: 130, h: 36 }] : []),
      ];
    };
    const apply = (x: number, y: number): void => {
      const key = y * GW + x;
      if (stroke.has(key)) return;
      stroke.add(key);
      const ok = tool === 'kopat' ? game.dig(x, y) : game.build(x, y);
      ctx.audio.play(ok ? (tool === 'kopat' ? 'move' : 'lock') : 'error');
    };
    const required = (): number => Math.ceil(game.state.houses.length / 2);

    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        const input = ctx.input;
        const p = input.pointer;
        const b = p.released ? clickedButton(p, buttons()) : null;
        if (b) {
          if (b.id === 'kopat' || b.id === 'stavet') { tool = b.id; ctx.audio.play('click'); }
          if (b.id === 'start') game.start();
          if (b.id === 'znovu') { game = createSopka(level); result = null; }
          if (b.id === 'konec') { api.finish({ win: false, score: total, stats: { vesnice: level } }); return; }
          if (b.id === 'dal') {
            if (level + 1 >= LEVEL_COUNT) { api.finish({ win: true, score: total, stats: { vesnice: LEVEL_COUNT } }); return; }
            level++;
            game = createSopka(level);
            result = null;
            ctx.audio.play('levelUp');
          }
          return;
        }
        if (result) return;
        if (input.pressed('b')) { tool = tool === 'kopat' ? 'stavet' : 'kopat'; ctx.audio.play('click'); }
        if (input.pressed('start')) game.start();
        if (input.repeated('left')) cursor.x = Math.max(0, cursor.x - 1);
        if (input.repeated('right')) cursor.x = Math.min(GW - 1, cursor.x + 1);
        if (input.repeated('up')) cursor.y = Math.max(0, cursor.y - 1);
        if (input.repeated('down')) cursor.y = Math.min(GH - 1, cursor.y + 1);
        if (input.pressed('a')) { stroke.clear(); apply(cursor.x, cursor.y); }
        if (p.pressed) stroke.clear();
        if (p.down && p.y < OY + GH * CELL) {
          const x = Math.floor((p.x - OX) / CELL), y = Math.floor((p.y - OY) / CELL);
          if (x >= 0 && y >= 0 && x < GW && y < GH) { cursor = { x, y }; apply(x, y); }
        }
        for (const ev of game.step()) {
          if (ev.type === 'erupce') { ctx.audio.play('hit'); api.juice.shake(10, 0.8); api.juice.flash('#FDBA74', 0.3); }
          if (ev.type === 'dum') { ctx.audio.play('lose'); const h = game.state.houses[ev.index]!; fx.emit({ x: OX + (h.x + 0.5) * CELL, y: OY + (h.y + 0.5) * CELL, count: 26, color: '#57534E', speed: 1.6, life: 50, gravity: -0.05 }); }
          if (ev.type === 'konec') {
            const alive = housesAlive(game.state);
            const n = game.state.houses.length;
            if (alive >= required()) {
              const stars = alive === n ? 3 : alive >= Math.ceil(n * 0.7) ? 2 : 1;
              total += alive * 100 + game.state.budget * 5;
              api.score(total);
              ctx.emit({ type: 'level', index: level, stars });
              result = 'ok';
              ctx.audio.play('clear');
            } else { result = 'fail'; ctx.audio.play('lose'); }
          }
        }
        const s = game.state;
        if (s.phase === 'erupce' && api.ticks() % 3 === 0) fx.emit({ x: OX + (s.source[0] + 0.5) * CELL, y: OY + (s.source[1] + 0.5) * CELL, count: 2, color: api.ticks() % 2 ? '#FB923C' : '#44403C', speed: 2, life: 40, gravity: -0.02, angle: -Math.PI / 2, spread: 1.2 });
      },
      draw(c, t) {
        const s = game.state;
        c.fillStyle = '#1C1917';
        c.fillRect(0, 0, W, H);
        drawMap(c, s, t, s.phase === 'priprava');
        const cx = OX + cursor.x * CELL, cy = OY + cursor.y * CELL;
        c.strokeStyle = tool === 'kopat' ? '#93C5FD' : '#FDE68A';
        c.lineWidth = 2;
        c.strokeRect(cx, cy, CELL, CELL);
        fx.render(c);
        const phaseText = s.phase === 'priprava' ? `Erupce za ${Math.ceil(s.prepTicks / 60)} s` : s.phase === 'erupce' ? 'Erupce!' : s.phase === 'dohasinani' ? 'Láva chladne…' : 'Konec';
        drawHeader(c, W, `Vesnice ${level + 1}/${LEVEL_COUNT} · domy ${housesAlive(s)}/${s.houses.length} (stačí ${required()})`, phaseText, ctx.theme);
        c.fillStyle = ctx.theme.text;
        c.font = '600 14px Inter, system-ui, sans-serif';
        c.textAlign = 'left';
        if (!result) c.fillText(`Lopaty: ${s.budget}`, 286, H - 23);
        if (result) {
          c.fillStyle = 'rgba(2,6,23,0.75)';
          c.fillRect(W / 2 - 200, H / 2 - 50, 400, 80);
          c.fillStyle = result === 'ok' ? '#86EFAC' : '#FCA5A5';
          c.font = '800 24px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(result === 'ok' ? 'Vesnice přežila!' : 'Shořelo příliš domů', W / 2, H / 2 - 12);
          c.font = '500 14px Inter, system-ui, sans-serif';
          c.fillStyle = '#E2E8F0';
          c.fillText(`Zachráněno ${housesAlive(s)} z ${s.houses.length} domů`, W / 2, H / 2 + 14);
        }
        for (const btn of buttons()) drawButton(c, btn, ctx.theme);
      },
    };
  });
}

let attract: ReturnType<typeof createSopka> | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.state.phase === 'konec') { attract = createSopka(3); attract.start(); }
  attract.step();
  c.save();
  c.scale(canvas.width / W, canvas.height / H);
  c.fillStyle = '#1C1917';
  c.fillRect(0, 0, W, H);
  drawMap(c, attract.state, t, false);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints };
