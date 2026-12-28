/**
 * Ozvěna — šipky = krok, mezerník = počkat, R = ukončit smyčku (pokus se
 * nahraje jako ozvěna), Z = smazat poslední ozvěnu. Na dotyku: ťukni na
 * sousední pole (nebo na sebe = počkat) a tlačítka dole.
 */

import {
  clickedButton, createMotion, createParticles, drawButton, drawHeader, ease, mountCanvasGame, starsFor,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { cell, createOzvena, LEVELS, type Move, type Ozvena } from '@vevit-games/rules/ozvena';
import { manifest } from './manifest.js';
import { drawLab, drawRoom, drawTimeline, ECHO_COLORS, type Row } from './render.js';

export { manifest };

const W = 720;
const H = 580;
const TOP = 50;
const BOTTOM = 172;

export const keymap: Partial<Keymap> = { a: ['Space'], x: ['KeyR', 'Enter'], b: ['KeyZ', 'Backspace'], l: ['KeyQ'] };
export const controlHints = [
  { action: 'left', label: 'Krok', keys: 'šipky' },
  { action: 'x', label: 'Nahrát ozvěnu', keys: 'R' },
  { action: 'b', label: 'Vrátit krok', keys: 'Z' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'] },
  right: [
    { action: 'b', label: 'Krok zpět', icon: '↶' },
    { action: 'a', label: 'Počkat', icon: '…' },
    { action: 'x', label: 'Nová smyčka', icon: '⟳', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na pole vedle sebe = krok' },
  { action: 'pointer', keys: 'křížek', label: 'v časové ose smaže ozvěnu' },
];

type Point = { x: number; y: number };

function layout(rows: string[], bottom = BOTTOM): { cell: number; ox: number; oy: number } {
  const cols = rows[0]!.length;
  const size = Math.floor(Math.min(64, (W - 40) / cols, (H - TOP - bottom - 24) / rows.length));
  return { cell: size, ox: Math.floor((W - cols * size) / 2), oy: TOP + 14 + Math.floor((H - TOP - bottom - rows.length * size) / 2) };
}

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
    let index = Math.min(LEVELS.length - 1, ctx.startLevel ?? 0);
    let game = createOzvena(index);
    let done = 0;
    let total = 0;
    let message = '';
    let messageT = 0;
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 240);
    let trails: Point[][] = [];
    let bump = { dx: 0, dy: 0 };
    let rows: Row[] = [];

    const say = (m: string): void => { message = m; messageT = 170; };
    /** Všichni se vrátí na start; postavičky tam nedojedou, ale přeskočí. */
    const rewound = (): void => {
      trails = [];
      const ents = [game.state.player, ...game.state.echoes.map((e) => e.pos)];
      ents.forEach((p, k) => { motion.set(`p${k}x`, p.x); motion.set(`p${k}y`, p.y); });
      motion.play('smycka', 0.45);
    };
    const buttons = (): CanvasButton[] => {
      const y = H - 46;
      return [
        { id: 'back', label: '↶ Krok zpět', x: 20, y, w: 130, h: 36 },
        { id: 'wait', label: 'Počkat', x: 160, y, w: 110, h: 36 },
        { id: 'loop', label: game.state.echoes.length < game.level.echoes ? '⟳ Nahrát ozvěnu' : '⟳ Znovu smyčku', x: 280, y, w: 190, h: 36, active: true },
        { id: 'restart', label: 'Od začátku', x: W - 150, y, w: 130, h: 36 },
      ];
    };
    const endLoop = (auto: boolean): void => {
      const recorded = game.endLoop();
      rewound();
      ctx.audio.play(recorded ? 'rotate' : 'error');
      say(recorded ? `Ozvěna ${game.state.echoes.length} nahrána, teď hraje s tebou.` : auto ? 'Čas smyčky vypršel, zkus to znovu.' : 'Další ozvěnu už nahrát nejde. Křížkem v časové ose některou smaž.');
    };
    const erase = (k: number): void => {
      if (k < 0 || k >= game.state.echoes.length) { ctx.audio.play('error'); return; }
      game.removeEcho(k);
      rewound();
      ctx.audio.play('click');
      say(`Ozvěna ${k + 1} smazána.`);
    };
    const back = (): void => { if (game.rewind()) { trails = []; ctx.audio.play('slide', 1.4); } else ctx.audio.play('error'); };
    const act = (m: Move): void => {
      const before = [game.state.player, ...game.state.echoes.map((e) => e.pos)].map((p) => ({ ...p }));
      const r = game.act(m);
      before.forEach((p, k) => { trails[k] = [...(trails[k] ?? []), p].slice(-5); });
      if (r === 'naraz') { bump = { dx: m === 'R' ? 1 : m === 'L' ? -1 : 0, dy: m === 'D' ? 1 : m === 'U' ? -1 : 0 }; motion.play('naraz', 0.2); }
      if (r === 'vyhra') {
        const loops = game.state.loopsUsed;
        const e = game.level.echoes;
        total += loops;
        api.score(total);
        ctx.emit({ type: 'level', index, stars: starsFor(loops, e + 1, e + 3) });
        ctx.audio.play('clear');
        motion.play('konec', 0.4);
        const g = layout(game.level.rows), p = game.state.player;
        for (const color of ['#A8FFCB', '#FFFFFF', '#7CE7FF']) fx.emit({ x: g.ox + (p.x + 0.5) * g.cell, y: g.oy + (p.y + 0.5) * g.cell, count: 15, color, speed: 4, life: 46, shape: 'jiskra', glow: true });
        done = 100;
      } else if (r === 'konec') endLoop(true);
      else ctx.audio.play(r === 'naraz' ? 'hit' : 'move', r === 'naraz' ? 1 : 1.2);
    };

    return {
      update() {
        fx.update();
        if (messageT > 0) messageT--;
        if (api.isFinished()) return;
        if (done > 0) {
          if (--done === 0) {
            if (index + 1 >= LEVELS.length) { api.finish({ win: true, score: total, stats: { smycky: total }, leaderboard: !ctx.startLevel }); return; }
            index++;
            game = createOzvena(index);
            messageT = 0;
            rewound();
            ctx.audio.play('levelUp');
          }
          return;
        }
        const input = ctx.input;
        if (input.repeated('left')) act('L');
        else if (input.repeated('right')) act('R');
        else if (input.repeated('up')) act('U');
        else if (input.repeated('down')) act('D');
        else if (input.pressed('a')) act('W');
        if (input.pressed('x')) endLoop(false);
        if (input.repeated('b')) back();
        if (input.pressed('l')) erase(game.state.echoes.length - 1);
        const p = input.pointer;
        if (!p.released) return;
        const b = clickedButton(p, buttons());
        if (b) {
          if (b.id === 'wait') act('W');
          if (b.id === 'loop') endLoop(false);
          if (b.id === 'back') back();
          if (b.id === 'restart') { game.restart(); rewound(); say('Všechny ozvěny smazány.'); }
          return;
        }
        const row = rows.find((q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h);
        if (row) { erase(row.index); return; }
        if (p.y > H - BOTTOM + 10) return;
        const { cell: s, ox, oy } = layout(game.level.rows);
        const gx = Math.floor((p.x - ox) / s), gy = Math.floor((p.y - oy) / s);
        const pl = game.state.player;
        const dx = gx - pl.x, dy = gy - pl.y;
        if (dx === 0 && dy === 0) act('W');
        else if (Math.abs(dx) + Math.abs(dy) === 1) act(dx === 1 ? 'R' : dx === -1 ? 'L' : dy === 1 ? 'D' : 'U');
        else if (cell(game.level.rows, { x: gx, y: gy }) !== '#' && gx >= 0 && gy >= 0) {
          // Ťuknutí dál: krok směrem, který je delší.
          act(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
        }
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        const t = ctx.theme.reducedMotion ? 0 : time, st = game.state, p = ctx.input.pointer, hover = rows.find((q) => p.x >= q.x && p.x <= q.x + q.w && p.y >= q.y && p.y <= q.y + q.h)?.index ?? -1;
        drawRoom(c, W, H);
        drawLab(c, game, { ...layout(game.level.rows), time: t, motion, trails, hover, bump });
        fx.render(c);
        if (motion.running('smycka')) { c.fillStyle = `rgba(190,180,255,${0.35 * (1 - motion.t('smycka'))})`; c.fillRect(0, TOP, W, H - TOP - BOTTOM); }
        drawHeader(c, W, `${index + 1}. ${game.level.name}`, `Zbývá ${game.level.loop - st.tick} kroků · smyčka ${st.loopsUsed}`, ctx.theme);
        const rowH = game.level.echoes > 2 ? 18 : 21;
        rows = drawTimeline(c, game, 28, H - 58 - rowH * (game.level.echoes + 1), W - 56, rowH, t, hover);
        const text = messageT > 0 ? message : st.loopsUsed === 1 ? game.level.hint : '';
        if (text) {
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.font = '600 15px Inter, system-ui, sans-serif';
          c.fillStyle = '#DCE3FF';
          c.fillText(text, W / 2, H - 76 - rowH * (game.level.echoes + 1));
        }
        if (done > 0) banner(c, 'Venku!', `Stačilo ti smyček: ${st.loopsUsed}`, H * 0.36, ease.back(motion.t('konec')), ECHO_COLORS[2]!);
        for (const btn of buttons()) drawButton(c, btn, ctx.theme);
      },
    };
  });
}

const show = createMotion(false);
let shown = 0;
let attract: { g: Ozvena; step: number; trails: Point[][] } | null = null;
const DEMO = 'RRR|RRRRRRDDLLLLLL';
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const want = Math.floor(t * 3) % (DEMO.length + 6);
  if (!attract || want < attract.step - 1) { attract = { g: createOzvena(0), step: 0, trails: [] }; show.clear(); }
  while (attract.step < Math.min(want, DEMO.length)) {
    const ch = DEMO[attract.step++]!;
    if (ch === '|') { attract.g.endLoop(); attract.trails = []; show.clear(); } else attract.g.act(ch as Move);
  }
  show.tick(Math.max(0, Math.min(0.05, t - shown)));
  shown = t;
  drawRoom(c, canvas.width, canvas.height);
  const rows = attract.g.level.rows, cols = rows[0]!.length, size = Math.min((canvas.width * 0.96) / cols, (canvas.height * 0.86) / rows.length), k = size / 60;
  c.save();
  c.translate((canvas.width - cols * size) / 2, (canvas.height - rows.length * size) / 2 + size * 0.12);
  c.scale(k, k);
  drawLab(c, attract.g, { cell: 60, ox: 0, oy: 0, time: t, motion: show, trails: attract.trails, hover: -1, bump: { dx: 0, dy: 0 } });
  c.restore();
}

export const hintAnchor = 'vpravo-nahore' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
