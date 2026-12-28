/**
 * Invaze — nepřátelé z geometrických tvarů, jemný CRT efekt.
 *
 * Žádné cizí sprity: každý typ nepřítele je poskládaný z obdélníků a kruhů,
 * takže je rozlišitelný tvarem, ne jen barvou (colorblind).
 */

import {
  herniPaleta,
  createLoop, createSurface, createStage, centerText, withAlpha, glow, ease,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createInvaze, FIELD_W, FIELD_H, SHIELD_Y, PLAYER_Y, PLAYER_H,
  type Enemy, type EnemyKind, type InvazeDifficulty,
} from '@vevit-games/rules/invaze';
import { manifest } from './manifest.js';
import { ENEMY_COLORS, drawEnemy, drawHeat, drawSaucer, drawShield, drawShip, drawShot, drawSpace } from './render.js';

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  a: ['Space'],
};

export const controlHints = [
  { action: 'left', label: 'Pohyb lodi', keys: '← →' },
  { action: 'a', label: 'Střelba', keys: 'mezerník' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right'] },
  right: [
    { action: 'a', label: 'Střelba', icon: '●', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'drž střelbu', label: 'a uhýbej druhým palcem' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  // Výřez bojiště přes celou dlaždici: nahoře formace, dole loď.
  const scale = Math.max(width / FIELD_W, height / 400);
  c.save();
  c.scale(scale, scale);
  const view = width / scale;
  const tall = height / scale;
  drawSpace(c, t, view, tall);
  const kinds: EnemyKind[] = ['stitovy', 'dvojstrelec', 'zakladni', 'zakladni'];
  const offset = view / 2 - 8 * 24 + Math.sin(t * 0.8) * 50;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 9; col++) drawEnemy(c, kinds[row]!, offset + col * 44, 46 + row * 36, 26, 18, Math.floor(t * 2) + col);
  }
  c.translate(0, tall - PLAYER_Y - PLAYER_H - 22);
  const shipX = view / 2 + Math.sin(t * 1.4) * 140;
  for (const k of [0, 1]) drawShot(c, view / 2 + Math.sin((t - ((t + k * 0.35) % 0.7)) * 1.4) * 140, PLAYER_Y - ((t + k * 0.35) % 0.7) * 420, true);
  drawShip(c, shipX, t, Math.cos(t * 1.4), 1);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: FIELD_W, logicalHeight: FIELD_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  const difficulty = (ctx.mode === 'snadna' || ctx.mode === 'tezka' ? ctx.mode : 'stredni') as InvazeDifficulty;
  let game = createInvaze(ctx.seed, difficulty);
  const stage = createStage(ctx, FIELD_W, FIELD_H);
  const flashes = new Map<Enemy, number>();

  let finished = false;
  let lastScore = 0;
  let lastAlive = game.aliveCount();

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('lose');
    const durationMs = Math.round((game.state.tick * 1000) / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      stats: { vlna: game.state.wave },
    });
    ctx.emit({ type: 'gameover', score: game.state.score, durationMs, stats: { vlna: game.state.wave } });
  };

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const { state } = game;
    const time = stage.time;
    drawSpace(c, ctx.theme.reducedMotion ? 0 : time);

    c.font = '600 15px Inter, system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Vlna ${state.wave}`, 14, 22);
    c.textAlign = 'center';
    c.fillStyle = ctx.theme.text;
    c.font = '800 22px Inter, system-ui, sans-serif';
    c.fillText(String(Math.round(stage.motion.to('skore', state.score, 12))), FIELD_W / 2, 22);
    c.save();
    c.scale(0.55, 0.55);
    for (let i = 0; i < state.lives; i++) { c.save(); c.translate((FIELD_W - 20 - i * 24) / 0.55, 24 / 0.55 - PLAYER_Y - 4); drawShip(c, 0, 0, 0, 0); c.restore(); }
    c.restore();

    // Formace se v pravidlech posune skokem, obraz ho během pár snímků dojede.
    const slideX = stage.motion.to('fx', state.formationX, 32) - state.formationX;
    const slideY = stage.motion.to('fy', state.formationY, 20) - state.formationY;
    const phase = Math.floor(state.tick / 20);
    const rise = ease.out(stage.motion.t('vlna'));
    for (const enemy of state.enemies) {
      if (!enemy.alive) continue;
      const rect = game.enemyRect(enemy);
      const flying = enemy.dive != null;
      drawEnemy(c, enemy.kind, rect.x + (flying ? 0 : slideX), rect.y + (flying ? 0 : slideY) - (1 - rise) * (180 + enemy.row * 20), rect.w, rect.h, phase + enemy.col, {
        damaged: enemy.kind === 'stitovy' && enemy.hp < 2, flash: flashes.get(enemy) ?? 0,
        tilt: flying ? Math.sin(enemy.dive!.t * 0.07) * 0.45 : 0,
      });
    }
    if (state.saucer.active) drawSaucer(c, state.saucer.x + state.saucer.vx * (alpha - 1), time);
    for (const shield of state.shields) drawShield(c, shield);
    stage.particles.render(c, alpha);
    for (const shot of state.shots) drawShot(c, shot.x, shot.y + shot.vy * (alpha - 1), shot.fromPlayer);

    const hidden = state.respawnTimer > 0 && Math.floor(state.tick / 6) % 2 === 0;
    const shown = stage.motion.to('lod', state.playerX, 45);
    if (!hidden) drawShip(c, shown, time, Math.max(-1, Math.min(1, (state.playerX - shown) / 7)), state.respawnTimer > 0 ? 0 : 1);
    if (stage.motion.running('vystrel')) glow(c, shown, PLAYER_Y - 10, 24 * (1 - stage.motion.t('vystrel')), '#BAE6FD', 1);

    // Zahřátí zbraně musí být u lodi: hráč se v boji dívá dolů.
    drawHeat(c, (FIELD_W - 130) / 2, PLAYER_Y + PLAYER_H + 14, 130, state.heat, state.overheated, time);
    if (state.overheated) centerText(c, 'PŘEHŘÁTO', FIELD_W / 2 + 108, PLAYER_Y + PLAYER_H + 18, '700 12px Inter, system-ui, sans-serif', herniPaleta.cervena);
    if (stage.motion.running('napis')) {
      c.save();
      c.globalAlpha = Math.sin(Math.PI * stage.motion.t('napis'));
      centerText(c, `Vlna ${state.wave}`, FIELD_W / 2, 330, '800 40px Inter, system-ui, sans-serif', '#ffffff', withAlpha(ctx.theme.background, 0.7));
      c.restore();
    }

    if (game.state.over) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.82);
      c.fillRect(0, 0, FIELD_W, FIELD_H);
      centerText(c, 'Konec invaze', FIELD_W / 2, FIELD_H / 2,
        '600 34px Inter, system-ui, sans-serif', herniPaleta.ruzova);
    }
  };

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        const { state } = game;
        const before = { shots: state.shots.filter((s) => s.fromPlayer).length, lives: state.lives, wave: state.wave, heat: state.heat, saucer: state.saucer.active, saucerX: state.saucer.x, dives: state.enemies.filter((e) => e.dive).length };
        const enemies = state.enemies.map((e) => ({ e, hp: e.hp, alive: e.alive, rect: game.enemyRect(e) }));
        const shields = state.shields.map((sh) => sh.cells.map((row) => row.slice()));
        game.step(input.held('left'), input.held('right'), input.held('a'));

        for (const [enemy, left] of flashes) { if (left <= 0.05) flashes.delete(enemy); else flashes.set(enemy, left * 0.75); }
        if (state.heat > before.heat) { ctx.audio.play('shoot', 1 + state.heat * 0.3); stage.motion.play('vystrel', 0.12); }
        for (const was of enemies) {
          if (!was.alive || was.e.hp === was.hp) continue;
          const x = was.rect.x + was.rect.w / 2;
          const y = was.rect.y + was.rect.h / 2;
          const color = ENEMY_COLORS[was.e.kind];
          if (was.e.alive) {
            flashes.set(was.e, 1);
            stage.particles.emit({ x, y, count: 8, color: '#ffffff', speed: 2.4, life: 16, size: 4, gravity: 0, shape: 'jiskra', glow: true });
          } else {
            stage.particles.emit({ x, y, count: 14, color, speed: 2.8, speedVariance: 1.8, life: 34, size: 6, gravity: 0.05, shape: 'ulomek' });
            stage.particles.emit({ x, y, count: 10, color: '#FFE9B0', speed: 3.6, speedVariance: 2, life: 18, size: 5, gravity: 0, shape: 'jiskra', glow: true });
            stage.juice.float(x, y, `+${(was.e.kind === 'stitovy' ? 40 : was.e.kind === 'dvojstrelec' ? 25 : 10) * (was.e.dive ? 2 : 1)}`, color, was.e.dive ? 18 : 13);
          }
        }
        if (state.wave === before.wave) {
          state.shields.forEach((sh, i) => sh.cells.forEach((row, r) => row.forEach((full, col) => {
            if (full || !shields[i]![r]![col]) return;
            stage.particles.emit({ x: sh.x + col * 6 + 3, y: SHIELD_Y + r * 6 + 3, count: 3, color: herniPaleta.tyrkys, speed: 1.6, life: 26, size: 4, gravity: 0.1, shape: 'ulomek' });
          })));
        } else {
          stage.motion.play('vlna', 0.7);
          stage.motion.play('napis', 1.6);
          stage.motion.set('fx', 0);
          stage.motion.set('fy', 0);
          ctx.audio.play('levelUp');
        }
        if (before.saucer && !state.saucer.active && before.saucerX < FIELD_W + 30) {
          stage.particles.emit({ x: before.saucerX, y: 50, count: 34, color: herniPaleta.fialova, speed: 4, speedVariance: 2.5, life: 42, size: 7, shape: 'ulomek' });
          stage.juice.float(before.saucerX, 60, '+150', herniPaleta.fialova, 24);
          stage.juice.shake(4, 0.2);
        }
        if (state.enemies.filter((e) => e.dive).length > before.dives) ctx.audio.play('whoosh');
        if (state.lives < before.lives) {
          ctx.audio.play('explode');
          stage.juice.shake(11, 0.45);
          stage.juice.freeze(0.08);
          stage.juice.flash(herniPaleta.cervena, 0.25);
          stage.particles.emit({ x: state.playerX, y: PLAYER_Y + 6, count: 40, color: '#34D399', speed: 4, speedVariance: 3, life: 50, size: 7, shape: 'ulomek' });
          stage.particles.emit({ x: state.playerX, y: PLAYER_Y + 6, count: 20, color: '#FDBA74', speed: 5, speedVariance: 3, life: 24, size: 6, gravity: 0, shape: 'jiskra', glow: true });
        }

        const alive = game.aliveCount();
        if (alive !== lastAlive) {
          lastAlive = alive;
          ctx.audio.play('hit');
        }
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
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
