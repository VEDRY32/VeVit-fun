/**
 * Čára — táhni prstem/myší = kreslíš (dokud stačí inkoust). Mezerník nebo
 * „Pustit" spustí kuličku. Z = smazat poslední čáru, R = kuličku zpět.
 */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, createParticles, herniPaleta, withAlpha, starsFor,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { BALL_R, canDrawAt, createCara, goalSegments, LEVELS, W, H, type Seg } from '@vevit-games/rules/cara';
import { manifest } from './manifest.js';

export { manifest };

export const keymap: Partial<Keymap> = { a: ['Space', 'Enter'], b: ['KeyZ', 'Backspace'], x: ['KeyR'] };
export const controlHints = [
  { action: 'pointer', label: 'Kreslit', keys: 'táhni' },
  { action: 'a', label: 'Pustit kuličku', keys: 'mezerník' },
  { action: 'b', label: 'Smazat čáru', keys: 'Z' },
];

export const touchControls: TouchControls = {
  left: [
    { action: 'b', label: 'Zpět', icon: '↶' },
  ],
  right: [
    { action: 'a', label: 'Pustit', icon: '▶', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'táhni', label: 'a nakresli kuličce cestu' },
];

type Game = ReturnType<typeof createCara>;

function line(c: CanvasRenderingContext2D, s: Seg): void { c.beginPath(); c.moveTo(s[0], s[1]); c.lineTo(s[2], s[3]); c.stroke(); }

function drawScene(c: CanvasRenderingContext2D, g: Game, t: number): void {
  const L = g.level;
  c.fillStyle = '#FFFBEB';
  c.fillRect(0, 0, W, H);
  c.strokeStyle = 'rgba(59,130,246,0.12)';
  c.lineWidth = 1;
  for (let y = 24; y < H; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
  for (const [x, y, w, h] of L.noDraw ?? []) {
    c.fillStyle = 'rgba(239,68,68,0.08)';
    c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(239,68,68,0.35)';
    c.setLineDash([6, 6]); c.strokeRect(x, y, w, h); c.setLineDash([]);
  }
  c.lineCap = 'round';
  c.strokeStyle = '#44403C'; c.lineWidth = 8;
  for (const s of L.walls) line(c, s);
  // Košík.
  const [gx, gy, gw] = L.goal;
  c.fillStyle = withAlpha(herniPaleta.zelena, 0.15 + Math.sin(t * 3) * 0.05);
  c.fillRect(gx, gy - 44, gw, 44);
  c.strokeStyle = '#15803D';
  for (const s of goalSegments(L.goal)) line(c, s);
  c.strokeStyle = '#B91C1C'; c.lineWidth = 6;
  for (const s of L.spikes ?? []) {
    line(c, s);
    const len = Math.hypot(s[2] - s[0], s[3] - s[1]);
    const ux = (s[2] - s[0]) / len, uy = (s[3] - s[1]) / len;
    c.fillStyle = '#DC2626';
    for (let d = 6; d < len; d += 14) {
      const x = s[0] + ux * d, y = s[1] + uy * d;
      c.beginPath(); c.moveTo(x - ux * 6, y - uy * 6); c.lineTo(x + uy * 12, y - ux * 12); c.lineTo(x + ux * 6, y + uy * 6); c.fill();
    }
  }
  c.strokeStyle = herniPaleta.fialova; c.lineWidth = 10;
  for (const s of L.bumpers ?? []) line(c, s);
  c.strokeStyle = '#1D4ED8'; c.lineWidth = 6;
  for (const stroke of g.state.lines) for (const s of stroke) line(c, s);
  const b = g.state.ball;
  c.fillStyle = 'rgba(0,0,0,0.15)';
  c.beginPath(); c.arc(b.x + 3, b.y + 4, BALL_R, 0, Math.PI * 2); c.fill();
  c.fillStyle = herniPaleta.oranzova;
  c.beginPath(); c.arc(b.x, b.y, BALL_R, 0, Math.PI * 2); c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 2;
  c.beginPath(); c.arc(b.x, b.y, BALL_R * 0.6, b.rot, b.rot + 1.6); c.stroke();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    let index = Math.min(LEVELS.length - 1, ctx.startLevel ?? 0);
    let game = createCara(index);
    const fx = createParticles(ctx.rng.fork('fx'), 200);
    let drawing: [number, number][] | null = null;
    let wait = 0;
    let total = 0;

    const pending = (): number => {
      if (!drawing) return 0;
      let n = 0;
      for (let i = 1; i < drawing.length; i++) n += Math.hypot(drawing[i]![0] - drawing[i - 1]![0], drawing[i]![1] - drawing[i - 1]![1]);
      return n;
    };
    const buttons = (): CanvasButton[] => {
      const y = 50;
      return game.state.running
        ? [{ id: 'reset', label: '↺ Kulička zpět', x: W - 170, y, w: 155, h: 34 }]
        : [
          { id: 'go', label: '▶ Pustit', x: W - 130, y, w: 115, h: 34, active: true },
          { id: 'undo', label: 'Zpět', x: W - 225, y, w: 85, h: 34 },
        ];
    };

    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        const s = game.state;
        if (wait > 0) {
          if (--wait === 0) {
            if (s.result === 'vyhra') {
              if (index + 1 >= LEVELS.length) { api.finish({ win: true, score: total, stats: { urovne: LEVELS.length }, leaderboard: !ctx.startLevel }); return; }
              index++;
              game = createCara(index);
              ctx.audio.play('levelUp');
            } else game.resetBall();
          }
          return;
        }
        const input = ctx.input;
        const p = input.pointer;
        if (p.released && !drawing) {
          const b = clickedButton(p, buttons());
          if (b?.id === 'go') { game.launch(); ctx.audio.play('click'); return; }
          if (b?.id === 'undo') { game.undo(); ctx.audio.play('click'); return; }
          if (b?.id === 'reset') { game.resetBall(); return; }
        }
        if (input.pressed('a')) { if (s.running) game.resetBall(); else game.launch(); }
        if (input.pressed('b')) game.undo();
        if (input.pressed('x')) game.resetBall();
        if (!s.running) {
          const overButton = clickedButton({ ...p, released: true }, buttons());
          if (p.pressed && !overButton && canDrawAt(game.level, p.x, p.y)) drawing = [[p.x, p.y]];
          if (drawing && p.down) {
            const last = drawing[drawing.length - 1]!;
            if (Math.hypot(p.x - last[0], p.y - last[1]) >= 8 && pending() + Math.hypot(p.x - last[0], p.y - last[1]) <= s.ink) drawing.push([p.x, p.y]);
          }
          if (drawing && !p.down) {
            if (drawing.length > 1) ctx.audio.play(game.addStroke(drawing) ? 'lock' : 'error');
            drawing = null;
          }
        }
        for (const ev of game.step()) {
          if (ev === 'naraz') ctx.audio.play('tick');
          if (ev === 'odraz') { ctx.audio.play('pickup'); api.juice.shake(4, 0.2); }
          if (ev === 'prohra') {
            ctx.audio.play('lose');
            fx.emit({ x: s.ball.x, y: Math.min(H - 10, s.ball.y), count: 20, color: herniPaleta.oranzova, speed: 3, life: 30 });
            api.juice.float(W / 2, H / 2, s.reason, herniPaleta.cervena, 26);
            wait = 70;
          }
          if (ev === 'vyhra') {
            const used = Math.round(game.level.ink - s.ink);
            total += used;
            api.score(total);
            ctx.emit({ type: 'level', index, stars: starsFor(used, game.level.par, game.level.par * 1.6) });
            ctx.audio.play('clear');
            fx.emit({ x: s.ball.x, y: s.ball.y, count: 40, color: herniPaleta.zluta, speed: 4, life: 45 });
            api.juice.float(W / 2, H / 2, `Koš! Inkoust ${used}`, herniPaleta.zelena, 30);
            wait = 100;
          }
        }
      },
      draw(c, t) {
        drawScene(c, game, t);
        if (drawing && drawing.length > 1) {
          c.strokeStyle = withAlpha('#1D4ED8', 0.6); c.lineWidth = 6; c.lineCap = 'round';
          c.beginPath(); c.moveTo(drawing[0]![0], drawing[0]![1]);
          for (const [x, y] of drawing) c.lineTo(x, y);
          c.stroke();
        }
        fx.render(c);
        const s = game.state;
        const left = Math.max(0, s.ink - pending());
        c.fillStyle = '#1C1917';
        c.fillRect(0, 0, W, 44);
        drawHeader(c, W, `${index + 1}. ${game.level.name}`, `Inkoust ${Math.round(left)}`, ctx.theme);
        c.fillStyle = 'rgba(147,197,253,0.2)';
        c.fillRect(W / 2 - 60, 16, 160, 10);
        c.fillStyle = '#60A5FA';
        c.fillRect(W / 2 - 60, 16, (160 * left) / game.level.ink, 10);
        if (index === 0 && !s.lines.length && !s.running) {
          c.fillStyle = '#57534E';
          c.font = '600 15px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Nakresli čáru, ať kulička dojede do zeleného košíku. Pak „Pustit".', W / 2, H - 16);
        }
        for (const btn of buttons()) drawButton(c, btn, ctx.theme);
      },
    };
  });
}

let attract: { g: Game; t0: number } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.g.state.result && t - attract.t0 > 6) {
    const g = createCara(0);
    g.addStroke([[277, 163], [220, 138], [160, 112], [107, 89]]);
    g.launch();
    attract = { g, t0: t };
  }
  attract.g.step();
  c.save();
  c.scale(canvas.width / W, canvas.height / H);
  drawScene(c, attract.g, t);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
