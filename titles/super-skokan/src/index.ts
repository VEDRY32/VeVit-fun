/** Super skokan — plošinovka s posouvající se kamerou. */

import {
  paleta, herniPaleta,
  createLoop, createSurface, createStage, between, groundShadow, starsFor, createReplayRecorder, centerText, withAlpha,
  createGhostRecorder, createGhostStore, ghostAt, type GhostTrack,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createSuperSkokan, TILE, LEVEL_TICKS, LEVELS,
  type SkokanGame,
} from '@vevit-games/rules/super-skokan';
import { manifest } from './manifest.js';
import { drawCoin, drawEnemy, drawFlag, drawHero, drawSky, drawTile, worldFor } from './render.js';

const HEADER = 60;
const VIEW_W = 640;
const VIEW_H = 300;
const WORLD_H = VIEW_H - HEADER;

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  a: ['Space', 'ArrowUp', 'KeyW'],
};

export const controlHints = [
  { action: 'left', label: 'Pohyb', keys: '← →' },
  { action: 'a', label: 'Skok (držením výš)', keys: 'mezerník' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right'] },
  right: [
    { action: 'a', label: 'Skok', icon: '⤒', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'podrž skok', label: 'vyskočíš výš' },
];

const DEMO = [
  '........................................', '........................................', '........................................',
  '........................................', '...........oooo.................ooo.....', '...........====................=====....',
  '......oo..............oo................', '.....====...........======..........F...', '........................................', '########################################',
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const scale = canvas.height / WORLD_H;
  const view = canvas.width / scale;
  const world = worldFor(Math.floor(t / 12) * 3);
  const at = (x: number, y: number): string => DEMO[y]?.[((x % 40) + 40) % 40] ?? '.';
  const run = t * 95;
  const camera = run - view * 0.35;
  c.save();
  c.scale(scale, scale);
  drawSky(c, view, WORLD_H, camera, world, t);
  c.translate(-camera, 0);
  for (let ty = 0; ty < DEMO.length; ty++) for (let tx = Math.floor(camera / TILE) - 1; tx <= (camera + view) / TILE + 1; tx++) {
    if (at(tx, ty) === 'o') { if (tx * TILE > run + 12) drawCoin(c, (tx + 0.5) * TILE, (ty + 0.5) * TILE, t); } else drawTile(c, tx, ty, at, world);
  }
  const k = (t * 0.75) % 1;
  const up = k < 0.62 ? Math.sin((k / 0.62) * Math.PI) : 0;
  const ground = 9 * TILE;
  groundShadow(c, run + 8, ground, 11, 4, up);
  drawHero(c, run, ground - 22 - up * 62, 16, 22, { facing: 1, run: true, air: up > 0, vy: up > 0 ? (k - 0.31) * 26 : 0, phase: t * 60, squash: 0 }, herniPaleta.oranzova);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  const game: SkokanGame = createSuperSkokan(ctx.seed, ctx.startLevel ?? 0);
  let livesAtLevelStart = game.state.lives;
  const emitLevel = (index: number): void => {
    const lost = Math.max(0, livesAtLevelStart - game.state.lives);
    ctx.emit({ type: 'level', index, stars: starsFor(lost, 0, 1) });
    livesAtLevelStart = game.state.lives;
  };
  const recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let lastLives = game.state.lives;
  let lastLevel = game.state.level;
  let cameraX = 0;

  // Duch nejrychlejšího dokončení úrovně. Hodiny jsou `state.ticks`, které
  // se po smrti i v nové úrovni nulují — duch tak běží s každým pokusem.
  const ghosts = createGhostStore(ctx.storage);
  const ghostRec = createGhostRecorder();
  let ghost: GhostTrack | null = ghosts.load(String(game.state.level));
  let ghostTicks = game.state.ticks;
  let wasDone = false;
  let newRecord = 0;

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
      type: won ? 'win' : 'gameover',
      score: game.state.score, durationMs,
      stats: { uroven: game.state.level + 1 },
    });
  };

  const stage = createStage(ctx, VIEW_W, VIEW_H);
  const spot = (body: { x: number; y: number }): { x: number; y: number } => ({ x: body.x, y: body.y });
  let before = { player: spot(game.state.player), enemies: game.state.enemies.map((e) => spot(e.body)), camera: 0 };
  let squash = 0;

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    const time = ctx.theme.reducedMotion ? 0 : stage.time;
    const world = worldFor(s.level);
    c.fillStyle = '#0B0F1C';
    c.fillRect(0, 0, VIEW_W, VIEW_H);

    // Hlavička
    c.font = '600 14px Inter, system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.text;
    c.fillText(`Úroveň ${s.level + 1}/${LEVELS.length} · ${LEVELS[s.level]?.name ?? ''}`, 14, HEADER / 2 - 9);
    const seconds = Math.max(0, Math.ceil((LEVEL_TICKS - s.ticks) / 60));
    c.fillStyle = seconds < 15 ? herniPaleta.cervena : ctx.theme.textMuted;
    c.fillText(`Čas ${seconds} s`, 14, HEADER / 2 + 11);
    c.textAlign = 'center';
    c.font = '800 21px Inter, system-ui, sans-serif';
    c.fillStyle = ctx.theme.text;
    c.fillText(String(Math.round(stage.motion.to('skore', s.score, 14))), VIEW_W / 2, HEADER / 2 - 6);
    // Postup úrovní s polohou hráče a kontrolního bodu.
    c.fillStyle = withAlpha('#ffffff', 0.15);
    c.beginPath(); c.roundRect(VIEW_W / 2 - 80, HEADER - 15, 160, 4, 2); c.fill();
    c.fillStyle = ctx.theme.accent;
    c.beginPath(); c.roundRect(VIEW_W / 2 - 80, HEADER - 15, Math.max(4, 160 * Math.min(1, s.player.x / Math.max(1, s.goal.x))), 4, 2); c.fill();
    if (s.checkpoint.x > 0) { c.fillStyle = s.checkpoint.reached ? herniPaleta.zelena : '#ffffff'; c.beginPath(); c.arc(VIEW_W / 2 - 80 + 160 * (s.checkpoint.x / Math.max(1, s.goal.x)), HEADER - 13, 3.4, 0, Math.PI * 2); c.fill(); }
    c.textAlign = 'right';
    c.font = '600 18px Inter, system-ui, sans-serif';
    c.fillStyle = herniPaleta.cervena;
    c.fillText('♥'.repeat(Math.max(0, s.lives)), VIEW_W - 14, HEADER / 2);

    c.save();
    c.beginPath();
    c.rect(0, HEADER, VIEW_W, WORLD_H);
    c.clip();
    const camera = between(before.camera, cameraX, alpha, 120);
    c.translate(0, HEADER);
    drawSky(c, VIEW_W, WORLD_H, camera, world, time);
    c.translate(-camera, 0);

    const at = (x: number, y: number): string => (y >= s.height ? s.rows[s.height - 1]![x] === '#' ? '#' : '.' : x < 0 || x >= s.width ? (y >= 0 && s.rows[y]![Math.max(0, Math.min(s.width - 1, x))] === '#' ? '#' : '.') : s.rows[y]?.[x] ?? '.');
    const fromTile = Math.max(0, Math.floor(camera / TILE) - 1);
    const toTile = Math.min(s.width - 1, Math.ceil((camera + VIEW_W) / TILE));
    if (s.checkpoint.x > 0) drawFlag(c, s.checkpoint.x + TILE / 2, s.checkpoint.y, 40, s.checkpoint.reached ? herniPaleta.zelena : '#CBD5E1', time, stage.motion.to(`bod${s.level}`, s.checkpoint.reached ? 1 : 0, 7));
    drawFlag(c, s.goal.x + TILE / 2, s.goal.y + TILE * (at(Math.floor(s.goal.x / TILE), Math.floor(s.goal.y / TILE) + 1) === '.' ? 2 : 1), 62, herniPaleta.cervena, time, s.levelDone ? 0.1 : 1);
    for (let ty = 0; ty < s.height; ty++) for (let tx = fromTile; tx <= toTile; tx++) drawTile(c, tx, ty, at, world);

    for (const coin of s.coins) if (!coin.taken) drawCoin(c, coin.x, coin.y, time);
    s.enemies.forEach((enemy, i) => {
      if (!enemy.alive) return;
      const was = before.enemies[i] ?? enemy.body;
      drawEnemy(c, enemy, between(was.x, enemy.body.x, alpha, TILE), between(was.y, enemy.body.y, alpha, TILE), enemy.body.w, enemy.body.h, time + i, enemy.body.onGround ? 0 : 1);
    });
    stage.particles.render(c, alpha);

    const g = ghost && !s.levelDone ? ghostAt(ghost, s.ticks) : null;
    if (g) {
      c.save();
      c.globalAlpha = 0.32;
      drawHero(c, g.x, g.y, s.player.w, s.player.h, { facing: 1, run: true, air: false, vy: 0, phase: s.ticks, squash: 0 }, paleta.text);
      c.restore();
    }

    const p = s.player;
    const px = between(before.player.x, p.x, alpha, TILE * 2);
    const py = between(before.player.y, p.y, alpha, TILE * 2);
    // Stín padá na nejbližší pevnou zem pod nohama.
    for (let ty = Math.floor((py + p.h - 1) / TILE); ty < s.height; ty++) {
      if (!'#='.includes(at(Math.floor((px + p.w / 2) / TILE), ty))) continue;
      groundShadow(c, px + p.w / 2 + 1, ty * TILE + 1, 11, 4, Math.min(1.3, (ty * TILE - py - p.h) / 110));
      break;
    }
    const blink = s.respawnTimer > 0 && Math.floor(s.respawnTimer / 5) % 2 === 0;
    if (!blink) drawHero(c, px, py, p.w, p.h, { facing: s.facing, run: Math.abs(p.vx) > 0.5, air: !p.onGround, vy: p.vy, phase: s.ticks, squash }, ctx.theme.accent);
    c.restore();

    if (s.levelDone) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.82);
      c.fillRect(0, 0, VIEW_W, VIEW_H);
      centerText(c, 'Úroveň hotová', VIEW_W / 2, VIEW_H / 2,
        '600 26px Inter, system-ui, sans-serif', ctx.theme.accent);
      if (newRecord > 0) {
        centerText(c, 'Nový rekord — příště poběží duch tohohle běhu', VIEW_W / 2, VIEW_H / 2 + 32,
          '500 14px Inter, system-ui, sans-serif', ctx.theme.textMuted);
      }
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

        const wasGround = game.state.player.onGround;
        const fall = game.state.player.vy;
        const old = {
          alive: game.state.enemies.map((e) => e.alive), taken: game.state.coins.map((k) => k.taken),
          checkpoint: game.state.checkpoint.reached, level: game.state.level, score: game.state.score,
        };
        before = { player: spot(game.state.player), enemies: game.state.enemies.map((e) => spot(e.body)), camera: cameraX };
        const enemies = game.state.enemies;
        game.step(mask);

        const st = game.state;
        const foot = { x: st.player.x + st.player.w / 2 - cameraX, y: st.player.y + st.player.h + HEADER };
        squash = Math.max(0, squash - 0.12);
        if (!wasGround && st.player.onGround && fall > 3) {
          squash = Math.min(1, fall / 11);
          ctx.audio.play('land');
          stage.particles.emit({ x: foot.x + cameraX, y: foot.y - HEADER, count: 8, color: '#E7D8C0', speed: 1.3, life: 20, size: 5, gravity: -0.01, shape: 'kruh' });
        } else if (st.player.onGround && Math.abs(st.player.vx) > 3.6 && st.ticks % 9 === 0) {
          stage.particles.emit({ x: foot.x + cameraX, y: foot.y - HEADER, count: 1, color: '#E7D8C0', speed: 0.6, life: 18, size: 4, gravity: -0.02, shape: 'kruh' });
        }
        if (st.enemies === enemies) enemies.forEach((e, i) => {
          if (!old.alive[i] || e.alive || e.body.y > st.height * TILE) return;
          ctx.audio.play('bounce');
          stage.juice.freeze(0.05);
          stage.juice.float(e.body.x + 9 - cameraX, e.body.y + HEADER - 6, `+${200 * st.stompChain}${st.stompChain > 1 ? ` ×${st.stompChain}` : ''}`, herniPaleta.zluta, 18);
          stage.particles.emit({ x: e.body.x + 9, y: e.body.y + 9, count: 16, color: e.kind === 'chodec' ? herniPaleta.fialova : herniPaleta.tyrkys, speed: 2.6, life: 30, size: 6, shape: 'ulomek' });
        });
        if (st.level === old.level) st.coins.forEach((k, i) => {
          if (k.taken && !old.taken[i]) { ctx.audio.play('coin'); stage.particles.emit({ x: k.x, y: k.y, count: 9, color: herniPaleta.zluta, speed: 2, life: 22, size: 4, gravity: 0, shape: 'jiskra', glow: true }); }
        });
        if (st.checkpoint.reached && !old.checkpoint && st.level === old.level) {
          ctx.audio.play('levelUp');
          stage.juice.float(foot.x, foot.y - 54, 'Kontrolní bod', herniPaleta.zelena, 18);
        }
        if (st.ticks < ghostTicks) ghostRec.reset();
        if (st.ticks > ghostTicks) ghostRec.sample(st.player.x, st.player.y);
        ghostTicks = st.ticks;
        if (st.levelDone && !wasDone && ghostRec.ticks > 0) {
          newRecord = ghosts.offer(String(st.level), ghostRec.finish()) ? 1 : 0;
        }
        wasDone = st.levelDone;
        if (wasGround && !game.state.player.onGround && game.state.player.vy < 0) {
          ctx.audio.play('jump');
        }

        // Kamera dojíždí k hráči, aby se obraz netrhal.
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
        if (game.state.lives !== lastLives) {
          lastLives = game.state.lives;
          ctx.audio.play('hit');
          stage.juice.shake(7, 0.3);
          stage.juice.flash(herniPaleta.cervena, 0.2);
        }
        if (game.state.level !== lastLevel) {
          emitLevel(lastLevel);
          lastLevel = game.state.level;
          ghost = ghosts.load(String(lastLevel));
          ghostRec.reset();
          newRecord = 0;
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

export const hintAnchor = 'vpravo-dole' as const;

export const module_: GameModule = {
  manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
