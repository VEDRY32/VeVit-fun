/** Oheň a Voda — kooperativní plošinovka pro dva na jedné klávesnici. */

import {
  banner, between, createLoop, createMotion, createReplayRecorder, createStage, createSurface, ease, herniPaleta, starsFor,
  type GameContext, type GameInstance, type GameModule, type Keymap, type Motion, type TouchControls,
} from '@vevit-games/engine';
import {
  BIT, createOhenVoda, HERO_H, HERO_W, TILE, type Hero, type HeroKind, type OhenVodaGame, type OhenVodaState,
} from '@vevit-games/rules/ohen-a-voda';
import { manifest } from './manifest.js';
import { createCave, createDark, drawButtonTile, drawCrate, drawDoor, drawGate, drawGem, drawGlow, drawHero, drawPool, LIGHT, poolsOf } from './render.js';

const VIEW_W = 624;
const VIEW_H = 338;

export { manifest };

/**
 * Voda hraje na šipkách (první sada), Oheň na WASD (druhá sada, kterou
 * portál přidá podle manifestu). Šipky proto nesmí mít WASD jako druhou
 * možnost, jinak by jedna klávesa hýbala oběma postavami.
 */
export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  up: ['ArrowUp'],
  down: ['ArrowDown'],
  a: ['ArrowUp'],
};

