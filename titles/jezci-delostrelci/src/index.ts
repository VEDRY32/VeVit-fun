/**
 * Ježčí dělostřelci — ←/→ chůze, ↑/↓ míření, mezerník držet = síla,
 * pustit = výstřel, X = jablko/granát. Myší/prstem: táhni od ježka
 * (směr a délka = úhel a síla), pusť = výstřel.
 */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, createParticles, herniPaleta, withAlpha,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { createDelostrelci, HOG_R, MOVE_FUEL, W, H, WATER, type Delostrelci, type Weapon } from '@vevit-games/rules/jezci-delostrelci';
import { manifest } from './manifest.js';

export { manifest };

export const keymap: Partial<Keymap> = { a: ['Space'], x: ['KeyX'] };
export const controlHints = [
  { action: 'left', label: 'Chůze / míření', keys: '← → / ↑ ↓' },
  { action: 'a', label: 'Síla (držet) a výstřel', keys: 'mezerník' },
  { action: 'x', label: 'Jablko / granát', keys: 'X' },
  { action: 'pointer', label: 'Zamířit tahem od ježka', keys: 'táhni' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'] },
  right: [
    { action: 'x', label: 'Zbraň', icon: '🍎' },
    { action: 'a', label: 'Síla a výstřel', icon: '◎', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'táhni od ježka', label: 'míření a síla, puštěním vystřelíš' },
];

const TEAM = ['#EF4444', '#3B82F6', '#22C55E', '#EAB308'];
const TEAM_NAME = ['Červený', 'Modrý', 'Zelený', 'Žlutý'];

function drawWorld(c: CanvasRenderingContext2D, g: Delostrelci, t: number): void {
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#7DD3FC');
  sky.addColorStop(1, '#E0F2FE');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  c.fillStyle = 'rgba(255,255,255,0.8)';
  for (let k = 0; k < 4; k++) {
    const x = ((k * 230 + t * 8 * (1 + k * 0.3)) % (W + 160)) - 80;
    c.beginPath(); c.ellipse(x, 70 + k * 22, 50, 16, 0, 0, Math.PI * 2); c.ellipse(x + 30, 62 + k * 22, 34, 14, 0, 0, Math.PI * 2); c.fill();
  }
  const top = g.state.top;
  c.fillStyle = '#92400E';
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x < W; x += 2) c.lineTo(x, top[x]!);
  c.lineTo(W, H);
  c.fill();
  c.strokeStyle = '#4D7C0F';
  c.lineWidth = 6;
  c.beginPath();
  for (let x = 0; x < W; x += 2) { if (x === 0) c.moveTo(x, top[x]! + 2); else c.lineTo(x, top[x]! + 2); }
  c.stroke();
  c.fillStyle = 'rgba(37,99,235,0.85)';
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= W; x += 10) c.lineTo(x, WATER + Math.sin(x * 0.05 + t * 2) * 3);
  c.lineTo(W, H);
  c.fill();
}

