/**
 * Čára — táhni prstem/myší = kreslíš (dokud stačí inkoust). Mezerník nebo
 * „Pustit" spustí kuličku. Z = smazat poslední čáru, R = kuličku zpět.
 */

import {
  between, clickedButton, createMotion, createParticles, drawButton, drawHeader, ease, herniPaleta, mountCanvasGame, starsFor,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { BALL_R, canDrawAt, createCara, LEVELS, W, H } from '@vevit-games/rules/cara';
import { manifest } from './manifest.js';
import { drawPage, drawPencil, pencil } from './render.js';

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
type Point = { x: number; y: number };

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
    let game = createCara(index);
    const fx = createParticles(ctx.rng.fork('fx'), 200);
    let drawing: [number, number][] | null = null;
    let wait = 0;
    let total = 0;
    const motion = createMotion(ctx.theme.reducedMotion);
    /** Kudy kulička jela teď a při minulém pokusu. */
    let path: Point[] = [];
    let last: Point[] = [];
    let prev = { x: game.state.ball.x, y: game.state.ball.y, rot: 0 };
    let spent = 0;
    let mouse = false;
    let seen = { x: -1, y: -1 };
    const snap = (): void => { const b = game.state.ball; prev = { x: b.x, y: b.y, rot: b.rot }; };
    const release = (): void => { path = []; game.launch(); snap(); ctx.audio.play('whoosh', 1.3); };
    const back = (): void => { if (path.length > 3) last = path; path = []; game.resetBall(); snap(); };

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
              last = []; path = [];
              snap();
              ctx.audio.play('levelUp');
            } else back();
          }
          return;
        }
        const input = ctx.input;
        const p = input.pointer;
        if (p.released && !drawing) {
          const b = clickedButton(p, buttons());
          if (b?.id === 'go') { release(); return; }
          if (b?.id === 'undo') { game.undo(); ctx.audio.play('click'); return; }
          if (b?.id === 'reset') { back(); return; }
        }
        if (input.pressed('a')) { if (s.running) back(); else release(); }
        if (input.pressed('b') && !s.running) { game.undo(); ctx.audio.play('click'); }
        if (input.pressed('x')) back();
        if (!s.running) {
          const overButton = clickedButton({ ...p, released: true }, buttons());
          if (p.pressed && !overButton && canDrawAt(game.level, p.x, p.y)) drawing = [[p.x, p.y]];
          if (drawing && p.down) {
            const last = drawing[drawing.length - 1]!;
            if (Math.hypot(p.x - last[0], p.y - last[1]) >= 8 && pending() + Math.hypot(p.x - last[0], p.y - last[1]) <= s.ink) {
              drawing.push([p.x, p.y]);
              if (drawing.length % 3 === 0) ctx.audio.play('tick', 1.8);
              fx.emit({ x: p.x, y: p.y, count: 1, color: '#5B6BA8', speed: 0.6, life: 16, size: 2, gravity: 0.06 });
            }
          }
          if (drawing && !p.down) {
            if (drawing.length > 1) { if (game.addStroke(drawing)) ctx.audio.play('lock'); else { ctx.audio.play('error'); motion.play('nejde', 0.9); } }
            drawing = null;
          }
        }
        snap();
        const before = { vx: s.ball.vx, vy: s.ball.vy };
        const events = game.step();
        if (s.running && s.tick % 2 === 0) path.push({ x: s.ball.x, y: s.ball.y });
        const slam = Math.hypot(s.ball.vx - before.vx, s.ball.vy - before.vy);
        if (s.running && slam > 1.4) fx.emit({ x: s.ball.x, y: s.ball.y + BALL_R * 0.8, count: Math.min(10, Math.round(slam * 2)), color: '#B9A98A', speed: 0.5 + slam * 0.2, life: 22, size: 4, shape: 'kruh', drag: 0.94 });
        for (const ev of events) {
          if (ev === 'naraz') ctx.audio.play('tick');
          if (ev === 'odraz') { ctx.audio.play('bounce'); motion.play('guma', 0.5); api.juice.shake(4, 0.2); }
          if (ev === 'prohra') {
            ctx.audio.play('lose');
            fx.emit({ x: s.ball.x, y: Math.min(H - 10, s.ball.y), count: 20, color: herniPaleta.oranzova, speed: 3, life: 30 });
            motion.play('konec', 0.35);
            wait = 70;
          }
          if (ev === 'vyhra') {
            const used = Math.round(game.level.ink - s.ink);
            total += used;
            api.score(total);
            ctx.emit({ type: 'level', index, stars: starsFor(used, game.level.par, game.level.par * 1.6) });
            ctx.audio.play('clear');
            spent = used;
            motion.play('konec', 0.35);
            fx.emit({ x: s.ball.x, y: s.ball.y, count: 40, color: herniPaleta.zluta, speed: 4, life: 45 });
            wait = 100;
          }
        }
      },
      draw(c, time, { alpha, dt }) {
        motion.tick(dt);
        const s = game.state, b = s.ball, live = s.running && wait === 0;
        const ball = live ? { x: between(prev.x, b.x, alpha), y: between(prev.y, b.y, alpha), rot: between(prev.rot, b.rot, alpha) } : b;
        drawPage(c, game, ctx.theme.reducedMotion ? 0 : time, {
          ball, trail: live && !ctx.theme.reducedMotion ? path.slice(-9) : [], last, kick: motion.running('guma') ? 1 - motion.t('guma') : 0, glow: s.result === 'vyhra' ? 1 : 0,
        });
        if (drawing && drawing.length > 1) pencil(c, drawing, 99, 0.75);
        fx.render(c);
        const p = ctx.input.pointer;
        // Prst se bez dotyku nehýbe, tužka tedy patří jen myši.
        if (!p.down && !p.released && seen.x >= 0 && (p.x !== seen.x || p.y !== seen.y)) mouse = true;
        seen = { x: p.x, y: p.y };
        if (!s.running && p.y > 90 && (drawing || mouse)) drawPencil(c, p.x, p.y, !!drawing);
        const left = Math.max(0, s.ink - pending());
        c.fillStyle = '#1C1917';
        c.fillRect(0, 0, W, 44);
        drawHeader(c, W, `${index + 1}. ${game.level.name}`, `Inkoust ${Math.round(left)}`, ctx.theme);
        // Ukazatel inkoustu se značkou, kolik ho stačí na tři hvězdy.
        const gx = W / 2 - 60, gw = 160, best = Math.max(0, 1 - game.level.par / game.level.ink);
        c.fillStyle = 'rgba(147,197,253,0.18)';
        c.beginPath(); c.roundRect(gx, 15, gw, 13, 6); c.fill();
        c.fillStyle = left / game.level.ink >= best ? '#6FA8FF' : '#F2B35A';
        c.beginPath(); c.roundRect(gx, 15, Math.max(8, (gw * left) / game.level.ink), 13, 6); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.4)';
        c.fillRect(gx + 5, 17, Math.max(0, (gw * left) / game.level.ink - 10), 2);
        c.fillStyle = '#FFE08A';
        c.fillRect(gx + gw * best - 1, 11, 2, 21);
        c.font = '700 11px Inter, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText('★', gx + gw * best, 9);
        if (index === 0 && !s.lines.length && !s.running) {
          c.fillStyle = '#57534E';
          c.font = '600 15px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Nakresli čáru, ať kulička dojede do zeleného košíku. Pak „Pustit".', W / 2, 112);
        }
        if (motion.running('nejde')) {
          c.fillStyle = '#C0392B';
          c.font = '700 15px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Tudy čáru vést nejde.', W / 2, H - 38);
        }
        if (wait > 0) banner(c, s.result === 'vyhra' ? 'Koš!' : s.reason, s.result === 'vyhra' ? `Spotřebovaný inkoust ${spent}` : 'Zkus čáru upravit', H / 2, ease.back(motion.t('konec')), s.result === 'vyhra' ? '#8FF0B4' : '#FFB08F');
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
  drawPage(c, attract.g, t);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