export const controlHints = [
  { action: 'left', label: 'Voda', keys: '← ↑ →' },
  { action: 'up', label: 'Oheň', keys: 'A W D' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up'], diagonals: true, player: 2, label: 'Oheň' },
  right: { dirs: ['left', 'right', 'up'], diagonals: true, label: 'Voda' },
};

export const touchHints = [
  { action: 'pointer', keys: 'každý palec', label: 'vede jednu postavu, šipka nahoru = skok' },
];

/** Sloupec brány odshora dolů; v úrovni je nejvýš jeden. */
function gateOf(rows: readonly string[]): { x: number; top: number; n: number } | null {
  const top = rows.findIndex((row) => row.includes('G'));
  if (top < 0) return null;
  let n = 1;
  const x = rows[top]!.indexOf('G');
  while (rows[top + n]?.[x] === 'G') n++;
  return { x, top, n };
}

/** Poloha všeho pohyblivého v jednom kroku, mezi kroky se dopočítává. */
interface Snapshot { ohen: [number, number]; voda: [number, number]; crates: [number, number][]; gate: number; level: number }
const snapshot = (s: OhenVodaState): Snapshot => ({
  ohen: [s.ohen.body.x, s.ohen.body.y], voda: [s.voda.body.x, s.voda.body.y],
  crates: s.crates.map((k) => [k.body.x, k.body.y]), gate: s.gate, level: s.level,
});

interface View {
  state: OhenVodaState;
  before: Snapshot;
  alpha: number;
  time: number;
  motion: Motion;
  phase: Record<HeroKind, number>;
  colorblind: boolean;
  simple: boolean;
}

/** Všechno kreslení jedné úrovně (společné pro hru i ukázku v menu). */
function createScene(): (c: CanvasRenderingContext2D, v: View) => void {
  const cave = createCave(VIEW_W, VIEW_H);
  const dark = createDark(VIEW_W, VIEW_H);
  let known: readonly string[] | null = null;
  let pools: ReturnType<typeof poolsOf> = [];
  let gate: ReturnType<typeof gateOf> = null;
  let buttons: [number, number][] = [];
  return (c, { state: s, before, alpha, time, motion, phase, colorblind, simple }) => {
    if (known !== s.rows) {
      known = s.rows;
      pools = poolsOf(s.rows);
      gate = gateOf(s.rows);
      buttons = s.rows.flatMap((row, y) => [...row].flatMap((ch, x): [number, number][] => (ch === 'B' ? [[x, y]] : [])));
    }
    const same = before.level === s.level && before.crates.length === s.crates.length;
    const mid = ([x, y]: [number, number], to: { x: number; y: number }): [number, number] => (same ? [between(x, to.x, alpha, 40), between(y, to.y, alpha, 40)] : [to.x, to.y]);
    const at = { ohen: mid(before.ohen, s.ohen.body), voda: mid(before.voda, s.voda.body) };

    cave(c, `uroven${s.level}`, s.rows);
    for (const kind of ['ohen', 'voda'] as const) {
      const door = s.doors[kind];
      drawDoor(c, door.x / TILE, door.y / TILE, kind, motion.to(`dvere-${kind}`, s[kind].atDoor ? 1 : 0, 9), time);
    }
    if (gate) drawGate(c, gate.x, gate.top, gate.n, ease.inOut(same ? between(before.gate, s.gate, alpha, 2) : s.gate));
    for (const [x, y] of buttons) drawButtonTile(c, x, y, motion.to('tlacitko', s.gateOpen ? 1 : 0, 18));
    s.crates.forEach((k, i) => drawCrate(c, ...mid(before.crates[i] ?? [k.body.x, k.body.y], k.body)));
    for (const gem of s.gems) if (!gem.taken) drawGem(c, gem, time);
    for (const kind of ['ohen', 'voda'] as const) {
      const hero = s[kind], [x, y] = at[kind];
      if (hero.dead) continue;
      drawHero(c, { kind, x, y, vx: hero.body.vx, vy: hero.body.vy, facing: motion.to(`smer-${kind}`, hero.facing, 16), onGround: hero.body.onGround, squash: 1 - motion.t(`dopad-${kind}`), phase: phase[kind] }, time);
    }
    for (const p of pools) drawPool(c, p, time, colorblind);
    if (simple) return;

    // Světlo: tma s průhledy a nad ní teplá a studená záře.
    const flicker = 1 + Math.sin(time * 9) * 0.03 + Math.sin(time * 23) * 0.02;
    const center = (kind: HeroKind): [number, number] => [at[kind][0] + HERO_W / 2, at[kind][1] + HERO_H / 2];
    dark(c, [
      [...center('ohen'), 170 * flicker], [...center('voda'), 140],
      ...pools.map((p): [number, number, number] => [(p.x + p.w / 2) * TILE, p.y * TILE + 6, 70 + p.w * 16]),
      ...(['ohen', 'voda'] as const).map((k): [number, number, number] => [s.doors[k].x + TILE / 2, s.doors[k].y, 80]),
      ...s.gems.filter((g) => !g.taken).map((g): [number, number, number] => [g.x, g.y, 46]),
    ]);
    c.save();
    c.globalCompositeOperation = 'lighter';
    if (!s.ohen.dead) drawGlow(c, ...center('ohen'), 120 * flicker, LIGHT.ohen, 0.3);
    if (!s.voda.dead) drawGlow(c, ...center('voda'), 100, LIGHT.voda, 0.2);
    for (const p of pools) drawGlow(c, (p.x + p.w / 2) * TILE, p.y * TILE + 6, 40 + p.w * 14, p.char === 'f' ? '#FF7A1F' : p.char === 'w' ? '#2E9BE6' : '#8FD93A', 0.26);
    for (const g of s.gems) if (!g.taken) drawGlow(c, g.x, g.y, 24, LIGHT[g.kind], 0.4);
    c.restore();
  };
}

let show: { game: OhenVodaGame; scene: ReturnType<typeof createScene>; motion: Motion; last: number; tick: number } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!show || t < show.last) show = { game: createOhenVoda('ukazka', 0), scene: createScene(), motion: createMotion(), last: t, tick: 0 };
  const { game, motion } = show;
  motion.tick(Math.min(0.1, t - show.last));
  show.last = t;
  // Oba pobíhají po svojí půlce horního patra a poskakují.
  for (let k = 0; k < 6 && show.tick < t * 60; k++, show.tick++) {
    const lead = (hero: Hero, from: number, to: number): number => {
      const x = hero.body.x / TILE;
      const dir = x < from ? 1 : x > to ? -1 : hero.facing;
      return (dir > 0 ? BIT.right : BIT.left) | (Math.floor(show!.tick / 40 + from) % 3 === 0 ? BIT.up : 0);
    };
    game.step(lead(game.state.ohen, 1.6, 6.5), lead(game.state.voda, 17, 21));
  }
  if (show.tick < t * 60) show.tick = Math.floor(t * 60);
  const scale = Math.max(canvas.width / VIEW_W, canvas.height / (VIEW_H - 30));
  c.save();
  c.translate((canvas.width - VIEW_W * scale) / 2, (canvas.height - VIEW_H * scale) / 2);
  c.scale(scale, scale);
  show.scene(c, { state: game.state, before: snapshot(game.state), alpha: 1, time: t, motion, phase: { ohen: t * 20, voda: t * 20 }, colorblind: false, simple: false });
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const input = ctx.input;
  const input2 = ctx.input2 ?? null;

  const game: OhenVodaGame = createOhenVoda(ctx.seed, ctx.startLevel ?? 0);
  let levelStartTick = 0;
  let tickCount = 0;
  const emitLevel = (index: number): void => {
    const seconds = (tickCount - levelStartTick) / 60;
    ctx.emit({ type: 'level', index, stars: starsFor(seconds, 60, 120) });
    levelStartTick = tickCount;
  };
  const recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let lastLevel = game.state.level;
  /** Kolik kroků je postava ve vzduchu — podle toho se pozná doskok. */
  const air: Record<HeroKind, number> = { ohen: 0, voda: 0 };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('win');
    const durationMs = game.state.ticks * (1000 / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      replay: recorder.finish(),
      stats: { uroven: game.state.level + 1 },
    });
    ctx.emit({
      type: 'win', score: game.state.score, durationMs,
      stats: { uroven: game.state.level + 1 },
    });
  };

  const stage = createStage(ctx, VIEW_W, VIEW_H);
  const scene = createScene();
  let before = snapshot(game.state);
  const phase: Record<HeroKind, number> = { ohen: 0, voda: 0 };
  stage.motion.play('nazev', 2.6);

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    const time = ctx.theme.reducedMotion ? 0 : stage.time;
    scene(c, { state: s, before, alpha, time, motion: stage.motion, phase, colorblind: ctx.theme.colorblind, simple: ctx.theme.lowQuality });
    stage.particles.render(c, alpha);

    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.font = '700 13px Inter, system-ui, sans-serif';
    c.fillStyle = 'rgba(10,8,24,0.62)';
    c.beginPath(); c.roundRect(6, 4, 214, 19, 9); c.roundRect(VIEW_W - 96, 4, 90, 19, 9); c.fill();
    c.fillStyle = '#F1ECFF';
    c.fillText(`Úroveň ${s.level + 1}/${game.levels.length} · ${game.levels[s.level]?.name ?? ''}`, 15, 14);
    c.textAlign = 'right';
    c.fillStyle = herniPaleta.zluta;
    c.fillText(String(Math.round(stage.motion.to('skore', s.score, 9))), VIEW_W - 16, 14);
    const left = s.gems.filter((g) => !g.taken).length;
    c.textAlign = 'left'; c.fillStyle = '#CFC7EA'; c.font = '600 12px Inter, system-ui, sans-serif';
    c.fillText(`◆ ${left}`, VIEW_W - 86, 14);

    const intro = stage.motion.t('nazev');
    if (s.failed) banner(c, VIEW_W / 2, VIEW_H / 2, `${s.ohen.dead ? 'Oheň uhasl' : 'Voda se vypařila'}`, 'Úroveň se hned postaví znovu', ease.back(stage.motion.t('konec')), herniPaleta.cervena);
    else if (s.levelDone) banner(c, VIEW_W / 2, VIEW_H / 2, 'Oba ve dveřích!', left ? `Zbyly krystaly: ${left}` : 'Všechny krystaly, +300', ease.back(stage.motion.t('konec')), herniPaleta.zelena);
    else if (intro < 1) { c.globalAlpha = Math.min(1, (1 - intro) * 5); banner(c, VIEW_W / 2, 62, game.levels[s.level]?.name ?? '', '', ease.back(Math.min(1, intro * 8)), herniPaleta.zluta); c.globalAlpha = 1; }
  };

  /** Zvuky a částice podle toho, co se v kroku změnilo. */
  const effects = (was: { air: Record<HeroKind, number>; gate: boolean; failed: boolean; done: boolean }): void => {
    const s = game.state, fx = stage.particles, tick = s.ticks;
    for (const kind of ['ohen', 'voda'] as const) {
      const { body: b } = s[kind], x = b.x + HERO_W / 2, foot = b.y + HERO_H;
      phase[kind] += Math.abs(b.vx) * 0.45;
      if (!b.onGround && b.vy < -8.5 && was.air[kind] >= 0) { ctx.audio.play('jump', kind === 'ohen' ? 0.95 : 1.15); fx.emit({ x, y: foot, count: 5, color: '#B9B0D0', speed: 1.1, life: 16, size: 4, gravity: 0, shape: 'kruh' }); }
      if (b.onGround && was.air[kind] > 5) { stage.motion.play(`dopad-${kind}`, 0.22); ctx.audio.play('land'); fx.emit({ x, y: foot, count: 8, color: '#A79FC4', speed: 1.5, life: 20, size: 4, gravity: 0, shape: 'kruh' }); }
      if (tick % (kind === 'ohen' ? 5 : 9) === 0 && !s[kind].dead) {
        if (kind === 'ohen') fx.emit({ x, y: b.y + 4, count: 1, color: '#FFB04A', speed: 0.7, life: 26, size: 2.6, gravity: -0.05, shape: 'jiskra', glow: true });
        else if (Math.abs(b.vx) > 1) fx.emit({ x, y: foot - 5, count: 1, color: '#8FD8FF', speed: 0.8, life: 20, size: 2.6, gravity: 0.12, shape: 'kruh' });
      }
    }
    // Když se oheň s vodou dotknou, zasyčí to párou.
    const dx = s.ohen.body.x - s.voda.body.x, dy = s.ohen.body.y - s.voda.body.y;
    if (Math.hypot(dx, dy) < 19 && tick % 4 === 0 && !s.failed) fx.emit({ x: s.voda.body.x + dx / 2 + 8, y: s.voda.body.y + dy / 2 + 6, count: 2, color: '#E8EEF8', speed: 0.7, life: 38, size: 6, gravity: -0.05, shape: 'kruh' });
    for (const k of s.crates) if (k.pushed && k.body.onGround && tick % 6 === 0) fx.emit({ x: k.body.x + (k.body.vx > 0 ? 0 : k.body.w), y: k.body.y + k.body.h, count: 2, color: '#9A8FB8', speed: 0.8, life: 18, size: 4, gravity: -0.01, shape: 'kruh' });
    if (s.gateOpen !== was.gate && !s.failed) ctx.audio.play(s.gateOpen ? 'click' : 'slide', s.gateOpen ? 1 : 0.8);
    if (s.failed && !was.failed) {
      const kind: HeroKind = s.ohen.dead ? 'ohen' : 'voda', b = s[kind].body, x = b.x + HERO_W / 2, y = b.y + HERO_H / 2;
      stage.motion.play('konec', 0.3);
      ctx.audio.play('hit');
      stage.juice.shake(6, 0.3);
      fx.emit({ x, y, count: 26, color: LIGHT[kind], speed: 3.4, life: 34, size: 4, gravity: 0.1, shape: kind === 'ohen' ? 'jiskra' : 'kruh', glow: kind === 'ohen' });
      fx.emit({ x, y, count: 18, color: '#E8EEF8', speed: 1.3, life: 55, size: 8, gravity: -0.06, shape: 'kruh' });
    }
    if (s.levelDone && !was.done) {
      stage.motion.play('konec', 0.35);
      ctx.audio.play('clear');
      for (const kind of ['ohen', 'voda'] as const) fx.emit({ x: s.doors[kind].x + TILE / 2, y: s.doors[kind].y, count: 24, color: LIGHT[kind], speed: 2.8, life: 40, size: 4, gravity: -0.02, shape: 'jiskra', glow: true });
    }
  };

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        input2?.sample();
        const maskVoda = input.snapshot();
        const maskOhen = input2?.snapshot() ?? 0;
        // Do replaye jde obojí v jedné masce: první hráč dole, druhý nahoře.
        recorder.record((maskVoda & 0xffff) | ((maskOhen & 0xffff) << 16));

        before = snapshot(game.state);
        const taken = game.state.gems.map((g) => g.taken);
        const was = { air: { ...air }, gate: game.state.gateOpen, failed: game.state.failed, done: game.state.levelDone };
        game.step(maskOhen, maskVoda);
        tickCount++;
        for (const kind of ['ohen', 'voda'] as const) air[kind] = game.state[kind].body.onGround ? 0 : air[kind] + 1;
        if (game.state.level === before.level) {
          effects(was);
          game.state.gems.forEach((g, i) => {
            if (!g.taken || taken[i] !== false) return;
            stage.juice.float(g.x, g.y - 12, '+100', LIGHT[g.kind], 15);
            stage.particles.emit({ x: g.x, y: g.y, count: 16, color: LIGHT[g.kind], speed: 2.6, life: 28, size: 4, gravity: 0, shape: 'jiskra', glow: true });
          });
        }

        if (game.state.score !== lastScore) {
          ctx.audio.play('pickup');
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.level !== lastLevel) {
          emitLevel(lastLevel);
          lastLevel = game.state.level;
          stage.motion.play('nazev', 2.6);
          ctx.audio.play('levelUp');
        }
        if (game.state.won) {
          emitLevel(game.state.level);
          stage.celebrate();
          finish();
        }
      },
      frozen: stage.juice.frozen,
      render(alpha, dt) { stage.frame(surface, dt, (c) => draw(c, finished ? 1 : alpha)); },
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
      surface.destroy();
    },
  };
}

export const hintAnchor = 'vlevo-nahore' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
