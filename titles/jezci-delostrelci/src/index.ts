/**
 * Ježčí dělostřelci — ←/→ chůze, ↑/↓ míření, mezerník držet = síla,
 * pustit = výstřel, X = jablko/granát. Myší/prstem: táhni od ježka
 * (směr a délka = úhel a síla), pusť = výstřel.
 */

import {
  banner, clickedButton, createMotion, createParticles, drawButton, drawHeader, ease, herniPaleta, mountCanvasGame,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { createDelostrelci, groundAt, H, HOG_R, MOVE_FUEL, slopeAt, W, type AiPlan, type Delostrelci, type Event, type Weapon } from '@vevit-games/rules/jezci-delostrelci';
import { manifest } from './manifest.js';
import { createGround, drawBlast, drawGrave, drawHealth, drawHog, drawHogShadow, drawMarker, drawPower, drawPreview, drawShot, drawSky, drawWater, drawWind, TEAM } from './render.js';

export { manifest };

export const hintAnchor = 'vpravo-nahore' as const;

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

const TEAM_NAME = ['Červený', 'Modrý', 'Zelený', 'Žlutý'];

/** Obraz jednoho souboje: poloha mezi kroky, natočení ježků, stopy a záblesky. Pravidla o něm nevědí. */
function createView(g: Delostrelci, motion: ReturnType<typeof createMotion>, fx: ReturnType<typeof createParticles>, still: boolean) {
  const s = g.state;
  const ground = createGround(s);
  let last = s.hogs.map((h) => ({ x: h.x, y: h.y }));
  let shot: { x: number; y: number } | null = null;
  let trail: [number, number][] = [];
  let ghost: [number, number][] = [];
  const roll = s.hogs.map(() => 0), step = s.hogs.map(() => 0), hurt = s.hogs.map(() => 0);
  const graves: { x: number; team: number; key: string }[] = [];
  const blasts: { x: number; y: number; r: number; t: number }[] = [];
  let drift = 0, spin = 0, tick = 0;
  return {
    /** Zavolat těsně před krokem pravidel. */
    before(): void {
      last = s.hogs.map((h) => ({ x: h.x, y: h.y }));
      shot = s.projectile ? { x: s.projectile.x, y: s.projectile.y } : null;
    },
    after(events: readonly Event[]): void {
      tick++;
      s.hogs.forEach((h, i) => {
        if (hurt[i]! > 0) hurt[i]!--;
        const air = h.y + HOG_R < groundAt(s.top, h.x) - 3, dx = h.x - last[i]!.x;
        // Ve vzduchu se ježek kutálí, na zemi se srovná podle svahu.
        if (air || Math.abs(h.vx) > 1.4) roll[i]! += h.vx * 0.075;
        else {
          const want = Math.max(-0.6, Math.min(0.6, Math.atan(slopeAt(s.top, h.x)))), turn = Math.PI * 2;
          const off = (((roll[i]! - want + Math.PI) % turn) + turn) % turn - Math.PI;
          roll[i] = want + off * 0.82;
        }
        step[i] = Math.abs(dx) > 0.2 && !air ? step[i]! + 0.42 : 0;
      });
      const pr = s.projectile;
      if (pr) {
        spin += pr.vx * 0.045;
        trail.push([pr.x, pr.y]);
        if (tick % 2 === 0) fx.emit({ x: pr.x, y: pr.y, count: 1, color: pr.weapon === 'jablko' ? '#FFFFFF' : '#C9CFD8', speed: 0.3, life: 26, size: 4, gravity: -0.01, shape: 'kruh' });
        if (pr.weapon === 'granat' && tick % 3 === 0) fx.emit({ x: pr.x, y: pr.y - 7, count: 1, color: '#FFD24A', speed: 1.4, life: 14, size: 2.4, shape: 'jiskra', glow: true });
      } else if (trail.length) { ghost = trail; trail = []; }
      // Listí letí s větrem, aby byl vítr vidět i mimo ukazatel.
      if (!still && Math.abs(s.wind) > 0.05 && tick % Math.round(34 - Math.abs(s.wind) * 22) === 0) {
        const side = s.wind > 0 ? -8 : W + 8;
        fx.emit({ x: side, y: 90 + ((tick * 53) % 240), count: 1, color: tick % 2 ? '#8FBF4D' : '#D9A441', speed: Math.abs(s.wind) * 4.5 + 0.8, speedVariance: 0.2, life: 190, size: 5, gravity: 0.004, drag: 1, angle: s.wind > 0 ? 0.08 : Math.PI - 0.08, spread: 0.2, shape: 'ulomek' });
      }
      for (const ev of events) {
        if (ev.type === 'vybuch') {
          blasts.push({ x: ev.x, y: ev.y, r: ev.r, t: 0 });
          fx.emit({ x: ev.x, y: ev.y, count: 34, color: '#FFB347', speed: 5, life: 26, size: 4, shape: 'jiskra', glow: true });
          fx.emit({ x: ev.x, y: ev.y, count: 26, color: '#6A4128', speed: 5.4, life: 70, size: 6, gravity: 0.2, angle: -Math.PI / 2, spread: 1.7, shape: 'ulomek' });
          fx.emit({ x: ev.x, y: ev.y, count: 12, color: '#7FBF46', speed: 4.4, life: 60, size: 3.4, gravity: 0.17, angle: -Math.PI / 2, spread: 1.5, shape: 'ulomek' });
          fx.emit({ x: ev.x, y: ev.y - 6, count: 14, color: '#4A4648', speed: 1.3, life: 70, size: 12, gravity: -0.03, shape: 'kruh' });
        }
        if (ev.type === 'zasah' || ev.type === 'pad') {
          hurt[ev.hog] = 50;
          const h = s.hogs[ev.hog]!;
          fx.emit({ x: h.x, y: h.y, count: 8, color: '#6B4A35', speed: 2.6, life: 30, size: 4, gravity: 0.12, shape: 'jiskra' });
        }
        if (ev.type === 'padl') { const h = s.hogs[ev.hog]!; graves.push({ x: h.x, team: h.team, key: `hrob${ev.hog}` }); motion.play(`hrob${ev.hog}`, 0.45, 0.25); fx.emit({ x: h.x, y: h.y, count: 16, color: '#F2F4F8', speed: 1.8, life: 40, size: 9, gravity: -0.03, shape: 'kruh' }); }
        const wet = ev.type === 'utonul' ? s.hogs[ev.hog]!.x : ev.type === 'cakl' ? ev.x : null;
        if (wet !== null) fx.emit({ x: Math.max(4, Math.min(W - 4, wet)), y: s.water, count: ev.type === 'utonul' ? 34 : 18, color: '#DDF3FF', speed: 4, life: 40, size: 3.4, gravity: 0.17, angle: -Math.PI / 2, spread: 1 });
      }
    },
    draw(c: CanvasRenderingContext2D, o: { time: number; dt: number; alpha: number; aiming: boolean; power: number; weapon: Weapon; preview: boolean }): void {
      const { time, dt, alpha } = o;
      if (!still) drift += s.wind * dt * 46;
      const water = motion.to('hladina', s.water, 2);
      drawSky(c, water, drift, still ? 0 : time);
      ground(c);
      for (const v of graves) if (v.x > 0 && v.x < W) drawGrave(c, v.x, groundAt(s.top, v.x) + 1, v.team, ease.back(motion.t(v.key)));
      const pos = s.hogs.map((h, i) => ({ x: last[i]!.x + (h.x - last[i]!.x) * alpha, y: last[i]!.y + (h.y - last[i]!.y) * alpha }));
      const showGhost = o.preview && ghost.length > 1;
      if (showGhost) { c.strokeStyle = 'rgba(255,255,255,0.4)'; c.lineWidth = 1.5; c.setLineDash([2, 7]); c.beginPath(); for (const [x, y] of ghost) c.lineTo(x, y); c.stroke(); c.setLineDash([]); }
      s.hogs.forEach((h, i) => { if (h.alive) drawHogShadow(c, s.top, pos[i]!.x, pos[i]!.y); });
      s.hogs.forEach((h, i) => {
        if (!h.alive) return;
        const now = i === s.turn && s.phase === 'mireni';
        drawHog(c, { hog: h, ...pos[i]!, roll: roll[i]!, step: step[i]!, aiming: now && o.aiming, time: still ? 0 : time, hurt: hurt[i]!, hp: h.hp, k: 1.12 });
        drawHealth(c, pos[i]!.x, pos[i]!.y, motion.to(`hp${i}`, h.hp, 6));
        if (now) drawMarker(c, pos[i]!.x, pos[i]!.y, h.team, still ? 0 : time);
      });
      const h = g.current();
      if (o.aiming && h.alive) {
        if (o.preview) drawPreview(c, g.preview(h.angle, o.power > 0.1 ? o.power : 0.45, h.facing, o.weapon, 15), TEAM[h.team]!);
        drawPower(c, h.x, h.y, o.power);
      }
      const pr = s.projectile;
      if (pr) drawShot(c, pr, shot ? shot.x + (pr.x - shot.x) * alpha : pr.x, shot ? shot.y + (pr.y - shot.y) * alpha : pr.y, spin);
      fx.render(c);
      for (const b of blasts) { b.t += dt / 0.42; if (b.t < 1) drawBlast(c, b.x, b.y, b.r, b.t); }
      while (blasts[0] && blasts[0].t >= 1) blasts.shift();
      drawWater(c, water, still ? 0 : time, s.wind);
    },
    /** Nový tah: stopa posledního výstřelu patří tomu, kdo střílel. */
    forget(): void { ghost = []; },
  };
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const mode = ctx.mode;
  const players = mode === 'lide4' || mode === 'pocitace3' ? 4 : 2;
  const ai = mode === 'pocitac' ? [0, 2] : mode === 'pocitace3' ? [0, 1, 2, 3] : [];
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    const g = createDelostrelci(ctx.seed, players, ai);
    const aiRng = createRng(`${ctx.seed}:ai`);
    const fx = createParticles(ctx.rng.fork('fx'), ctx.theme.lowQuality ? 150 : 500);
    const motion = createMotion(ctx.theme.reducedMotion);
    const view = createView(g, motion, fx, ctx.theme.reducedMotion);
    let weapon: Weapon = 'jablko';
    let power = 0;
    let charging = false;
    let drag: { x: number; y: number } | null = null;
    let aiTimer = 0;
    let aiPlan: AiPlan | null = null;
    let mind: ReturnType<Delostrelci['aiThink']> | null = null;
    let endTimer = 0;
    let tide = false;
    const s = g.state;
    const isAi = (): boolean => s.hogs[s.turn]!.ai > 0;

    const buttons = (): CanvasButton[] => s.phase !== 'mireni' || isAi() ? [] : [
      { id: 'zbran', label: weapon === 'jablko' ? '🍎 Jablko' : '💣 Granát', x: W - 140, y: 52, w: 128, h: 34 },
      { id: 'vlevo', label: '◀', x: 12, y: 52, w: 44, h: 34 },
      { id: 'vpravo', label: '▶', x: 62, y: 52, w: 44, h: 34 },
    ];
    const fire = (p: number): void => { g.fire(p, weapon); ctx.audio.play('shoot', 0.8); power = 0; charging = false; drag = null; };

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
          if (!aiPlan) {
            // Přemýšlí po kouscích, obraz se mezitím hýbe dál.
            mind ??= g.aiThink(h.ai, aiRng);
            for (let k = 0; k < 3 && !aiPlan; k++) { const r = mind.next(); if (r.done) aiPlan = r.value; }
            if (aiPlan) { mind = null; aiTimer = 40; weapon = aiPlan.weapon; }
          } else {
            h.facing = aiPlan.facing;
            h.angle += (aiPlan.angle - h.angle) * 0.12;
            power = Math.min(aiPlan.power, power + 1 / 70);
            if (--aiTimer <= 0 && power >= aiPlan.power - 0.001) { h.angle = aiPlan.angle; fire(aiPlan.power); aiPlan = null; }
          }
        }
        view.before();
        const events = g.step();
        view.after(events);
        for (const ev of events) {
          if (ev.type === 'vybuch') { api.juice.shake(9, 0.4); api.juice.freeze(0.04); ctx.audio.play('explode'); }
          if (ev.type === 'zasah' || ev.type === 'pad') {
            const h = s.hogs[ev.hog]!;
            api.juice.float(h.x, h.y - 46, `−${ev.damage}`, herniPaleta.cervena, 20);
            if (ev.type === 'pad') { api.juice.shake(3, 0.15); ctx.audio.play('land'); }
          }
          if (ev.type === 'padl') ctx.audio.play('lose', 1.2);
          if (ev.type === 'utonul') { const h = s.hogs[ev.hog]!; api.juice.float(Math.max(50, Math.min(W - 50, h.x)), s.water - 24, 'Žbluňk!', '#E3F4FF', 22); ctx.audio.play('splash'); }
          if (ev.type === 'cakl') ctx.audio.play('splash', 1.3);
          if (ev.type === 'odraz') ctx.audio.play('bounce');
          if (ev.type === 'priliv') { ctx.audio.play('whoosh', 0.7); if (!tide) { tide = true; api.juice.float(W / 2, H - 60, 'Voda stoupá!', '#E3F4FF', 26); } }
          if (ev.type === 'tah') { ctx.audio.play('click'); if (s.hogs.filter((h) => h.alive && !h.ai).length > 1) view.forget(); weapon = 'jablko'; }
          if (ev.type === 'konec') { endTimer = 110; motion.play('konec', 0.4, 0.3); }
        }
        if (endTimer > 0 && --endTimer === 0) {
          const me = s.hogs[0]!;
          const human = mode === 'pocitac' || mode === 'pocitace3';
          const win = human ? s.winner === 0 : s.winner !== null;
          api.finish({ win, score: win ? Math.max(0, me.hp) * 10 + Math.max(0, 40 - s.turns) * 20 : 0, stats: { tahy: s.turns } });
          ctx.audio.play(win ? 'win' : 'lose');
        }
      },
      draw(c, time, { dt, alpha }) {
        motion.tick(dt);
        const h = g.current(), mine = s.phase === 'mireni' && !isAi();
        view.draw(c, { time, dt, alpha, aiming: s.phase === 'mireni', power, weapon, preview: mine });
        const who = `${TEAM_NAME[h.team]}${h.ai ? ' (počítač)' : ''} na tahu`;
        const result = s.winner === null ? 'Remíza' : `Vyhrává ${TEAM_NAME[s.winner]}`;
        drawHeader(c, W, s.phase === 'konec' ? result : who, `Tah ${s.turns + 1}`, ctx.theme);
        drawWind(c, W / 2, 24, s.wind, ctx.theme.reducedMotion ? 0 : time);
        if (mine) {
          c.fillStyle = 'rgba(12,18,30,0.6)'; c.beginPath(); c.roundRect(114, 62, 84, 12, 6); c.fill();
          c.fillStyle = '#7BE08A'; c.beginPath(); c.roundRect(116, 64, Math.max(4, (80 * s.fuel) / MOVE_FUEL), 8, 4); c.fill();
        }
        if (s.phase === 'konec') banner(c, W / 2, H * 0.4, result, `Tahů: ${s.turns + 1}`, ease.back(motion.t('konec')), s.winner === null ? '#FFFFFF' : TEAM[s.winner]!);
        for (const b of buttons()) drawButton(c, b, ctx.theme);
      },
    };
  });
}

