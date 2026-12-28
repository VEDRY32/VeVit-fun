/**
 * Sopka — vyber nástroj (Kopat / Stavět) a táhni po mapě. Každé pole =
 * jedna lopata z rozpočtu. „Erupce!" ji spustí hned, jinak po odpočtu.
 * Šipky ukazují, kudy by teklo z kopce.
 */

import {
  clickedButton, createMotion, createParticles, drawButton, drawHeader, ease, mountCanvasGame,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { createSopka, GH, GW, housesAlive, LEVEL_COUNT } from '@vevit-games/rules/sopka';
import { manifest } from './manifest.js';
import { CELL, createRelief, drawSlope, drawThings } from './render.js';

export { manifest };

const W = 760;
const H = 580;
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

function banner(c: CanvasRenderingContext2D, text: string, sub: string, y: number, k: number, color: string): void {
  c.save();
  c.translate(W / 2, y);
  c.scale(k, k);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '500 15px Inter, system-ui, sans-serif';
  const small = sub ? c.measureText(sub).width : 0;
  c.font = '800 28px Inter, system-ui, sans-serif';
  const w = Math.max(c.measureText(text).width, small) + 60, h = sub ? 84 : 60;
  c.fillStyle = 'rgba(10,16,26,0.85)';
  c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, 16); c.fill();
  c.strokeStyle = color; c.lineWidth = 2; c.stroke();
  c.fillStyle = color;
  c.fillText(text, 0, sub ? -12 : 1);
  if (sub) { c.fillStyle = '#E4EAF4'; c.font = '500 15px Inter, system-ui, sans-serif'; c.fillText(sub, 0, 19); }
  c.restore();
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
    const relief = createRelief();
    const dust = ctx.rng.fork('jiskry');
    let burnt = new Set<number>();
    const motion = createMotion(ctx.theme.reducedMotion);
    const load = (n: number): void => { level = n; game = createSopka(n); result = null; burnt = new Set(); relief.reset(); };
    const at = (x: number, y: number): [number, number] => [OX + (x + 0.5) * CELL, OY + (y + 0.5) * CELL];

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
      const [px, py] = at(x, y);
      if (ok) fx.emit({ x: px, y: py, count: 6, color: tool === 'kopat' ? '#7A5534' : '#A88A62', speed: 1.4, life: 22, size: 4, gravity: 0.12, shape: 'ulomek' });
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
          ctx.audio.play('click');
          if (b.id === 'kopat' || b.id === 'stavet') tool = b.id;
          if (b.id === 'start') game.start();
          if (b.id === 'znovu') load(level);
          if (b.id === 'konec') { api.finish({ win: false, score: total, stats: { vesnice: level } }); return; }
          if (b.id === 'dal') {
            if (level + 1 >= LEVEL_COUNT) { api.finish({ win: true, score: total, stats: { vesnice: LEVEL_COUNT } }); return; }
            load(level + 1);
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
          if (ev.type === 'dum') { ctx.audio.play('lose'); const h = game.state.houses[ev.index]!, [px, py] = at(h.x, h.y); fx.emit({ x: px, y: py, count: 26, color: '#4A413D', speed: 1.6, life: 60, size: 9, gravity: -0.05, shape: 'kruh' }); fx.emit({ x: px, y: py, count: 16, color: '#FF9A3C', speed: 2.6, life: 34, size: 4, shape: 'jiskra', glow: true }); api.juice.shake(5, 0.25); }
          if (ev.type === 'konec') {
            const alive = housesAlive(game.state);
            const n = game.state.houses.length;
            motion.play('konec', 0.4);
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
const [vx, vy] = at(s.source[0], s.source[1]);
        if (s.phase === 'erupce' && !ctx.theme.reducedMotion) {
          if (api.ticks() % 3 === 0) fx.emit({ x: vx, y: vy, count: 2, color: api.ticks() % 2 ? '#FFC45E' : '#FF5A20', speed: 3.4, speedVariance: 1.6, life: 46, size: 4, gravity: 0.09, angle: -Math.PI / 2, spread: 1.3, shape: 'jiskra', glow: true });
          if (api.ticks() % 7 === 0) fx.emit({ x: vx, y: vy - 6, count: 1, color: '#4A4240', speed: 0.8, life: 90, size: 16, gravity: -0.02, angle: -Math.PI / 2 + 0.4, spread: 0.5, shape: 'kruh' });
          if (api.ticks() % 50 === 0) api.juice.shake(2, 0.2);
        }
        // Kde láva zrovna teče, vyletují jiskry.
        if (s.phase !== 'priprava' && api.ticks() % 6 === 0) { const i = dust.int(0, GW * GH); if (s.lava[i]! > 0.15 && s.heat[i]! > 0.5) { const [px, py] = at(i % GW, Math.floor(i / GW)); fx.emit({ x: px, y: py, count: 1, color: '#FFB347', speed: 0.8, life: 40, size: 3, gravity: -0.03, shape: 'jiskra', glow: true }); } }
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        const s = game.state, t = ctx.theme.reducedMotion ? 0 : time;
        c.fillStyle = '#1C1917';
        c.fillRect(0, 0, W, H);
        relief.draw(c, s, OX, OY, t);
        if (s.phase === 'priprava') drawSlope(c, s, OX, OY, t);
        drawThings(c, s, OX, OY, t, burnt);
        const [cx, cy] = at(cursor.x, cursor.y);
        if (!result) {
          c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 4; c.strokeRect(cx - CELL / 2, cy - CELL / 2, CELL, CELL);
          c.strokeStyle = tool === 'kopat' ? '#9CD0FF' : '#FFE79A'; c.lineWidth = 2; c.strokeRect(cx - CELL / 2, cy - CELL / 2, CELL, CELL);
          c.beginPath(); c.moveTo(cx - 4, cy + (tool === 'kopat' ? -2 : 2)); c.lineTo(cx, cy + (tool === 'kopat' ? 3 : -3)); c.lineTo(cx + 4, cy + (tool === 'kopat' ? -2 : 2)); c.stroke();
        }
        fx.render(c);
        const phaseText = s.phase === 'priprava' ? `Erupce za ${Math.ceil(s.prepTicks / 60)} s` : s.phase === 'erupce' ? 'Erupce!' : s.phase === 'dohasinani' ? 'Láva chladne…' : 'Konec';
        drawHeader(c, W, `Vesnice ${level + 1}/${LEVEL_COUNT} · domy ${housesAlive(s)}/${s.houses.length} (stačí ${required()})`, phaseText, ctx.theme);
        c.fillStyle = ctx.theme.text;
        c.font = '600 14px Inter, system-ui, sans-serif';
        c.textAlign = 'left';
        if (!result) c.fillText(`Lopaty: ${s.budget}`, 286, H - 23);
        if (result) banner(c, result === 'ok' ? 'Vesnice přežila!' : 'Shořelo příliš domů', `Zachráněno ${housesAlive(s)} z ${s.houses.length} domů`, H / 2, ease.back(motion.t('konec')), result === 'ok' ? '#8FF0B4' : '#FFB08F');
        for (const btn of buttons()) drawButton(c, btn, ctx.theme);
      },
    };
  });
}

let attract: { game: ReturnType<typeof createSopka>; relief: ReturnType<typeof createRelief>; burnt: Set<number> } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.game.state.phase === 'konec') { attract = { game: createSopka(3), relief: createRelief(), burnt: new Set() }; attract.game.start(); for (let i = 0; i < 200; i++) attract.game.step(); }
  attract.game.step();
  const k = Math.max(canvas.width / (GW * CELL), canvas.height / (GH * CELL));
  c.save();
  c.translate((canvas.width - GW * CELL * k) / 2, 0);
  c.scale(k, k);
  attract.relief.draw(c, attract.game.state, 0, 0, t);
  drawThings(c, attract.game.state, 0, 0, t, attract.burnt);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints };
