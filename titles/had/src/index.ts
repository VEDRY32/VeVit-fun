/** Had — plynulá zaoblená křivka s očima, ne řada čtverců. */

import {
  createSwipe, isTouchDevice, paleta, herniPaleta,
  createLoop, createSurface, createReplayRecorder, createStage, createLayer, withAlpha, centerText, glow, ease,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createHad, createHadDuel, DUEL_SIZE, ROUNDS_TO_WIN, type HadMode, type Dir, type BonusKind } from '@vevit-games/rules/had';
import { manifest } from './manifest.js';
import { drawGround, drawApple, drawBonus, drawSnake } from './render.js';

const VIEW = 600;
const GRID = 20;
const CELL = VIEW / GRID;

/** Zdi pro režim bludiště — vlastní rozvržení, čtyři bloky u rohů. */
const MAZE_WALLS = (() => {
  const walls: { x: number; y: number }[] = [];
  for (let i = 4; i <= 7; i++) {
    walls.push({ x: i, y: 4 }, { x: GRID - 1 - i, y: 4 });
    walls.push({ x: i, y: GRID - 5 }, { x: GRID - 1 - i, y: GRID - 5 });
  }
  for (let i = 8; i <= 11; i++) {
    walls.push({ x: 4, y: i }, { x: GRID - 5, y: i });
  }
  return walls;
})();

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
};

export const controlHints = [
  { action: 'left', label: 'Zatáčení', keys: '← ↑ → ↓' },
];

/** Ve dvou švihá každý na své půlce plochy; jeden kříž by patřil jen jednomu. */
export const touchControls = (mode: string): TouchControls | undefined => (mode === 'dva-hraci'
  ? undefined
  : { right: { dirs: ['left', 'right', 'up', 'down'] } });

export const touchHints = [
  { action: 'pointer', keys: 'švihni', label: 'kdekoli po ploše = zatočit' },
];

const attractGround = createLayer(960, 960, 1);

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);

  // Čtvercový záhon přes celou dlaždici, had krouží osmičkou přes okraje.
  const grid = 16;
  const cell = Math.max(width, height) / grid;
  c.save();
  c.translate(0, (height - grid * cell) / 2);
  drawGround(attractGround, c, grid * cell, grid, []);
  const loop: { x: number; y: number }[] = [];
  for (let x = 3; x < 12; x++) loop.push({ x, y: 5 });
  for (let y = 5; y < 10; y++) loop.push({ x: 12, y });
  for (let x = 12; x > 3; x--) loop.push({ x, y: 10 });
  for (let y = 10; y > 5; y--) loop.push({ x: 3, y });
  const at = t * 7;
  const head = Math.floor(at);
  const cellAt = (i: number): { x: number; y: number } => loop[((i % loop.length) + loop.length) % loop.length]!;
  const body = Array.from({ length: 13 }, (_, i) => cellAt(head - i));
  const now = cellAt(head);
  const food = cellAt(Math.ceil((head + 1) / 9) * 9);
  const eaten = head % 9;
  drawApple(c, (food.x + 0.5) * cell, (food.y + 0.5) * cell, cell * 0.32, herniPaleta.cervena, t);
  const past = cellAt(head - 1);
  drawSnake(c, {
    body, oldTail: cellAt(head - 13), p: at - head, color: paleta.zelena, time: t, grid, look: food,
    direction: now.x > past.x ? 'right' : now.x < past.x ? 'left' : now.y > past.y ? 'down' : 'up',
    bulges: [eaten + (at - head)],
  }, cell);
  c.restore();
}