let attract: { g: Delostrelci; rng: ReturnType<typeof createRng>; motion: ReturnType<typeof createMotion>; fx: ReturnType<typeof createParticles>; view: ReturnType<typeof createView>; last: number; wait: number } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.g.state.phase === 'konec' || attract.g.state.turns > 12 || t < attract.last) {
    const g = createDelostrelci(`ukazka${Math.floor(t)}`, 3, [2, 2, 2]), motion = createMotion(), fx = createParticles(createRng('ukazka-fx'), 200);
    attract = { g, motion, fx, rng: createRng('ukazka'), view: createView(g, motion, fx, false), last: t, wait: 0 };
  }
  const { g, view, fx, motion } = attract, dt = Math.max(0, Math.min(0.1, t - attract.last));
  attract.last = t;
  motion.tick(dt);
  if (g.state.phase === 'mireni' && ++attract.wait > 45) {
    const plan = g.aiPlan(1, attract.rng);
    attract.wait = 0;
    g.current().facing = plan.facing; g.current().angle = plan.angle;
    g.fire(plan.power, plan.weapon);
  }
  view.before();
  view.after(g.step());
  fx.update();
  const scale = Math.max(canvas.width / W, canvas.height / H);
  c.save();
  c.translate((canvas.width - W * scale) / 2, (canvas.height - H * scale) * 0.75);
  c.scale(scale, scale);
  view.draw(c, { time: t, dt, alpha: 1, aiming: g.state.phase === 'mireni', power: 0, weapon: 'jablko', preview: false });
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
