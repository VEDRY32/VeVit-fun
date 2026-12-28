/** Nájezdník — plošinovka se střelbou a posouvající se kamerou. */

import {
  herniPaleta,
  createLoop, createSurface, createStage, between, groundShadow, starsFor, createReplayRecorder, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createNajezdnik, TILE, MAX_HEALTH, type NajezdnikGame,
} from '@vevit-games/rules/najezdnik';
import { manifest } from './manifest.js';
import { drawBase, drawEnemy, drawExit, drawHero, drawPickup, drawShot, drawTile } from './render.js';

const HEADER = 56;
const VIEW_W = 640;
const VIEW_H = 300;
const WORLD_H = VIEW_H - HEADER;

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  a: ['Space', 'KeyJ'],
};

export const controlHints = [
  { action: 'left', label: 'Pohyb', keys: '← →' },
  { action: 'up', label: 'Skok', keys: '↑' },
  { action: 'a', label: 'Střelba (↑ míří vzhůru)', keys: 'mezerník' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right'] },
  right: [
    { action: 'up', label: 'Skok', icon: '⤒' },
    { action: 'a', label: 'Střelba', icon: '◎', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'drž skok a střílej', label: 'míříš vzhůru' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const scale = canvas.height / WORLD_H;
  const view = canvas.width / scale;
  const camera = t * 90;
  const px = camera + view * 0.28;
  const at = (x: number, y: number): string => (y === 9 ? '#' : y === 6 && ((x % 17) + 17) % 17 > 11 ? '=' : '.');
  const ground = 9 * TILE;
  c.save();
  c.scale(scale, scale);
  drawBase(c, view, WORLD_H, camera, Math.floor(t / 14) * 3, t);
  c.translate(-camera, 0);
  for (let ty = 0; ty < 10; ty++) for (let tx = Math.floor(camera / TILE) - 1; tx <= (camera + view) / TILE + 1; tx++) drawTile(c, tx, ty, at, Math.floor(t / 14) * 3);
  for (let i = Math.floor(camera / 330); i * 330 < camera + view + 40; i++) {
    const x = i * 330 + 250;
    if (x < px + 190) continue;
    drawEnemy(c, { kind: i % 2 ? 'vez' : 'chodec', dir: -1, hp: 2, cooldown: 60 }, x, ground - 20, 16, 20, t, 0, -1);
  }
  const fire = (t * 5.4) % 1;
  for (let i = 0; i < 3; i++) drawShot(c, px + 30 + fire * 75 + i * 75, ground - 13, 7.5, 0, true);
  drawHero(c, px, ground - 22, 16, 22, 1, { run: true, air: false, vy: 0, phase: t * 60, up: false, recoil: 1 - fire }, herniPaleta.cervena);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  const game: NajezdnikGame = createNajezdnik(ctx.seed, ctx.startLevel ?? 0);
  let lastLevel = game.state.level;
  let healthAtLevelStart = game.state.health;
  const emitLevel = (index: number): void => {
    const lost = Math.max(0, healthAtLevelStart - game.state.health);
    ctx.emit({ type: 'level', index, stars: starsFor(lost, 0, 2) });
    healthAtLevelStart = game.state.health;
  };
  const recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let lastHealth = game.state.health;
  let cameraX = 0;
  let aimUp = false;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    const won = game.state.won;
    ctx.audio.play(won ? 'win' : 'lose');
    if (won) stage.celebrate();
    const durationMs = game.state.ticks * (1000 / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      replay: recorder.finish(),
      stats: { uroven: game.state.level + 1 },
    });
    ctx.emit({
      type: won ? 'win' : 'gameover', score: game.state.score, durationMs,
      stats: { uroven: game.state.level + 1 },
    });
  };

  const stage = createStage(ctx, VIEW_W, VIEW_H);
  let before = { x: game.state.player.x, y: game.state.player.y, camera: 0, enemies: game.state.enemies.map((e) => ({ x: e.body.x, y: e.body.y })) };

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    const time = ctx.theme.reducedMotion ? 0 : stage.time;
    c.fillStyle = '#0A0F1C';
    c.fillRect(0, 0, VIEW_W, VIEW_H);

    c.font = '500 14px Inter, system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Úroveň ${s.level + 1}/${game.levels.length}`, 14, HEADER / 2 - 8);

    // Život srdíčky, náboje číslem.
    for (let i = 0; i < MAX_HEALTH; i++) {
      c.fillStyle = i < s.health ? herniPaleta.cervena : withAlpha(ctx.theme.text, 0.15);
      c.beginPath(); c.roundRect(14 + i * 15, HEADER / 2 + 4, 12, 10, 3); c.fill();
    }

    c.textAlign = 'center';
    c.font = '600 20px Inter, system-ui, sans-serif';
    c.fillStyle = ctx.theme.text;
    c.fillText(String(s.score), VIEW_W / 2, HEADER / 2);

    c.textAlign = 'right';
    c.font = '500 14px Inter, system-ui, sans-serif';
    c.fillStyle = s.ammo > 5 ? herniPaleta.zluta : herniPaleta.cervena;
    c.fillText(`Náboje ${s.ammo}`, VIEW_W - 14, HEADER / 2 - 8);
    for (let i = 0; i < 20; i++) { c.fillStyle = i < Math.min(20, s.ammo) ? (s.ammo > 5 ? herniPaleta.zluta : herniPaleta.cervena) : withAlpha('#ffffff', 0.13); c.fillRect(VIEW_W - 17 - i * 6, HEADER / 2 + 5, 3.6, 9); }

    c.save();
    c.beginPath();
    c.rect(0, HEADER, VIEW_W, WORLD_H);
    c.clip();
    const camera = between(before.camera, cameraX, alpha, 160);
    c.translate(0, HEADER);
    drawBase(c, VIEW_W, WORLD_H, camera, s.level, time);
    c.translate(-camera, 0);
    const at = (x: number, y: number): string => (y < 0 ? '.' : s.rows[Math.min(s.height - 1, y)]![Math.max(0, Math.min(s.width - 1, x))] ?? '.');
    const from = Math.max(0, Math.floor(camera / TILE) - 1);
    const to = Math.min(s.width - 1, Math.ceil((camera + VIEW_W) / TILE));
    drawExit(c, s.exit.x, s.exit.y, time);
    for (let ty = 0; ty < s.height; ty++) for (let tx = from; tx <= to; tx++) drawTile(c, tx, ty, at, s.level);
    for (const pickup of s.pickups) if (!pickup.taken) drawPickup(c, pickup.kind, pickup.x, pickup.y, time);

    const p = s.player;
    s.enemies.forEach((enemy, i) => {
      if (!enemy.alive) return;
      const was = before.enemies[i] ?? enemy.body;
      const b = enemy.body;
      drawEnemy(c, enemy, between(was.x, b.x, alpha, TILE), between(was.y, b.y, alpha, TILE), b.w, b.h, time + i, stage.motion.running(`zasah${i}`) ? 1 - stage.motion.t(`zasah${i}`) : 0, p.x > b.x ? 1 : -1);
    });
    const k = s.levelDone ? 0 : alpha - 1;
    for (const shot of s.shots) drawShot(c, shot.x + shot.vx * k, shot.y + shot.vy * k, shot.vx, shot.vy, shot.fromPlayer);
    const px = between(before.x, p.x, alpha, TILE * 2);
    const py = between(before.y, p.y, alpha, TILE * 2);
    for (let ty = Math.floor((py + p.h - 1) / TILE); ty < s.height; ty++) {
      if (!'#='.includes(at(Math.floor((px + p.w / 2) / TILE), ty))) continue;
      groundShadow(c, px + p.w / 2 + 1, ty * TILE + 1, 11, 4, Math.min(1.3, (ty * TILE - py - p.h) / 110));
      break;
    }
    if (s.hurtTicks === 0 || Math.floor(s.ticks / 4) % 2 === 0) {
      drawHero(c, px, py, p.w, p.h, s.facing, { run: Math.abs(p.vx) > 0.5, air: !p.onGround, vy: p.vy, phase: s.ticks, up: aimUp, recoil: stage.motion.running('raz') ? 1 - stage.motion.t('raz') : 0 }, ctx.theme.accent);
    }
    stage.particles.render(c, alpha);
    c.restore();

    if (s.levelDone) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.7);
      c.fillRect(0, 0, VIEW_W, VIEW_H);
      centerText(c, 'Úroveň vyčištěna', VIEW_W / 2, VIEW_H / 2,
        '600 26px Inter, system-ui, sans-serif', ctx.theme.accent);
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

        const ammoBefore = game.state.ammo;
        const shotsBefore = game.state.shots.filter((s) => s.fromPlayer).length;
        const st = game.state;
        const hp = st.enemies.map((e) => e.hp);
        const taken = st.pickups.map((q) => q.taken);
        const old = { enemies: st.enemies, pickups: st.pickups, ground: st.player.onGround, vy: st.player.vy, shots: st.shots.slice() };
        before = { x: st.player.x, y: st.player.y, camera: cameraX, enemies: st.enemies.map((e) => ({ x: e.body.x, y: e.body.y })) };
        aimUp = input.held('up') && input.held('a');
        game.step(mask);
        const mid = { x: st.player.x + st.player.w / 2, y: st.player.y + st.player.h };
        if (old.ground && !st.player.onGround && st.player.vy < -2) ctx.audio.play('jump');
        if (!old.ground && st.player.onGround && old.vy > 3) { ctx.audio.play('land'); stage.particles.emit({ x: mid.x, y: mid.y, count: 7, color: '#94A3B8', speed: 1.3, life: 18, size: 5, gravity: 0, shape: 'kruh' }); }
        if (st.enemies === old.enemies) st.enemies.forEach((e, i) => {
          if (e.hp >= hp[i]!) return;
          const x = e.body.x + e.body.w / 2, y = e.body.y + e.body.h / 2;
          stage.motion.play(`zasah${i}`, 0.18);
          stage.particles.emit({ x, y, count: 6, color: herniPaleta.zluta, speed: 2.6, life: 18, size: 4, gravity: 0.1, shape: 'jiskra', glow: true });
          if (e.alive) { ctx.audio.play('hit', 1.3); return; }
          ctx.audio.play('explode', e.kind === 'vez' ? 0.8 : 1.1);
          stage.juice.shake(e.kind === 'vez' ? 7 : 4, 0.25);
          stage.juice.freeze(0.05);
          stage.juice.float(x - cameraX, y + HEADER - 16, `+${e.kind === 'vez' ? 150 : 80}`, herniPaleta.zluta, 17);
          stage.particles.emit({ x, y, count: 24, color: e.kind === 'vez' ? herniPaleta.fialova : herniPaleta.limetka, speed: 4, speedVariance: 2, life: 44, size: 8, gravity: 0.2, shape: 'ulomek' });
          stage.particles.emit({ x, y, count: 12, color: herniPaleta.oranzova, speed: 2, life: 26, size: 10, gravity: -0.03, shape: 'kruh', glow: true });
        });
        if (st.pickups === old.pickups) st.pickups.forEach((q, i) => { if (q.taken && !taken[i]) { ctx.audio.play('pickup'); stage.juice.float(q.x - cameraX, q.y + HEADER - 12, q.kind === 'lekarna' ? '+2 životy' : '+20 nábojů', herniPaleta.zelena, 16); } });
        // Střela, která skončila ve zdi, zajiskří.
        for (const q of old.shots) if (!st.shots.includes(q) && !st.levelDone) stage.particles.emit({ x: q.x - q.vx, y: q.y - q.vy, count: 5, color: q.fromPlayer ? herniPaleta.zluta : herniPaleta.limetka, speed: 1.8, life: 14, size: 3, gravity: 0.05, shape: 'jiskra', glow: true });
        const shotsNow = game.state.shots.filter((s) => s.fromPlayer).length;
        if (shotsNow > shotsBefore || (st.ammo < ammoBefore)) {
          ctx.audio.play('shoot');
          stage.motion.play('raz', 0.13);
          stage.particles.emit({ x: mid.x, y: mid.y - 14, count: 1, color: '#D9A441', speed: 2, life: 40, size: 4, gravity: 0.22, angle: -Math.PI / 2 - st.facing * 0.6, spread: 0.4 });
        }

        if (game.state.health < lastHealth) {
          ctx.audio.play('hit');
          stage.juice.shake(8, 0.3);
          stage.juice.flash(herniPaleta.cervena, 0.2);
        }
        lastHealth = game.state.health;

        const target = Math.max(
          0,
          Math.min(
            game.state.width * TILE - VIEW_W,
            game.state.player.x + game.state.player.w / 2 - VIEW_W / 2,
          ),
        );
        cameraX += (target - cameraX) * (ctx.theme.reducedMotion ? 1 : 0.18);

        if (game.state.score !== lastScore) {
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.level !== lastLevel) {
          emitLevel(lastLevel);
          lastLevel = game.state.level;
          ctx.audio.play('levelUp');
        }
        if (game.state.won) emitLevel(game.state.level);
        if (game.state.over || game.state.won) finish();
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

export const hintAnchor = 'vlevo-nahore' as const;

export const module_: GameModule = {
  manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
