/** Pouliční bitka — mlátička z boku s hloubkou ulice. */

import {
  herniPaleta,
  createLoop, createSurface, createStage, between, createReplayRecorder, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createPoulicniBitka, WORLD_W, WORLD_H, ATTACK_TICKS,
  FIGHTER_W, FIGHTER_H, type BitkaGame, type Fighter, type Enemy,
} from '@vevit-games/rules/poulicni-bitka';
import { manifest } from './manifest.js';
import { LOOKS, drawDaze, drawFighter, drawRain, drawStreet } from './render.js';

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  a: ['Space', 'KeyJ'],
  b: ['KeyK'],
};

export const controlHints = [
  { action: 'left', label: 'Pohyb po ulici i do hloubky', keys: '← ↑ → ↓' },
  { action: 'a', label: 'Pěst', keys: 'mezerník' },
  { action: 'b', label: 'Kop', keys: 'K' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'], diagonals: true },
  right: [
    { action: 'b', label: 'Kop', icon: '🦵' },
    { action: 'a', label: 'Pěst', icon: '✊', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'přejeď palcem', label: 'po kříži = pohyb i do hloubky' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const scale = Math.max(canvas.width / WORLD_W, canvas.height / WORLD_H);
  c.save();
  c.translate((canvas.width - WORLD_W * scale) / 2, canvas.height - WORLD_H * scale);
  c.scale(scale, scale);
  drawStreet(c, t);
  // Dvě pěsti, kop a soupeř na zemi.
  const k = (t * 0.75) % 1;
  const beat = k < 0.24 ? 0 : k < 0.48 ? 1 : 2;
  const phase = Math.min(1, ((k - beat * 0.24) / 0.24) * 1.2);
  const hurt = phase > 0.4 && phase < 0.9 ? 1 - Math.abs(phase - 0.65) * 4 : 0;
  const down = beat === 2 ? Math.min(1, Math.max(0, (k - 0.6) * 7)) * Math.min(1, (1 - k) * 9) : 0;
  drawFighter(c, 520, 300, LOOKS.hromotluk, { walk: 0, attack: null, phase: 0, hurt: 0, down: 0, facing: -1, step: 0 }, t);
  drawFighter(c, 380 + down * 26, 340, LOOKS.rvac, { walk: 0, attack: null, phase: 0, hurt: Math.max(0, hurt), down, facing: -1, step: 0 }, t);
  drawFighter(c, 325, 342, LOOKS.hrac, { walk: 0, attack: phase < 1 ? (beat === 2 ? 'kop' : 'pesti') : null, phase, hurt: 0, down: 0, facing: 1, step: 0 }, t);
  if (down > 0.8) drawDaze(c, 440, 332, t);
  drawRain(c, t);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: WORLD_W, logicalHeight: WORLD_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  const game: BitkaGame = createPoulicniBitka(ctx.seed);
  const recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let lastHealth = game.state.player.health;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('lose');
    const durationMs = game.state.tick * (1000 / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      replay: recorder.finish(),
      stats: { vlna: game.state.wave },
    });
    ctx.emit({
      type: 'gameover', score: game.state.score, durationMs,
      stats: { vlna: game.state.wave },
    });
  };

  const stage = createStage(ctx, WORLD_W, WORLD_H);
  interface Seen { x: number; y: number; step: number; walk: number }
  /** Poloha a fáze kroku z minulého kroku logiky, podle čísla postavy. */
  const seen = new Map<number, Seen>();
  /** Poražení ještě chvíli leží a zmizí. */
  let fallen: { x: number; y: number; kind: Enemy['kind']; facing: number; age: number }[] = [];

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    const time = ctx.theme.reducedMotion ? 0 : stage.time;
    drawStreet(c, time);
    for (const q of fallen) { c.save(); c.globalAlpha = Math.min(1, (70 - q.age) / 25); drawFighter(c, q.x, q.y, LOOKS[q.kind], { walk: 0, attack: null, phase: 0, hurt: 0, down: Math.min(1, q.age / 8), facing: q.facing, step: 0 }, 0); c.restore(); }

    // Kdo je vepředu v hloubce, kreslí se navrch.
    const cast: { id: number; fighter: Fighter; look: keyof typeof LOOKS }[] = [
      { id: 0, fighter: s.player, look: 'hrac' as const },
      ...s.enemies.map((enemy) => ({ id: enemy.id, fighter: enemy as Fighter, look: enemy.kind })),
    ].sort((a, b) => a.fighter.y - b.fighter.y);
    for (const { id, fighter: q, look } of cast) {
      const was = seen.get(id) ?? { x: q.x, y: q.y, step: 0, walk: 0 };
      const x = between(was.x, q.x, alpha, 60);
      const y = between(was.y, q.y, alpha, 60);
      const total = ATTACK_TICKS[q.attack];
      const lying = q.downTicks > 0 ? Math.min(1, (55 - q.downTicks) / 7, q.downTicks / 9) : 0;
      if (id === 0 && q.hurtTicks > 0 && Math.floor(s.tick / 3) % 2 === 0) c.globalAlpha = 0.45;
      drawFighter(c, x, y, LOOKS[look], { walk: q.attackTicks > 0 ? 0 : was.walk, attack: q.attackTicks > 0 ? q.attack : null, phase: (total - q.attackTicks + alpha) / total, hurt: q.downTicks > 0 ? 0 : Math.min(1, q.hurtTicks / 12), down: lying, facing: q.facing, step: was.step }, time);
      c.globalAlpha = 1;
      if (lying > 0.8) drawDaze(c, x - q.facing * 20, y, time);
      if (id > 0 && q.health < q.maxHealth) {
        const top = y - FIGHTER_H * (look === 'hromotluk' ? 1.24 : 1) - 18;
        c.fillStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.roundRect(x - 2, top, FIGHTER_W + 4, 6, 3); c.fill();
        c.fillStyle = herniPaleta.zelena; c.beginPath(); c.roundRect(x - 1, top + 1, Math.max(3, (FIGHTER_W + 2) * (q.health / q.maxHealth)), 4, 2); c.fill();
      }
    }
    stage.particles.render(c, alpha);
    if (!ctx.theme.lowQuality) drawRain(c, time);

    // HUD
    c.font = '500 14px Inter, system-ui, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Vlna ${s.wave}`, 16, 14);

    for (let i = 0; i < s.player.maxHealth; i++) {
      c.fillStyle = i < s.player.health ? herniPaleta.cervena : withAlpha(ctx.theme.text, 0.15);
      c.beginPath(); c.roundRect(16 + i * 15, 34, 12, 9, 3); c.fill();
    }

    c.textAlign = 'right';
    c.font = '600 22px Inter, system-ui, sans-serif';
    c.fillStyle = ctx.theme.text;
    c.fillText(String(s.score), WORLD_W - 16, 12);
    if (s.combo > 1) {
      c.font = '600 16px Inter, system-ui, sans-serif';
      c.fillStyle = herniPaleta.zluta;
      c.fillText(`kombo ×${s.combo}`, WORLD_W - 16, 40);
    }

    if (s.enemies.length === 0 && s.toSpawn > 0) {
      centerText(c, `Vlna ${s.wave}`, WORLD_W / 2, 60,
        '600 24px Inter, system-ui, sans-serif', withAlpha(ctx.theme.accent, 0.8));
    }
  };

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        const mask = input.snapshot();
        recorder.record(mask);

        const { state } = game;
        const attackBefore = state.player.attackTicks;
        const scoreBefore = state.score;
        const old = state.enemies.map((e) => ({ e, health: e.health }));
        const cast: [number, Fighter][] = [[0, state.player], ...state.enemies.map((e) => [e.id, e] as [number, Fighter])];
        const spots = cast.map(([id, q]) => ({ id, q, x: q.x, y: q.y }));
        game.step(mask);
        for (const { id, q, x, y } of spots) {
          const was = seen.get(id);
          const moved = Math.hypot(q.x - x, q.y - y);
          const walking = moved > 0.3 && q.hurtTicks === 0;
          seen.set(id, { x, y, step: (was?.step ?? 0) + (walking ? 0.1 + moved * 0.055 : 0), walk: (was?.walk ?? 0) * 0.75 + (walking ? 0.25 : 0) });
        }
        for (const q of fallen) q.age++;
        fallen = fallen.filter((q) => q.age < 70);
        for (const { e, health } of old) {
          if (e.health >= health) continue;
          const x = e.x + FIGHTER_W / 2 - state.player.facing * 8, y = e.y - (state.player.attack === 'kop' ? 32 : 42);
          const heavy = e.downTicks > 0 || !e.alive;
          ctx.audio.play('hit', heavy ? 0.75 : 1.1);
          stage.juice.freeze(heavy ? 0.08 : 0.04);
          if (heavy) stage.juice.shake(6, 0.2);
          stage.particles.emit({ x, y, count: heavy ? 18 : 9, color: '#FFF3C4', speed: heavy ? 4.5 : 3, life: 16, size: 5, gravity: 0, shape: 'jiskra', glow: true });
          if (!e.alive) { fallen.push({ x: e.x, y: e.y, kind: e.kind, facing: e.facing, age: 0 }); seen.delete(e.id); stage.juice.float(x, y - 24, `+${state.score - scoreBefore}`, herniPaleta.zluta, 18); }
        }
        if (state.player.attackTicks > attackBefore) ctx.audio.play('whoosh', state.player.attack === 'kop' ? 0.8 : 1.2);

        if (game.state.player.health < lastHealth) {
          ctx.audio.play('hit', 0.7);
          stage.juice.shake(8, 0.3);
          stage.juice.flash(herniPaleta.cervena, 0.2);
        }
        lastHealth = game.state.player.health;

        if (game.state.score !== lastScore) {
          if (game.state.score - lastScore > 50) ctx.audio.play('lock');
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.over) finish();
      },
      frozen: stage.juice.frozen,
      render(alpha, dt) { stage.frame(surface, dt, (c) => draw(c, alpha)); },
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

export const hintAnchor = 'vpravo-dole' as const;

export const module_: GameModule = {
  manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
