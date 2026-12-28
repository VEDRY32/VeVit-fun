/** Pexeso — karty se otáčejí v prostoru, každá dvojice má vlastní ilustraci. */

import {
  banner, clamp01, createLoop, createStage, createSurface, ease, formatTime, grain,
  type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { createPexeso, MOTIFS, type PexesoConfig } from '@vevit-games/rules/pexeso';
import { manifest } from './manifest.js';
import { cursorFrame, drawCard, drawTable, playerColor } from './render.js';

const VIEW_W = 640;
const VIEW_H = 680;
const HEADER = 64;

const MODE_CONFIG: Record<string, Partial<PexesoConfig>> = {
  mala: { rows: 4, cols: 4 },
  stredni: { rows: 6, cols: 6 },
  velka: { rows: 8, cols: 8, motifs: 'velka' },
  'dva-hraci': { rows: 6, cols: 6, players: 2 },
};

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], down: ['ArrowDown'],
  a: ['Space', 'Enter'],
};

export const controlHints = [
  { action: 'pointer', label: 'Otočit kartu', keys: 'klik / tap' },
  { action: 'left', label: 'Výběr karty', keys: 'šipky + mezerník' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na kartu = otočit' },
];

/** Karty neleží jako podle pravítka. */
const tiltOf = (i: number): number => (grain(i, 77) - 0.5) * 0.05;

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  drawTable(c, width, height);
  const cols = 5, rows = 3;
  const cell = Math.min(width / (cols + 0.4), height / (rows + 0.3));
  const x0 = (width - cols * cell) / 2, y0 = (height - rows * cell) / 2;
  const motifs = MOTIFS.velka;
  for (let i = 0; i < cols * rows; i++) {
    // Karty se postupně otáčejí a zase zavírají — klidná smyčka.
    const phase = (((t * 0.55 - grain(i, 5) * 5) % 5) + 5) % 5;
    const flip = ease.inOut(phase < 1 ? clamp01(phase * 1.6) : phase < 3.4 ? 1 : clamp01(1 - (phase - 3.4) * 1.6));
    const round = Math.floor((t * 0.55 - grain(i, 5) * 5) / 5);
    const motif = motifs[Math.floor(grain(i, round + 9) * motifs.length)]!;
    drawCard(c, x0 + (i % cols) * cell + 5, y0 + Math.floor(i / cols) * cell + 5, cell - 10, motif, { flip, lift: 0, tilt: tiltOf(i), joy: 0, owner: null, dim: 0 });
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, { logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background });
  const { input } = ctx;
  const stage = createStage(ctx, VIEW_W, VIEW_H);
  const { motion } = stage;
  const config = MODE_CONFIG[ctx.mode] ?? MODE_CONFIG.mala!;
  const game = createPexeso(ctx.seed, { motifs: 'zvirata', ...config });
  const { cards } = game.state;
  const { rows, cols, players } = game.config;
  let finished = false;
  let endTimer = 0;
  /** Fáze otočení každé karty; jen obraz, logika platí hned. */
  const flips = new Float32Array(cards.length);
  /** Dvojice, které se mají oslavit, až se druhá karta doopravdy otočí. */
  let pairs: [number, number][] = [];
  let cursor = 0;
  let showCursor = false;
  let hover = -1;

  const available = Math.min(VIEW_W - 24, VIEW_H - HEADER - 24);
  const cell = Math.min(available / cols, available / rows);
  const gap = Math.max(3, cell * 0.05);
  const size = cell - gap * 2;
  const originX = (VIEW_W - cell * cols) / 2;
  const originY = HEADER + (VIEW_H - HEADER - cell * rows) / 2;
  const at = (i: number): [number, number] => [originX + (i % cols) * cell + gap, originY + Math.floor(i / cols) * cell + gap];
  const indexAt = (px: number, py: number): number => {
    const col = Math.floor((px - originX) / cell), row = Math.floor((py - originY) / cell);
    return col < 0 || row < 0 || col >= cols || row >= rows ? -1 : row * cols + col;
  };
  // Rozdávání: karty přilétnou jedna po druhé, hrát jde hned.
  cards.forEach((_, i) => motion.play(`rozdej${i}`, 0.35, (i / cards.length) * 0.55));

  const finish = (): void => {
    if (finished) return;
    finished = true;
    const durationMs = game.elapsedMs();
    const score = players > 1 ? (game.state.scores[0] ?? 0) : durationMs;
    if (players === 1) void ctx.scores.submit({ runId: null, mode: ctx.mode, score, durationMs, stats: { tahy: game.state.moves } });
    ctx.emit({ type: 'win', score, durationMs, stats: { tahy: game.state.moves } });
  };

  const flipCard = (index: number): void => {
    const player = game.state.currentPlayer;
    if (!game.flip(index)) return;
    ctx.audio.play('slide', 1.3);
    if (cards[index]!.matched) {
      const mate = cards.findIndex((q, i) => i !== index && q.motif === cards[index]!.motif);
      pairs.push([mate, index]);
    }
    if (game.state.currentPlayer !== player) motion.play('stridani', 0.5);
    if (game.state.over) endTimer = 130;
  };

  const celebrate = ([a, b]: [number, number]): void => {
    ctx.audio.play('pickup', 1 + Math.min(0.6, (game.state.scores[cards[b]!.owner ?? 0] ?? 0) * 0.04));
    for (const i of [a, b]) {
      const [x, y] = at(i);
      motion.play(`radost${i}`, 0.7);
      stage.particles.emit({ x: x + size / 2, y: y + size / 2, count: 14, color: '#FFE08A', speed: 3, life: 32, size: 3, shape: 'jiskra', glow: true });
      stage.particles.emit({ x: x + size / 2, y: y + size / 2, count: 8, color: players > 1 ? playerColor(cards[b]!.owner ?? 0) : '#58C7A0', speed: 2.2, life: 36, size: 5, gravity: 0.08, shape: 'ulomek' });
    }
  };

  const drawHead = (c: CanvasRenderingContext2D): void => {
    const s = game.state, left = cards.filter((q) => !q.matched).length / 2;
    c.textBaseline = 'middle';
    if (players > 1) {
      const shift = motion.to('naTahu', s.currentPlayer, 10);
      const w = VIEW_W / 2 - 24;
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(16, 12, VIEW_W - 32, 40, 12); c.fill();
      c.fillStyle = playerColor(s.currentPlayer); c.globalAlpha = 0.28; c.beginPath(); c.roundRect(16 + shift * (w + 16), 12, w, 40, 12); c.fill(); c.globalAlpha = 1;
      for (let p = 0; p < players; p++) {
        const active = s.currentPlayer === p && !s.over;
        c.textAlign = 'center';
        c.font = `${active ? '800' : '500'} 18px Inter, system-ui, sans-serif`;
        c.fillStyle = active ? playerColor(p) : '#CDB9BF';
        c.fillText(`Hráč ${p + 1}: ${s.scores[p] ?? 0}`, 16 + w / 2 + p * (w + 16), 33);
      }
      return;
    }
    c.textAlign = 'left'; c.font = '600 15px Inter, system-ui, sans-serif'; c.fillStyle = '#E8D3D8';
    c.fillText(`Tahy ${s.moves} · zbývá ${left} dvojic`, 24, HEADER / 2);
    c.textAlign = 'right'; c.font = '700 18px Inter, system-ui, sans-serif'; c.fillStyle = '#ffffff';
    c.fillText(formatTime(game.elapsedMs()), VIEW_W - 24, HEADER / 2);
  };

  const draw = (c: CanvasRenderingContext2D): void => {
    const still = ctx.theme.reducedMotion;
    drawTable(c, VIEW_W, VIEW_H);
    drawHead(c);
    // Zvednuté karty až navrch.
    const order = cards.map((_, i) => i).sort((a, b) => Math.sin(flips[a]! * Math.PI) - Math.sin(flips[b]! * Math.PI));
    for (const i of order) {
      const card = cards[i]!, dealt = ease.out(motion.t(`rozdej${i}`));
      if (dealt <= 0) continue;
      const [x, y] = at(i), flip = still ? (card.flipped || card.matched ? 1 : 0) : flips[i]!;
      const joy = motion.running(`radost${i}`) ? ease.pulse(motion.t(`radost${i}`)) : 0;
      drawCard(c, x + (VIEW_W / 2 - x) * (1 - dealt), y + (VIEW_H + 80 - y) * (1 - dealt), size, card.motif, {
        flip: still ? flip : ease.inOut(flip), lift: motion.to(`zved${i}`, i === hover && !card.matched && !card.flipped ? 0.4 : 0, 16),
        tilt: tiltOf(i) + (1 - dealt) * 1.4, joy, owner: card.matched && players > 1 ? playerColor(card.owner ?? 0) : null,
        dim: card.matched && !joy ? motion.to(`ztlum${i}`, 0.32, 3, 0) : 0,
      });
    }
    if (showCursor) { const [x, y] = at(cursor); cursorFrame(c, x, y, size, still ? 0 : stage.time); }
    stage.particles.render(c);
    if (game.state.over) {
      const k = ease.back(clamp01((85 - endTimer) / 20)), winner = game.winner();
      if (players > 1) banner(c, VIEW_W / 2, VIEW_H / 2, winner == null ? 'Remíza' : `Vyhrál hráč ${winner + 1}`, `${game.state.scores[0]} : ${game.state.scores[1]}`, k, winner == null ? '#E4EAF4' : playerColor(winner));
      else banner(c, VIEW_W / 2, VIEW_H / 2, 'Hotovo!', `${formatTime(game.elapsedMs())}, ${game.state.moves} tahů na ${cards.length / 2} dvojic`, k, '#FFE08A');
    }
  };

  const local = (e: PointerEvent): number => { const p = surface.toLogical(e.clientX, e.clientY); return indexAt(p.x, p.y); };
  // Karta se otočí při dotyku, ne až po zvednutí prstu: rychlé klepání se tak neztrácí.
  const onPointerDown = (e: PointerEvent): void => { showCursor = false; const i = local(e); if (i >= 0) flipCard(i); };
  const onPointerMove = (e: PointerEvent): void => { hover = e.pointerType === 'mouse' ? local(e) : -1; };
  surface.canvas.addEventListener('pointerdown', onPointerDown);
  surface.canvas.addEventListener('pointermove', onPointerMove);

  const loop = createLoop(
    {
      update() {
        input.sample();
        stage.step();
        game.tick();

        // Otáčení dohání logický stav.
        for (let i = 0; i < flips.length; i++) {
          const card = cards[i]!, target = card.flipped || card.matched ? 1 : 0;
          const before = flips[i]!;
          if (before === target) continue;
          flips[i] = before + Math.sign(target - before) * Math.min(0.062, Math.abs(target - before));
          if (flips[i] === target) ctx.audio.play('place', target ? 1.35 : 1.1);
        }
        pairs = pairs.filter((pair) => {
          if (!ctx.theme.reducedMotion && flips[pair[1]]! < 1) return true;
          celebrate(pair);
          return false;
        });

        if (game.state.over) {
          if (endTimer > 0) {
            if (endTimer === 95) { ctx.audio.play('win'); stage.celebrate(); }
            if (--endTimer === 0) finish();
          }
          return;
        }
        const step = (d: number): void => { cursor = (cursor + d + cards.length) % cards.length; showCursor = true; ctx.audio.play('tick'); };
        if (input.repeated('left')) step(-1);
        if (input.repeated('right')) step(1);
        if (input.repeated('up')) step(-cols);
        if (input.repeated('down')) step(cols);
        if (input.pressed('a')) { showCursor = true; flipCard(cursor); }
      },
      frozen: stage.juice.frozen,
      render(_alpha, dt) { stage.frame(surface, dt, draw); },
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
      surface.canvas.removeEventListener('pointerdown', onPointerDown);
      surface.canvas.removeEventListener('pointermove', onPointerMove);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints };
