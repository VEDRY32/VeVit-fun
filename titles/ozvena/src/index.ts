/**
 * Ozvěna — šipky = krok, mezerník = počkat, R = ukončit smyčku (pokus se
 * nahraje jako ozvěna), Z = smazat poslední ozvěnu. Na dotyku: ťukni na
 * sousední pole (nebo na sebe = počkat) a tlačítka dole.
 */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, herniPaleta, withAlpha, starsFor,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createOzvena, LEVELS, openDoors, cell, type Move, type Ozvena } from '@vevit-games/rules/ozvena';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 520;
const TOP = 50;
const BOTTOM = 70;

export const keymap: Partial<Keymap> = { a: ['Space'], x: ['KeyR', 'Enter'], b: ['KeyZ', 'Backspace'] };
export const controlHints = [
  { action: 'left', label: 'Krok', keys: 'šipky' },
  { action: 'a', label: 'Počkat', keys: 'mezerník' },
  { action: 'x', label: 'Nová smyčka (nahrát ozvěnu)', keys: 'R' },
  { action: 'b', label: 'Smazat poslední ozvěnu', keys: 'Z' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'] },
  right: [
    { action: 'b', label: 'Smazat', icon: '↶' },
    { action: 'a', label: 'Počkat', icon: '…' },
    { action: 'x', label: 'Nová smyčka', icon: '⟳', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na pole vedle sebe = krok' },
];

const DOOR_COLORS: Record<string, string> = { A: herniPaleta.zluta, B: herniPaleta.modra, C: herniPaleta.fialova, D: herniPaleta.tyrkys };
const ECHO_COLORS = ['#A5B4FC', '#F9A8D4', '#86EFAC'];

function layout(rows: string[]): { cell: number; ox: number; oy: number } {
  const cols = rows[0]!.length;
  const size = Math.floor(Math.min(46, (W - 40) / cols, (H - TOP - BOTTOM - 20) / rows.length));
  return { cell: size, ox: Math.floor((W - cols * size) / 2), oy: TOP + Math.floor((H - TOP - BOTTOM - rows.length * size) / 2) };
}

function drawLevel(c: CanvasRenderingContext2D, g: Ozvena, t: number, disp: { x: number; y: number }[]): void {
  const rows = g.level.rows;
  const { cell: s, ox, oy } = layout(rows);
  const st = g.state;
  const open = openDoors(rows, [st.player, ...st.echoes.map((e) => e.pos)]);
  for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[y]!.length; x++) {
    const ch = rows[y]![x]!;
    const px = ox + x * s, py = oy + y * s;
    if (ch === '#') { c.fillStyle = '#1E1B4B'; c.fillRect(px, py, s, s); continue; }
    c.fillStyle = (x + y) % 2 ? '#312E81' : '#2E2A78';
    c.fillRect(px, py, s, s);
    if (ch === 'E') {
      c.fillStyle = withAlpha(herniPaleta.zelena, 0.35 + Math.sin(t * 4) * 0.15);
      c.fillRect(px + 3, py + 3, s - 6, s - 6);
      c.strokeStyle = herniPaleta.zelena; c.lineWidth = 2; c.strokeRect(px + 4, py + 4, s - 8, s - 8);
    } else if (ch >= 'a' && ch <= 'd') {
      const col = DOOR_COLORS[ch.toUpperCase()]!;
      const pressed = open.has(ch.toUpperCase());
      c.fillStyle = pressed ? col : withAlpha(col, 0.4);
      c.beginPath(); c.arc(px + s / 2, py + s / 2, s * (pressed ? 0.24 : 0.3), 0, Math.PI * 2); c.fill();
    } else if (ch >= 'A' && ch <= 'D') {
      const col = DOOR_COLORS[ch]!;
      if (open.has(ch)) { c.strokeStyle = withAlpha(col, 0.7); c.lineWidth = 2; c.strokeRect(px + 3, py + 3, s - 6, s - 6); }
      else { c.fillStyle = col; c.fillRect(px + 2, py + 2, s - 4, s - 4); c.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 1; k < 4; k++) c.fillRect(px + (k * s) / 4 - 1, py + 4, 2, s - 8); }
    }
  }
  // Budoucí kroky ozvěn (tečky), ať jde plánovat dopředu.
  st.echoes.forEach((e, k) => {
    let { x, y } = e.pos;
    c.fillStyle = withAlpha(ECHO_COLORS[k % 3]!, 0.45);
    for (let i = st.tick; i < Math.min(e.moves.length, st.tick + 4); i++) {
      const m = e.moves[i]!;
      x += m === 'R' ? 1 : m === 'L' ? -1 : 0; y += m === 'D' ? 1 : m === 'U' ? -1 : 0;
      c.beginPath(); c.arc(ox + (x + 0.5) * s, oy + (y + 0.5) * s, 3, 0, Math.PI * 2); c.fill();
    }
  });
  const ents = [st.player, ...st.echoes.map((e) => e.pos)];
  ents.forEach((p, k) => {
    const d = disp[k] ?? (disp[k] = { ...p });
    d.x += (p.x - d.x) * 0.4; d.y += (p.y - d.y) * 0.4;
    const cx = ox + (d.x + 0.5) * s, cy = oy + (d.y + 0.5) * s;
    const col = k === 0 ? '#F8FAFC' : ECHO_COLORS[(k - 1) % 3]!;
    c.fillStyle = withAlpha(col, k === 0 ? 1 : 0.6);
    c.beginPath(); c.arc(cx, cy, s * 0.32, 0, Math.PI * 2); c.fill();
    if (k === 0) { c.fillStyle = '#1E1B4B'; c.fillRect(cx - s * 0.12, cy - s * 0.06, s * 0.07, s * 0.1); c.fillRect(cx + s * 0.05, cy - s * 0.06, s * 0.07, s * 0.1); }
    else { c.strokeStyle = withAlpha(col, 0.9); c.setLineDash([3, 3]); c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, s * 0.38, 0, Math.PI * 2); c.stroke(); c.setLineDash([]); }
  });
  disp.length = ents.length;
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    let index = Math.min(LEVELS.length - 1, ctx.startLevel ?? 0);
    let game = createOzvena(index);
    let disp: { x: number; y: number }[] = [];
    let done = 0;
    let total = 0;
    let message = '';
    let messageT = 0;

    const say = (m: string): void => { message = m; messageT = 150; };
    const buttons = (): CanvasButton[] => {
      const y = H - 52;
      return [
        { id: 'wait', label: 'Počkat', x: 20, y, w: 130, h: 38 },
        { id: 'loop', label: 'Nová smyčka (R)', x: 160, y, w: 180, h: 38, active: true },
        { id: 'undo', label: 'Smazat ozvěnu', x: 350, y, w: 170, h: 38 },
        { id: 'restart', label: 'Od začátku', x: 530, y, w: 170, h: 38 },
      ];
    };
    const endLoop = (auto: boolean): void => {
      const recorded = game.endLoop();
      disp = [];
      ctx.audio.play(recorded ? 'rotate' : 'error');
      say(recorded ? `Ozvěna ${game.state.echoes.length} nahrána` : auto ? 'Čas smyčky vypršel — zkus to znovu' : 'Další ozvěnu už nahrát nejde — smaž některou (Z)');
    };
    const act = (m: Move): void => {
      const r = game.act(m);
      if (r === 'vyhra') {
        const loops = game.state.loopsUsed;
        const e = game.level.echoes;
        total += loops;
        api.score(total);
        ctx.emit({ type: 'level', index, stars: starsFor(loops, e + 1, e + 3) });
        ctx.audio.play('clear');
        api.juice.float(W / 2, H / 2, 'Venku!', herniPaleta.zelena, 32);
        done = 90;
      } else if (r === 'konec') endLoop(true);
      else ctx.audio.play(r === 'naraz' ? 'hit' : 'move', r === 'naraz' ? 1 : 1.2);
    };

    return {
      update() {
        if (messageT > 0) messageT--;
        if (api.isFinished()) return;
        if (done > 0) {
          if (--done === 0) {
            if (index + 1 >= LEVELS.length) { api.finish({ win: true, score: total, stats: { smycky: total }, leaderboard: !ctx.startLevel }); return; }
            index++;
            game = createOzvena(index);
            disp = [];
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
        if (input.pressed('b')) { game.undoEcho(); disp = []; ctx.audio.play('click'); say('Ozvěna smazána'); }
        const p = input.pointer;
        if (!p.released) return;
        const b = clickedButton(p, buttons());
        if (b) {
          if (b.id === 'wait') act('W');
          if (b.id === 'loop') endLoop(false);
          if (b.id === 'undo') { game.undoEcho(); disp = []; say('Ozvěna smazána'); }
          if (b.id === 'restart') { game.restart(); disp = []; say('Všechny ozvěny smazány'); }
          return;
        }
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
      draw(c, t) {
        c.fillStyle = '#0F0D2E';
        c.fillRect(0, 0, W, H);
        drawLevel(c, game, t, disp);
        const st = game.state;
        drawHeader(c, W, `${index + 1}. ${game.level.name}`, `Čas ${st.tick}/${game.level.loop} · ozvěny ${st.echoes.length}/${game.level.echoes}`, ctx.theme);
        // Ukazatel času smyčky.
        c.fillStyle = 'rgba(255,255,255,0.1)';
        c.fillRect(20, TOP - 4, W - 40, 4);
        c.fillStyle = st.tick > game.level.loop - 3 ? herniPaleta.cervena : herniPaleta.fialova;
        c.fillRect(20, TOP - 4, ((W - 40) * st.tick) / game.level.loop, 4);
        c.textAlign = 'center';
        c.font = '500 14px Inter, system-ui, sans-serif';
        c.fillStyle = '#C7D2FE';
        const text = messageT > 0 ? message : st.loopsUsed === 1 && st.tick < 4 ? game.level.hint : '';
        if (text) c.fillText(text, W / 2, H - 62);
        for (const btn of buttons()) drawButton(c, btn, ctx.theme);
      },
    };
  });
}

let attract: { g: Ozvena; disp: { x: number; y: number }[]; step: number } | null = null;
const DEMO = 'RRR|RRRRRRDDLLLLLL';
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract) attract = { g: createOzvena(0), disp: [], step: 0 };
  const want = Math.floor(t * 3) % (DEMO.length + 6);
  if (want < attract.step) { attract = { g: createOzvena(0), disp: [], step: 0 }; }
  while (attract.step < Math.min(want, DEMO.length)) {
    const ch = DEMO[attract.step++]!;
    if (ch === '|') { attract.g.endLoop(); attract.disp = []; } else attract.g.act(ch as Move);
  }
  c.save();
  c.scale(canvas.width / W, canvas.height / H);
  c.fillStyle = '#0F0D2E';
  c.fillRect(0, 0, W, H);
  drawLevel(c, attract.g, t, attract.disp);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