function drawHog(c: CanvasRenderingContext2D, g: Delostrelci, i: number, t: number, active: boolean): void {
  const h = g.state.hogs[i]!;
  if (!h.alive) return;
  c.save();
  c.translate(h.x, h.y);
  c.scale(h.facing, 1);
  c.fillStyle = '#57534E';
  for (let k = 0; k < 9; k++) { const a = Math.PI * 0.95 + (k / 8) * Math.PI * 1.1; c.beginPath(); c.moveTo(Math.cos(a) * 6, Math.sin(a) * 6); c.lineTo(Math.cos(a) * 15, Math.sin(a) * 15); c.lineTo(Math.cos(a + 0.25) * 6, Math.sin(a + 0.25) * 6); c.fill(); }
  c.fillStyle = '#A8A29E';
  c.beginPath(); c.ellipse(0, 0, HOG_R + 1, HOG_R - 1, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#FDE68A';
  c.beginPath(); c.ellipse(6, 2, 6, 5, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#111';
  c.beginPath(); c.arc(12, 2, 2, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(6, -1, 1.5, 0, Math.PI * 2); c.fill();
  c.fillStyle = TEAM[h.team]!;
  c.fillRect(-8, -9, 14, 3);
  c.restore();
  c.font = '700 11px Inter, system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillStyle = TEAM[h.team]!;
  c.fillText(String(Math.max(0, h.hp)), h.x, h.y - 20);
  if (active) { c.fillStyle = TEAM[h.team]!; c.beginPath(); c.moveTo(h.x - 6, h.y - 40 + Math.sin(t * 6) * 3); c.lineTo(h.x + 6, h.y - 40 + Math.sin(t * 6) * 3); c.lineTo(h.x, h.y - 32 + Math.sin(t * 6) * 3); c.fill(); }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const mode = ctx.mode;
  const players = mode === 'lide4' || mode === 'pocitace3' ? 4 : 2;
  const ai = mode === 'pocitac' ? [0, 2] : mode === 'pocitace3' ? [0, 1, 2, 3] : [];
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    const g = createDelostrelci(ctx.seed, players, ai);
    const aiRng = createRng(`${ctx.seed}:ai`);
    const fx = createParticles(ctx.rng.fork('fx'), 500);
    let weapon: Weapon = 'jablko';
    let power = 0;
    let charging = false;
    let drag: { x: number; y: number } | null = null;
    let aiTimer = 0;
    let aiPlan: ReturnType<Delostrelci['aiPlan']> | null = null;
    let endTimer = 0;
    const s = g.state;
    const isAi = (): boolean => s.hogs[s.turn]!.ai > 0;

    const buttons = (): CanvasButton[] => s.phase !== 'mireni' || isAi() ? [] : [
      { id: 'zbran', label: weapon === 'jablko' ? '🍎 Jablko' : '💣 Granát', x: W - 140, y: 52, w: 128, h: 34 },
      { id: 'vlevo', label: '◀', x: 12, y: 52, w: 44, h: 34 },
      { id: 'vpravo', label: '▶', x: 62, y: 52, w: 44, h: 34 },
    ];
    const fire = (p: number): void => { g.fire(p, weapon); ctx.audio.play('rotate'); power = 0; charging = false; drag = null; };

    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        const input = ctx.input;
        const p = input.pointer;
        if (s.phase === 'mireni' && !isAi()) {
          const h = g.current();
          if (input.held('left')) g.walk(-1);
          if (input.held('right')) g.walk(1);
          if (input.held('up')) g.aim(-0.025);
          if (input.held('down')) g.aim(0.025);
          if (input.pressed('x')) weapon = weapon === 'jablko' ? 'granat' : 'jablko';
          if (input.held('a')) { charging = true; power = Math.min(1, power + 1 / 75); }
          else if (charging) fire(power);
          const b = p.pressed ? clickedButton({ ...p, released: true }, buttons()) : null;
          if (b?.id === 'zbran') weapon = weapon === 'jablko' ? 'granat' : 'jablko';
          else if (!b && p.pressed && p.y > 90) drag = { x: p.x, y: p.y };
          if (p.down && !drag) {
            const hb = clickedButton({ ...p, released: true }, buttons());
            if (hb?.id === 'vlevo') g.walk(-1);
            if (hb?.id === 'vpravo') g.walk(1);
          }
          if (drag && p.down) {
            const dx = p.x - h.x, dy = p.y - h.y;
            if (Math.abs(dx) > 4) h.facing = dx > 0 ? 1 : -1;
            h.angle = Math.max(-Math.PI / 2 + 0.05, Math.min(0.35, Math.atan2(dy, Math.abs(dx))));
            power = Math.min(1, Math.hypot(dx, dy) / 200);
          }
          if (drag && !p.down) { if (power > 0.12) fire(power); else { drag = null; power = 0; } }
        }
        if (s.phase === 'mireni' && isAi()) {
          const h = g.current();
          if (!aiPlan) { aiTimer = 50; aiPlan = g.aiPlan(h.ai, aiRng); }
          h.facing = aiPlan.facing;
          h.angle += (aiPlan.angle - h.angle) * 0.1;
          power = Math.min(aiPlan.power, power + 1 / 75);
          if (--aiTimer <= 0 && power >= aiPlan.power - 0.001) { h.angle = aiPlan.angle; weapon = 'jablko'; fire(aiPlan.power); aiPlan = null; }
        }
        for (const ev of g.step()) {
          if (ev.type === 'vybuch') {
            fx.emit({ x: ev.x, y: ev.y, count: 40, color: '#FB923C', speed: 4, life: 30 });
            fx.emit({ x: ev.x, y: ev.y, count: 20, color: '#78350F', speed: 3, life: 40, gravity: 0.15 });
            api.juice.shake(8, 0.35);
            ctx.audio.play('hit');
          }
          if (ev.type === 'zasah') { const h = s.hogs[ev.hog]!; api.juice.float(h.x, h.y - 30, `−${ev.damage}`, herniPaleta.cervena, 18); }
          if (ev.type === 'utonul') { const h = s.hogs[ev.hog]!; api.juice.float(Math.max(40, Math.min(W - 40, h.x)), WATER - 20, 'Žbluňk!', '#1D4ED8', 20); ctx.audio.play('lose'); }
          if (ev.type === 'odraz') ctx.audio.play('tick');
          if (ev.type === 'tah') ctx.audio.play('click');
          if (ev.type === 'konec') endTimer = 90;
        }
        if (endTimer > 0 && --endTimer === 0) {
          const me = s.hogs[0]!;
          const human = mode === 'pocitac' || mode === 'pocitace3';
          const win = human ? s.winner === 0 : s.winner !== null;
          api.finish({ win, score: win ? Math.max(0, me.hp) * 10 + Math.max(0, 40 - s.turns) * 20 : 0, stats: { tahy: s.turns } });
          ctx.audio.play(win ? 'win' : 'lose');
        }
      },
      draw(c, t) {
        drawWorld(c, g, t);
        s.hogs.forEach((_, i) => drawHog(c, g, i, t, i === s.turn && s.phase === 'mireni'));
        const h = g.current();
        if (s.phase === 'mireni' && h.alive) {
          const len = 30 + power * 70;
          c.strokeStyle = withAlpha(TEAM[h.team]!, 0.9);
          c.setLineDash([4, 5]);
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(h.x, h.y);
          c.lineTo(h.x + Math.cos(h.angle) * h.facing * len, h.y + Math.sin(h.angle) * len);
          c.stroke();
          c.setLineDash([]);
        }
        const pr = s.projectile;
        if (pr) {
          c.fillStyle = pr.weapon === 'jablko' ? '#DC2626' : '#166534';
          c.beginPath(); c.arc(pr.x, pr.y, 6, 0, Math.PI * 2); c.fill();
          if (pr.weapon === 'jablko') { c.fillStyle = '#16A34A'; c.fillRect(pr.x, pr.y - 9, 4, 3); }
          else { c.fillStyle = '#111'; c.font = '700 11px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(String(Math.ceil(pr.fuse / 60)), pr.x, pr.y - 10); }
        }
        fx.render(c);
        const who = `${TEAM_NAME[h.team]}${h.ai ? ' (počítač)' : ''} na tahu`;
        drawHeader(c, W, s.phase === 'konec' ? (s.winner === null ? 'Remíza' : `Vyhrává ${TEAM_NAME[s.winner]}`) : who, `Vítr ${s.wind > 0 ? '→' : s.wind < 0 ? '←' : '·'} ${Math.abs(s.wind * 10).toFixed(0)}`, ctx.theme);
        // Ukazatel větru a síly.
        c.fillStyle = 'rgba(0,0,0,0.25)';
        c.fillRect(W / 2 - 60, 16, 120, 8);
        c.fillStyle = '#F8FAFC';
        c.fillRect(W / 2, 16, s.wind * 60, 8);
        if (s.phase === 'mireni' && !isAi()) {
          c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(W / 2 - 100, H - 26, 200, 12);
          c.fillStyle = power > 0.8 ? herniPaleta.cervena : herniPaleta.zluta; c.fillRect(W / 2 - 100, H - 26, 200 * power, 12);
          c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(116, 64, 80, 8);
          c.fillStyle = '#F8FAFC'; c.fillRect(116, 64, (80 * s.fuel) / MOVE_FUEL, 8);
        }
        for (const b of buttons()) drawButton(c, b, ctx.theme);
      },
    };
  });
}

let attract: { g: Delostrelci; rng: ReturnType<typeof createRng> } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.g.state.phase === 'konec' || attract.g.state.turns > 12) attract = { g: createDelostrelci(`ukazka${Math.floor(t)}`, 3, [2, 2, 2]), rng: createRng('ukazka') };
  const g = attract.g;
  if (g.state.phase === 'mireni' && g.state.settle++ > 40) {
    const plan = g.aiPlan(1, attract.rng);
    g.current().facing = plan.facing; g.current().angle = plan.angle;
    g.fire(plan.power, 'jablko');
  }
  g.step();
  c.save();
  c.scale(canvas.width / W, canvas.height / H);
  drawWorld(c, g, t);
  g.state.hogs.forEach((_, i) => drawHog(c, g, i, t, false));
  const pr = g.state.projectile;
  if (pr) { c.fillStyle = '#DC2626'; c.beginPath(); c.arc(pr.x, pr.y, 6, 0, Math.PI * 2); c.fill(); }
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
