/** Poslední obrana — vlny nepřátel proti barikádě, míří se myší. */

import {
  herniPaleta,
  createLoop, createSurface, createStage, between, block, createReplayRecorder, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createPosledniObrana, WORLD_W, WORLD_H, TURRET_X, TURRET_Y, BARRICADE_Y, RELOAD_TICKS, BLAST_RADIUS,
  type ObranaGame, type Enemy, type UpgradeKind,
} from '@vevit-games/rules/posledni-obrana';
import { manifest } from './manifest.js';
import { KIND_COLOR, drawBarrel, drawBarricade, drawEnemy, drawShot, drawTurret, drawYard } from './render.js';

export { manifest };

export const keymap: Partial<Keymap> = {
  a: ['Space'],
  b: ['KeyR'],
  left: ['Digit1', 'ArrowLeft'],
  up: ['Digit2', 'ArrowUp'],
  right: ['Digit3', 'ArrowRight'],
};

export const controlHints = [
  { action: 'pointer', label: 'Míření a střelba', keys: 'myš / prst' },
  { action: 'b', label: 'Nabít', keys: 'R' },
  { action: 'left', label: 'Vylepšení mezi vlnami', keys: '1 2 3' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'b', label: 'Nabít', icon: '⟳', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'drž a táhni', label: 'míření a střelba' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const scale = Math.max(canvas.width / WORLD_W, canvas.height / WORLD_H);
  c.save();
  c.translate((canvas.width - WORLD_W * scale) / 2, canvas.height - WORLD_H * scale);
  c.scale(scale, scale);
  const aim = -Math.PI / 2 + Math.sin(t * 0.7) * 0.75;
  drawYard(c, aim, t);
  drawBarrel(c, 240, 230, t);
  const kinds = ['bezec', 'tezky', 'bezec', 'plivac', 'bezec', 'tezky'] as const;
  kinds.map((kind, i) => ({ kind, i, y: kind === 'plivac' ? 190 : 100 + ((t * (kind === 'tezky' ? 24 : 40) + i * 71) % 290) }))
    .sort((a, b) => a.y - b.y)
    .forEach(({ kind, i, y }) => drawEnemy(c, { kind, hp: i % 2 ? 2 : 3, maxHp: 3 }, 110 + i * 100 + Math.sin(t * 2 + i) * 14 + (360 - 110 - i * 100) * (y / 700), y, t, 0, aim));
  for (let i = 0; i < 4; i++) { const d = 40 + ((t * 620 + i * 110) % 440); drawShot(c, TURRET_X + Math.cos(aim) * d, TURRET_Y + Math.sin(aim) * d, Math.cos(aim) * 11, Math.sin(aim) * 11, true); }
  drawTurret(c, aim, (t * 5.6) % 1 < 0.4 ? 0.8 : 0, 0);
  drawBarricade(c, 0.9, 0);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: WORLD_W, logicalHeight: WORLD_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  const game: ObranaGame = createPosledniObrana(ctx.seed);
  const recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let lastAmmo = game.state.ammo;
  let lastBarricade = game.state.barricade;
  /** Úhel hlavně; myš ho přepisuje, klávesnice jím otáčí. */
  let aim = -Math.PI / 2;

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
  let before = new Map<Enemy, { x: number; y: number }>();
  let splats: { x: number; y: number; color: string; r: number }[] = [];
  const ICONS: Record<UpgradeKind, string> = { palba: '»', sila: '✦', oprava: '✚', zasobnik: '▮▮▮' };

  const offerBoxes = (): { x: number; y: number; w: number; h: number }[] => {
    const w = 190;
    const gap = 20;
    const total = w * 3 + gap * 2;
    return [0, 1, 2].map((i) => ({
      x: (WORLD_W - total) / 2 + i * (w + gap),
      y: WORLD_H / 2 - 40,
      w, h: 92,
    }));
  };

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    const time = ctx.theme.reducedMotion ? 0 : stage.time;
    drawYard(c, s.aim, time);
    for (const q of splats) { c.fillStyle = withAlpha(q.color, 0.2); c.beginPath(); c.ellipse(q.x, q.y + 8, q.r, q.r * 0.45, 0, 0, Math.PI * 2); c.fill(); }
    for (const b of s.barrels) drawBarrel(c, b.x, b.y, time);
    const paused = s.offers.length > 0;
    for (const enemy of [...s.enemies].sort((a, b) => a.y - b.y)) {
      const was = before.get(enemy) ?? enemy;
      drawEnemy(c, enemy, between(was.x, enemy.x, alpha, 40), between(was.y, enemy.y, alpha, 40), time, Math.max(0, (enemy.stagger - 7) / 7), s.aim);
    }
    const k = paused ? 0 : alpha - 1;
    for (const shot of s.shots) drawShot(c, shot.x + shot.vx * k, shot.y + shot.vy * k, shot.vx, shot.vy, shot.fromPlayer);
    drawTurret(c, s.aim, stage.motion.running('raz') ? 1 - stage.motion.t('raz') : 0, s.reloadTimer / RELOAD_TICKS);
    drawBarricade(c, stage.motion.to('barikada', s.barricade / s.maxBarricade, 8), stage.motion.running('naraz') ? Math.sin(time * 90) * 3 * (1 - stage.motion.t('naraz')) : 0);
    stage.particles.render(c, alpha);

    // HUD
    c.font = '500 14px Inter, system-ui, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Vlna ${s.wave}`, 16, 14);
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.beginPath(); c.roundRect(16, 34, 154, 12, 6); c.fill();
    const life = s.barricade / s.maxBarricade;
    c.fillStyle = life > 0.35 ? herniPaleta.zelena : herniPaleta.cervena;
    c.beginPath(); c.roundRect(18, 36, Math.max(8, 150 * life), 8, 4); c.fill();
    c.fillText(`${Math.ceil(s.barricade)}`, 178, 33);

    c.textAlign = 'right';
    c.font = '600 22px Inter, system-ui, sans-serif';
    c.fillStyle = ctx.theme.text;
    c.fillText(String(s.score), WORLD_W - 16, 12);

    // Zásobník: tečky, při nabíjení ubývající pruh.
    c.textAlign = 'right';
    c.font = '500 13px Inter, system-ui, sans-serif';
    if (s.reloadTimer > 0) {
      c.fillStyle = herniPaleta.oranzova;
      c.fillText('Nabíjím…', WORLD_W - 16, 44);
    } else {
      for (let i = 0; i < s.magazine; i++) {
        c.fillStyle = i < s.ammo ? herniPaleta.zluta : withAlpha(ctx.theme.text, 0.15);
        c.fillRect(WORLD_W - 16 - (i + 1) * 8, 46, 5, 12);
      }
    }

    if (s.offers.length > 0) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.72);
      c.fillRect(0, 0, WORLD_W, WORLD_H);
      centerText(c, `Vlna ${s.wave} ubráněna`, WORLD_W / 2, WORLD_H / 2 - 90,
        '600 26px Inter, system-ui, sans-serif', ctx.theme.accent);
      centerText(c, 'Vyber si vylepšení', WORLD_W / 2, WORLD_H / 2 - 60,
        '500 15px Inter, system-ui, sans-serif', ctx.theme.textMuted);

      offerBoxes().forEach((box, i) => {
        block(c, box.x, box.y, box.w, box.h, '#2C3A55', { radius: 12, depth: 7, gloss: 0.14 });
        centerText(c, ICONS[s.offers[i]!.kind], box.x + box.w - 32, box.y + 26, '800 20px Inter, system-ui, sans-serif', herniPaleta.zluta);
        centerText(c, String(i + 1), box.x + box.w / 2, box.y + 26,
          '600 18px Inter, system-ui, sans-serif', ctx.theme.accent);
        centerText(c, s.offers[i]?.label ?? '', box.x + box.w / 2, box.y + 62,
          '500 15px Inter, system-ui, sans-serif', ctx.theme.text);
      });
    }
  };

  /** Myš míří; klik na nabídku mezi vlnami vybírá vylepšení. */
  const onPointerMove = (e: PointerEvent): void => {
    const local = surface.toLogical(e.clientX, e.clientY);
    aim = Math.atan2(local.y - TURRET_Y, local.x - TURRET_X);
  };
  const onPointerDown = (e: PointerEvent): void => {
    if (game.state.offers.length === 0) {
      // Prst se bez stisku nehýbe, takže zamířit musí už samotný dotek.
      onPointerMove(e);
      firingPointer = e.pointerId;
      input.setVirtual('a', true);
      return;
    }
    const local = surface.toLogical(e.clientX, e.clientY);
    offerBoxes().forEach((box, i) => {
      if (local.x >= box.x && local.x <= box.x + box.w
        && local.y >= box.y && local.y <= box.y + box.h) {
        if (game.choose(i)) ctx.audio.play('levelUp');
      }
    });
  };
  /** Střílí se, dokud drží prst nebo tlačítko myši, které střelbu začalo. */
  let firingPointer: number | null = null;
  const onPointerEnd = (e: PointerEvent): void => {
    if (e.pointerId !== firingPointer) return;
    firingPointer = null;
    input.setVirtual('a', false);
  };
  window.addEventListener('pointerup', onPointerEnd);
  window.addEventListener('pointercancel', onPointerEnd);
  surface.canvas.addEventListener('pointermove', onPointerMove);
  surface.canvas.addEventListener('pointerdown', onPointerDown);

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        const mask = input.snapshot();
        recorder.record(mask);

        // Klávesnicová alternativa míření, aby hra šla i bez myši.
        if (game.state.offers.length === 0) {
          if (input.held('left')) aim -= 0.045;
          if (input.held('right')) aim += 0.045;
          aim = Math.max(-Math.PI + 0.2, Math.min(-0.2, aim));
        }

        const { state } = game;
        const ammoBefore = state.ammo;
        const old = state.enemies.map((e) => ({ e, hp: e.hp }));
        before = new Map(state.enemies.map((e) => [e, { x: e.x, y: e.y }]));
        const scoreBefore = state.score;
        game.step(mask, aim);
        if (state.ammo < ammoBefore) {
          ctx.audio.play('shoot', 0.9 + (state.tick % 5) * 0.04);
          stage.motion.play('raz', 0.14);
          const side = aim + Math.PI / 2;
          stage.particles.emit({ x: TURRET_X + Math.cos(side) * 8, y: TURRET_Y + Math.sin(side) * 8, count: 1, color: herniPaleta.zluta, speed: 2.4, life: 34, size: 4, gravity: 0.16, angle: side, spread: 0.5 });
        }
        for (const { e, hp } of old) {
          if (e.hp >= hp) continue;
          const reached = e.y >= BARRICADE_Y;
          if (e.hp > 0) { stage.particles.emit({ x: e.x, y: e.y, count: 5, color: KIND_COLOR[e.kind], speed: 2, life: 20, size: 4, gravity: 0.08, shape: 'kruh' }); ctx.audio.play('hit', 1.4); continue; }
          stage.particles.emit({ x: e.x, y: Math.min(e.y, BARRICADE_Y), count: e.kind === 'tezky' ? 30 : 18, color: KIND_COLOR[e.kind], speed: 3.2, speedVariance: 2, life: 36, size: 8, gravity: 0.12, shape: 'kruh' });
          if (reached) continue;
          splats.push({ x: e.x, y: e.y, color: KIND_COLOR[e.kind], r: e.kind === 'tezky' ? 24 : 15 });
          if (splats.length > 40) splats.shift();
          if (e.kind === 'tezky') stage.juice.shake(4, 0.2);
          ctx.audio.play('clear', e.kind === 'tezky' ? 0.8 : 1.1);
        }
        for (const b of state.blasts) {
          ctx.audio.play('explode');
          stage.juice.shake(11, 0.4);
          stage.juice.flash(herniPaleta.oranzova, 0.18);
          stage.particles.emit({ x: b.x, y: b.y, count: 40, color: herniPaleta.oranzova, speed: BLAST_RADIUS / 14, speedVariance: 4, life: 34, size: 11, gravity: -0.02, shape: 'kruh', glow: true });
          stage.particles.emit({ x: b.x, y: b.y, count: 14, color: '#6B2408', speed: 5, life: 48, size: 9, gravity: 0.2, shape: 'ulomek' });
        }
        if (state.score > scoreBefore && state.score - scoreBefore < 900 && state.offers.length === 0) {
          const dead = old.filter(({ e }) => e.hp <= 0 && e.y < BARRICADE_Y).map(({ e }) => e)[0];
          if (dead) stage.juice.float(dead.x, dead.y - 18, `+${state.score - scoreBefore}`, '#FDE68A', 15);
        }
        if (state.offers.length > 0 && old.length > 0 && scoreBefore !== state.score) ctx.audio.play('levelUp');
        if (game.state.ammo > lastAmmo) ctx.audio.play('click');
        lastAmmo = game.state.ammo;

        if (game.state.barricade < lastBarricade) {
          ctx.audio.play('explode', 0.7);
          stage.juice.shake(8, 0.3);
          stage.motion.play('naraz', 0.35);
        }
        lastBarricade = game.state.barricade;

        if (game.state.score !== lastScore) {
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
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      surface.canvas.removeEventListener('pointermove', onPointerMove);
      surface.canvas.removeEventListener('pointerdown', onPointerDown);
      surface.destroy();
    },
  };
}

export const hintAnchor = 'vpravo-dole' as const;

export const module_: GameModule = {
  manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