/** Dva hráči u jedné klávesnice: WASD proti šipkám, na dotyku půlky plochy. */
function mountDuel(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, { logicalWidth: VIEW, logicalHeight: VIEW, letterbox: ctx.theme.background });
  const game = createHadDuel(ctx.seed);
  const cell = VIEW / DUEL_SIZE;
  const COLORS = [paleta.zelena, herniPaleta.oranzova] as const;
  const NAMES = ['Zelený', 'Oranžový'];
  let pause = 0;
  let finished = false;
  let lastFood = 8;

  const KEYS: Record<string, [0 | 1, Dir]> = {
    KeyW: [0, 'up'], KeyS: [0, 'down'], KeyA: [0, 'left'], KeyD: [0, 'right'],
    ArrowUp: [1, 'up'], ArrowDown: [1, 'down'], ArrowLeft: [1, 'left'], ArrowRight: [1, 'right'],
  };
  const onKey = (e: KeyboardEvent): void => {
    const hit = KEYS[e.code];
    if (!hit) return;
    e.preventDefault();
    game.turn(hit[0], hit[1]);
  };
  window.addEventListener('keydown', onKey);

  // Každý švihá na své půlce plochy, klidně oba naráz a víckrát jedním tahem.
  const swipe = createSwipe(surface.canvas, (dir, start) => {
    game.turn(surface.toLogical(start.clientX, start.clientY).x < VIEW / 2 ? 0 : 1, dir);
  }, { repeat: true });

  const stage = createStage(ctx, VIEW, VIEW);
  const ground = createLayer(VIEW, VIEW);
  const tails: ({ x: number; y: number } | null)[] = [null, null];
  const heads = ['', ''];

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    // Půlky plochy jemně odlišené — na dotyku každý hráč švihá na své straně.
    drawGround(ground, c, VIEW, DUEL_SIZE, [], COLORS);
    s.food.forEach((f, i) => drawApple(c, (f.x + 0.5) * cell, (f.y + 0.5) * cell, cell * 0.32, herniPaleta.cervena, stage.time + i));
    const p = s.roundResult !== null ? 1 : Math.min(1, (s.moveTimer + alpha) / Math.max(1, Math.round(s.interval)));
    s.snakes.forEach((snake, i) => drawSnake(c, {
      body: snake.body, oldTail: tails[i]!, p, color: snake.alive ? COLORS[i]! : '#6B7280', direction: snake.direction,
      look: s.food[0], dead: !snake.alive, time: stage.time + i, grid: DUEL_SIZE,
    }, cell));
    stage.particles.render(c, alpha);
    centerText(c, `${s.wins[0]}`, VIEW / 2 - 40, 26, '700 24px Inter, system-ui, sans-serif', COLORS[0]);
    centerText(c, ':', VIEW / 2, 26, '600 22px Inter, system-ui, sans-serif', withAlpha(ctx.theme.text, 0.6));
    centerText(c, `${s.wins[1]}`, VIEW / 2 + 40, 26, '700 24px Inter, system-ui, sans-serif', COLORS[1]);
    if (s.tick < 120 && s.round === 1) {
      centerText(c, isTouchDevice() ? 'Zelený švihá vlevo   ·   Oranžový vpravo' : 'Zelený: W A S D   ·   Oranžový: šipky', VIEW / 2, VIEW - 30, '500 15px Inter, system-ui, sans-serif', withAlpha(ctx.theme.text, 0.75));
    }
    if (s.roundResult !== null) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.7);
      c.fillRect(0, VIEW / 2 - 50, VIEW, 100);
      const text = s.matchWinner !== null ? `${NAMES[s.matchWinner]} vyhrává zápas!` : s.roundResult === -1 ? 'Čelní srážka — remíza' : `Kolo pro: ${NAMES[s.roundResult]}`;
      centerText(c, text, VIEW / 2, VIEW / 2 - 8, '700 28px Inter, system-ui, sans-serif', s.roundResult >= 0 ? COLORS[s.roundResult]! : ctx.theme.text);
      centerText(c, s.matchWinner !== null ? '' : `Hraje se na ${ROUNDS_TO_WIN} vítězná kola`, VIEW / 2, VIEW / 2 + 26, '500 14px Inter, system-ui, sans-serif', ctx.theme.textMuted);
    }
  };

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        ctx.input.sample();
        const s = game.state;
        if (s.roundResult !== null) {
          if (pause === 0) { pause = 110; ctx.audio.play(s.matchWinner !== null ? 'win' : 'hit'); }
          if (--pause === 0) {
            if (s.matchWinner !== null) {
              finished = true;
              stage.celebrate();
              const durationMs = Math.round((s.tick * 1000) / 60);
              ctx.emit({ type: 'win', score: s.wins[s.matchWinner]! * 100, durationMs, stats: { zeleny: s.wins[0], oranzovy: s.wins[1] } });
              return;
            }
            game.nextRound();
            tails[0] = tails[1] = null;
            heads[0] = heads[1] = '';
            ctx.audio.play('click');
          }
          return;
        }
        const ends = s.snakes.map((snake) => ({ ...snake.body[snake.body.length - 1]! }));
        const sizes = s.snakes.map((snake) => snake.body.length);
        game.step();
        s.snakes.forEach((snake, i) => {
          const head = snake.body[0]!;
          const key = `${head.x},${head.y}`;
          if (key === heads[i]) return;
          heads[i] = key;
          tails[i] = snake.body.length > sizes[i]! ? null : ends[i]!;
          if (snake.body.length > sizes[i]!) stage.particles.emit({ x: (head.x + 0.5) * cell, y: (head.y + 0.5) * cell, count: 12, color: herniPaleta.cervena, speed: 2.4, life: 26, size: 5, shape: 'ulomek' });
        });
        if (s.roundResult !== null) stage.juice.shake(8, 0.3);
        // Každé sežrané jídlo hru o kousek zrychlí — podle toho poznáme sousto.
        if (s.interval < lastFood) ctx.audio.play('pickup');
        lastFood = s.interval;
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
      window.removeEventListener('keydown', onKey);
      swipe.destroy();
      surface.destroy();
    },
  };
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  if (ctx.mode === 'dva-hraci') return mountDuel(el, ctx);
  const surface = createSurface(el, {
    logicalWidth: VIEW, logicalHeight: VIEW, letterbox: ctx.theme.background,
  });
  const { input } = ctx;
  const mode = ctx.mode as HadMode;

  const makeGame = () =>
    createHad(ctx.seed, {
      width: GRID, height: GRID, mode,
      walls: mode === 'bludiste' ? MAZE_WALLS : [],
    });

  let game = makeGame();
  let recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let foodId = 0;
  let bonusLife = 1;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('lose');
    stage.juice.shake(9, 0.35);
    const head = game.state.body[0]!;
    stage.particles.emit({ x: (head.x + 0.5) * CELL, y: (head.y + 0.5) * CELL, count: 22, color: paleta.zelena, speed: 3, life: 36, size: 6, gravity: 0.12, shape: 'ulomek' });
    const durationMs = Math.round((game.state.tick * 1000) / 60);
    void ctx.scores.submit({
      runId: null, mode, score: game.state.score, durationMs,
      replay: recorder.finish(),
      stats: { delka: game.state.length },
    });
    ctx.emit({ type: 'gameover', score: game.state.score, durationMs, stats: { delka: game.state.length } });
  };

  const stage = createStage(ctx, VIEW, VIEW);
  const ground = createLayer(VIEW, VIEW);
  let oldTail: { x: number; y: number } | null = null;
  let bulges: number[] = [];

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    const time = stage.time;
    drawGround(ground, c, VIEW, GRID, game.config.walls);
    const mid = (v: number): number => (v + 0.5) * CELL;
    // Magnet táhne jídlo po polích, obraz ho nechá doplout.
    const fx = stage.motion.to(`x${foodId}`, mid(s.food.x), 16);
    const fy = stage.motion.to(`y${foodId}`, mid(s.food.y), 16);
    const pop = ease.back(stage.motion.t(`jidlo${foodId}`));
    drawApple(c, fx, fy, CELL * 0.32 * Math.max(0.05, pop), herniPaleta.cervena, time);
    if (s.golden) {
      drawApple(c, mid(s.golden.x), mid(s.golden.y), CELL * 0.34, herniPaleta.zluta, time, true);
      c.strokeStyle = herniPaleta.zluta;
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc(mid(s.golden.x), mid(s.golden.y), CELL * 0.56, -Math.PI / 2, -Math.PI / 2 + (s.goldenTicks / (5 * 60)) * Math.PI * 2);
      c.stroke();
    }
    if (s.bonus) drawBonus(c, s.bonus.kind, mid(s.bonus.at.x), mid(s.bonus.at.y), CELL * 0.4, Math.min(1, s.bonus.ticks / bonusLife), time);

    const p = s.over ? 1 : Math.min(1, (s.moveTimer + alpha) / Math.max(1, Math.round(s.interval)));
    if (s.magnetTicks > 0) {
      const head = s.body[0]!;
      glow(c, mid(head.x), mid(head.y), CELL * 2.4, herniPaleta.tyrkys, 0.5);
      c.strokeStyle = withAlpha(herniPaleta.tyrkys, 0.55);
      c.lineWidth = 2;
      for (let k = 0; k < 2; k++) {
        c.beginPath();
        c.arc(mid(head.x), mid(head.y), CELL * (0.7 + ((time * 1.4 + k * 0.5) % 1) * 1.5), 0, Math.PI * 2);
        c.stroke();
      }
    }
    drawSnake(c, {
      body: s.body, oldTail, p, color: paleta.zelena, direction: s.direction, look: s.golden ?? s.food,
      bulges: bulges.map((b) => b + p), dead: s.over, time, grid: GRID,
    }, CELL);
    stage.particles.render(c, alpha);
    centerText(c, String(s.score), VIEW / 2, 28, '800 26px Inter, system-ui, sans-serif', withAlpha(ctx.theme.text, 0.85), 'rgba(0,0,0,0.45)');
  };

  // Bonus se sebere uvnitř kroku pravidel; tady si držíme, co na ploše
  // leželo před ním, aby šlo poznat sebrání od vypršení času.
  let bonusBefore: BonusKind | null = null;
  let bonusAt = { x: -1, y: -1 };

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        const mask = input.snapshot();
        recorder.record(mask);
        const end = { ...game.state.body[game.state.body.length - 1]! };
        const size = game.state.body.length;
        const golden = game.state.golden;
        const eaten = { ...game.state.food };
        game.step(mask);
        if (game.state.moveTimer === 0 && !game.state.over) {
          const grew = game.state.body.length > size;
          oldTail = grew || game.state.body.length < size ? null : end;
          bulges = bulges.map((b) => b + 1).filter((b) => b < game.state.body.length + 1);
          if (grew) {
            const rich = golden != null && game.state.golden == null;
            const from = rich ? golden : eaten;
            const x = (from.x + 0.5) * CELL;
            const y = (from.y + 0.5) * CELL;
            bulges.push(0);
            if (!rich) { foodId++; stage.motion.play(`jidlo${foodId}`, 0.28); }
            const color = rich ? herniPaleta.zluta : herniPaleta.cervena;
            stage.particles.emit({ x, y, count: rich ? 26 : 13, color, speed: 2.6, speedVariance: 1.6, life: 30, size: 6, gravity: 0.1, shape: 'ulomek' });
            stage.juice.float(x, y - 14, rich ? '+50' : '+10', color, rich ? 24 : 17);
          }
        }

        if (game.state.score !== lastScore) {
          ctx.audio.play('pickup');
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }

        // Bonus nemění skóre, takže vlastní zvuk musí hlídat jeho zmizení
        // pod hlavou — jinak by sebrání proběhlo úplně potichu.
        const bonusNow = game.state.bonus?.kind ?? null;
        if (bonusBefore != null && bonusNow == null) {
          const head = game.state.body[0]!;
          if (head.x === bonusAt.x && head.y === bonusAt.y) {
            ctx.audio.play(bonusBefore === 'magnet' ? 'levelUp' : 'clear');
          }
        }
        bonusBefore = bonusNow;
        if (game.state.bonus) {
          bonusAt = game.state.bonus.at;
          bonusLife = Math.max(bonusNow === bonusBefore ? bonusLife : 1, game.state.bonus.ticks);
        } else bonusLife = 1;
        if (game.state.over) finish();
      },
      frozen: stage.juice.frozen,
      render(alpha, dt) { stage.frame(surface, dt, (c) => draw(c, alpha)); },
    },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );

  // Švih prstem místo virtuálního kříže.
  const swipe = createSwipe(surface.canvas, (dir) => game.turn(dir), { repeat: true });

  loop.start();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
    destroy() {
      loop.stop();
      swipe.destroy();
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
