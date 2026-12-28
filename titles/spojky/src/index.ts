/**
 * Spojky.
 *
 * Mřížka 4 × 4 slov. Hráč označí čtyři a odešle; server řekne, jestli
 * tvoří skupinu. Rozdělení do skupin zná jen server (D-024).
 */

import {
  block, centerText, createLoop, createRng, createStage, createSurface, ease, isEditableTarget, orb, paleta, shade, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { shareText } from '@vevit-games/rules/kviz';
import {
  createKvizClient, kvizMode, rankedNote, toSubmission, formatPoints, fitFont, hit,
  type KvizAnswer, type KvizStart, type Rect,
} from '@titles/kviz-spolecne/src/klient.js';
import {
  createTable, drawFault, drawPlate, drawPush, drawWait, faultButton, FONT, watchPointer, type ButtonLook, type Fault,
} from '@titles/kviz-spolecne/src/kresba.js';
import { manifest } from './manifest.js';

export { manifest };

const W = 480;
const H = 760;
const LIGHT = '#A78BFA';
const COLS = 4;
const TILE_W = 108;
const TILE_H = 78;
const GAP = 8;
const GRID_X = (W - (COLS * TILE_W + (COLS - 1) * GAP)) / 2;
const GRID_Y = 96;
const GRID_W = COLS * TILE_W + (COLS - 1) * GAP;
const SHAKE_TICKS = 24;

interface Group { name: string; words: string[]; level: number }
interface Round { words: string[]; solved: Group[]; mistakes: number; maxMistakes: number }
interface Reveal { correct: boolean; oneAway: boolean; group?: Group; mistakes: number }
interface Summary {
  won: boolean;
  mistakes: number;
  rows: number[][];
  /** Úrovně nalezených skupin v pořadí nalezení. */
  solved: number[];
  groups: (Group & { found: boolean })[];
}

/** Barvy úrovní od nejlehčí. */
const LEVEL_COLOR = ['', paleta.zelena, '#60A5FA', paleta.oranzova, '#F87171'] as const;
const LEVEL_SQUARE = ['', '🟩', '🟦', '🟧', '🟥'] as const;

const BUTTONS: Record<'shuffle' | 'clear' | 'send', Rect> = {
  shuffle: { x: GRID_X, y: 560, w: 140, h: 52 },
  clear: { x: W / 2 - 70, y: 560, w: 140, h: 52 },
  send: { x: GRID_X + GRID_W - 140, y: 560, w: 140, h: 52 },
};
const RESULT_BUTTON: Rect = { x: W / 2 - 110, y: 640, w: 220, h: 56 };

export const controlHints = [
  { action: 'start', label: 'Odeslat čtveřici', keys: 'Enter' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na čtyři slova, která patří k sobě' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas, g = c.createRadialGradient(width * 0.4, height * 0.2, 5, width * 0.4, height * 0.3, width * 0.8);
  g.addColorStop(0, '#33285A'); g.addColorStop(1, '#0D0B18');
  c.fillStyle = g; c.fillRect(0, 0, width, height);
  // Tři řady už drží pohromadě, čtvrtá se právě skládá.
  const h = height * 0.17, gap = h * 0.16, w = Math.min(width * 0.21, h * 1.7), left = (width - 4 * w - 3 * gap) / 2, top = (height - 4 * h - 3 * gap) / 2, step = Math.floor(t / 1.5) % 5, k = Math.min(1, (t % 1.5) * 2);
  for (let row = 0; row < 4; row++) {
    const y = top + row * (h + gap), color = LEVEL_COLOR[row + 1]!;
    if (row < step) { drawPlate(c, { x: left, y, w: 4 * w + 3 * gap, h }, color, { lift: 5, radius: 8 }); continue; }
    for (let col = 0; col < 4; col++) { const up = row === step ? Math.max(0, Math.min(1, k * 4 - col)) : 0; block(c, left + col * (w + gap), y - up * 6, w, h, up > 0 ? color : '#2A2A3C', { radius: 8, depth: 4 }); }
  }
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'play' }
  | { kind: 'sending' }
  | { kind: 'over'; summary: Summary | null };

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, { logicalWidth: W, logicalHeight: H, letterbox: ctx.theme.background });
  const client = createKvizClient<Round, Reveal>(manifest.slug);
  const mode = kvizMode(ctx.mode);
  const stage = createStage(ctx, W, H);
  const pointer = watchPointer(surface);
  const table = createTable(W, H, LIGHT);
  const look = (primary = false, enabled = true, size = 18): ButtonLook => ({ theme: ctx.theme, pointer, primary, enabled, size });
  /** Výpadek spojení; hra pod ním zůstane tak, jak byla. */
  let fault: Fault | null = null;
  const fail = (error: string, net: boolean, resend: () => void): void => {
    stage.motion.play('vypadek', 0.3);
    ctx.audio.play('error');
    fault = net
      ? { message: error, note: 'Postup zůstal uložený, nic se neztratí.', again: resend }
      : { message: error, note: 'Tahle hra už pokračovat nemůže.', again: () => void begin() };
  };
  const again = (): void => { const f = fault; fault = null; f?.again(); };

  let session: KvizStart<Round> | null = null;
  let round: Round | null = null;
  let words: string[] = [];
  let selected = new Set<string>();
  let score = 0;
  let phase: Phase = { kind: 'loading' };
  let message = '';
  let messageTicks = 0;
  let shake = 0;
  let shuffles = 0;
  let merge: { group: Group; from: Rect[] } | null = null;
  let lastAnswer: KvizAnswer<Round, Reveal | null> | null = null;
  let tick = 0;
  let destroyed = false;
  let finished = false;

  const say = (text: string, seconds = 2.5): void => {
    message = text;
    messageTicks = Math.round(seconds * 60);
  };

  const begin = async (): Promise<void> => {
    phase = { kind: 'loading' };
    const result = await client.start(mode);
    if (destroyed) return;
    if (!result.ok) {
      fail(result.error, true, () => void begin());
      if (fault) fault.note = 'Zadání i odpovědi drží server.';
      return;
    }
    session = result.data;
    round = session.round;
    words = [...round.words];
    merge = null;
    selected = new Set();
    score = 0;
    finished = false;
    phase = { kind: 'play' };
  };

  const toggle = (word: string): void => {
    if (phase.kind !== 'play' || fault) return;
    if (selected.has(word)) selected.delete(word);
    else if (selected.size < 4) selected.add(word);
    else return;
    ctx.audio.play('tick');
  };

  const shuffle = (): void => {
    if (phase.kind !== 'play' || !session || fault) return;
    // Bez Math.random: seed z relace a počtu zamíchání.
    words = createRng(`${session.sessionId}:${++shuffles}`).shuffle(words);
    ctx.audio.play('move');
  };

  const submit = (): void => {
    if (phase.kind !== 'play' || !session || fault) return;
    if (selected.size !== 4) {
      say('Označ čtyři slova.');
      ctx.audio.play('error');
      return;
    }
    phase = { kind: 'sending' };
    void send([...selected], false);
  };

  /** Po nalezení skupiny: dlaždice doletí do pruhu a zbytek se srovná. */
  const settle = (next: Round): void => {
    const known = new Set(round?.solved.map((g) => g.level));
    const fresh = next.solved.filter((g) => !known.has(g.level));
    for (const g of fresh) {
      merge = { group: g, from: g.words.map((w) => tileRect(words.indexOf(w), round!.solved.length)) };
      stage.motion.play('spojeni', 0.62);
      const y = GRID_Y + (next.solved.length - 1) * (TILE_H + GAP) + TILE_H / 2;
      for (let k = 0; k < 4; k++) stage.particles.emit({ x: GRID_X + GRID_W * (0.14 + k * 0.24), y, count: 8, color: LEVEL_COLOR[g.level]!, speed: 3.4, life: 40, size: 5, shape: 'jiskra', glow: true });
    }
    const left = new Set(next.words);
    words = words.filter((w) => left.has(w));
    selected = new Set();
    round = next;
  };

  const send = async (guess: string[], repeat: boolean): Promise<void> => {
    if (!session || !round) return;
    const at = round;
    const result = repeat
      ? await client.retry(session.sessionId, { words: guess }, (r) => r.solved.length === at.solved.length && r.mistakes === at.mistakes)
      : await client.answer(session.sessionId, { words: guess });
    if (destroyed) return;
    if (!result.ok) {
      if (result.net) { fail(result.error, true, () => void send(guess, true)); return; }
      // Opakovaný tip nebo jiná drobnost: hra pokračuje, jen ukážeme proč.
      phase = { kind: 'play' };
      say(result.error, 3);
      ctx.audio.play('error');
      return;
    }
    const { data } = result, { reveal } = data;
    lastAnswer = data;
    score = data.score;
    ctx.emit({ type: 'score', value: score });
    const right = reveal ? reveal.correct : (data.round?.solved.length ?? 0) > at.solved.length;
    if (right) {
      const group = reveal?.group;
      settle(data.round ?? (group ? { ...at, solved: [...at.solved, group], words: at.words.filter((w) => !group.words.includes(w)) } : at));
      ctx.audio.play('win');
    } else {
      shake = SHAKE_TICKS;
      say(reveal?.oneAway ? 'O jedno vedle!' : 'Tohle není skupina.');
      ctx.audio.play('lose');
      round = data.round ?? { ...at, mistakes: reveal?.mistakes ?? at.mistakes };
    }
    if (data.done) {
      selected = new Set();
      const summary = (data.summary as Summary | undefined) ?? null;
      if (summary?.won) stage.celebrate();
      stage.motion.play('konec', 0.9);
      phase = { kind: 'over', summary };
      return;
    }
    phase = { kind: 'play' };
  };

  const finish = (): void => {
    if (finished || !session || !lastAnswer || phase.kind !== 'over') return;
    finished = true;
    const summary = phase.summary;
    const won = summary?.won ?? false;
    const found = summary?.groups.filter((g) => g.found).length ?? 0;
    const result = won
      ? summary!.mistakes === 0 ? 'bez chyby' : `chyb: ${summary!.mistakes}`
      : `${found}/4 skupin`;
    ctx.emit({
      type: won ? 'win' : 'gameover',
      score,
      durationMs: Math.round((tick * 1000) / 60),
      stats: { body: score, skupiny: found },
      shareText: shareText({
        title: manifest.title.cs, day: session.day, result,
        squares: summary?.rows.map((row) => row.map((l) => LEVEL_SQUARE[l] ?? '⬛').join('')).join('\n'),
        slug: manifest.slug,
      }),
      submission: toSubmission(session, lastAnswer),
    });
  };

  const update = (): void => {
    tick++;
    stage.step();
    if (shake > 0) shake--;
    if (messageTicks > 0 && --messageTicks === 0) message = '';
  };

  // --- Vykreslení ---

  const tileRect = (index: number, rowOffset: number): Rect => ({
    x: GRID_X + (index % COLS) * (TILE_W + GAP),
    y: GRID_Y + (Math.floor(index / COLS) + rowOffset) * (TILE_H + GAP),
    w: TILE_W,
    h: TILE_H,
  });

  const drawButton = (rect: Rect, label: string, primary: boolean, enabled = true): void => drawPush(surface.ctx, rect, label, look(primary, enabled));

  /** Vzor skupiny: tečky, pruhy, mřížka a kosočtverce, ať nestačí rozlišovat barvy. */
  const drawPattern = (c: CanvasRenderingContext2D, r: Rect, level: number): void => {
    c.save(); c.beginPath(); c.roundRect(r.x, r.y, r.w, r.h, 11); c.clip(); c.strokeStyle = 'rgba(0,0,0,0.13)'; c.fillStyle = 'rgba(0,0,0,0.13)'; c.lineWidth = 3; c.beginPath();
    for (let x = -r.h; x < r.w; x += level === 1 ? 16 : 20) {
      if (level === 1) for (let y = 8; y < r.h; y += 16) { c.moveTo(r.x + x + 3, r.y + y); c.arc(r.x + x, r.y + y, 2.6, 0, 7); }
      else if (level === 2) { c.moveTo(r.x + x, r.y + r.h); c.lineTo(r.x + x + r.h, r.y); }
      else if (level === 3) { c.moveTo(r.x + x, r.y); c.lineTo(r.x + x, r.y + r.h); }
      else { c.moveTo(r.x + x, r.y + r.h); c.lineTo(r.x + x + r.h, r.y); c.moveTo(r.x + x, r.y); c.lineTo(r.x + x + r.h, r.y + r.h); }
    }
    if (level === 1) c.fill(); else c.stroke(); c.restore();
  };

  const drawGroup = (group: Group, row: number, dim: boolean, k = 1): void => {
    const c = surface.ctx, y = GRID_Y + row * (TILE_H + GAP), rect = { x: GRID_X, y, w: GRID_W, h: TILE_H }, color = dim ? shade(LEVEL_COLOR[group.level]!, -0.45) : LEVEL_COLOR[group.level]!;
    c.save(); c.globalAlpha = k;
    drawPlate(c, rect, color, { lift: 5, radius: 11 });
    drawPattern(c, rect, group.level);
    const ink = dim ? '#E8ECF4' : paleta.noc;
    centerText(c, group.name.toUpperCase(), W / 2, y + 27, `800 17px ${FONT}`, ink);
    const list = fitFont(c, group.words.join(', '), GRID_W - 24, 1, [17, 15, 14, 13], '600 {s}px Inter, system-ui, sans-serif');
    centerText(c, list.lines[0] ?? '', W / 2, y + 53, list.font, ink);
    c.restore();
  };

  /** Dlaždice letí do řady nahoře a splynou v pruh. */
  const drawMerge = (row: number): void => {
    const t = stage.motion.t('spojeni'), k = ease.inOut(Math.min(1, t * 1.5)), glue = Math.max(0, t * 3 - 2), y = GRID_Y + row * (TILE_H + GAP);
    if (!merge) return;
    merge.from.forEach((from, i) => {
      const to = GRID_X + i * (TILE_W + GAP), r = { x: from.x + (to - from.x) * k, y: from.y + (y - from.y) * k - Math.sin(k * Math.PI) * 22, w: TILE_W + GAP * glue, h: TILE_H };
      drawTile(merge!.group.words[i]!, r, 14, LEVEL_COLOR[merge!.group.level]!);
    });
    if (glue > 0) drawGroup(merge.group, row, false, glue);
  };

  const drawTile = (word: string, rect: Rect, lift: number, color: string): void => {
    const c = surface.ctx;
    drawPlate(c, rect, color, { lift, radius: 11 });
    const light = color !== ctx.theme.surface && color !== shade(ctx.theme.surface, 0.08);
    const fit = fitFont(c, word.toUpperCase(), rect.w - 10, 2, [18, 16, 15, 14, 13, 12, 11]);
    const lineH = fit.size + 3, top = rect.y + rect.h / 2 - ((fit.lines.length - 1) * lineH) / 2;
    fit.lines.forEach((line, i) => centerText(c, line, rect.x + rect.w / 2, top + i * lineH + 1, fit.font, light ? '#12141C' : ctx.theme.text));
  };

  /** Dlaždice v mřížce: dojede na své místo a označená se zvedne. */
  const drawSlot = (word: string, goal: Rect): void => {
    const on = selected.has(word), over = phase.kind === 'play' && !fault && hit(goal, pointer.x, pointer.y);
    const x = stage.motion.to(`x${word}`, goal.x, 13), y = stage.motion.to(`y${word}`, goal.y, 13), up = stage.motion.to(`z${word}`, on ? 10 : over ? 6 : 3, 18);
    const dx = on && shake > 0 ? Math.sin(shake * 1.3) * 6 * (shake / SHAKE_TICKS) : 0;
    drawTile(word, { x: x + dx, y: y - up * 0.6, w: goal.w, h: goal.h }, up, on ? '#EEF1F8' : shade(ctx.theme.surface, 0.08));
  };

  const drawMistakes = (y: number): void => {
    if (!round) return;
    const c = surface.ctx;
    const left = round.maxMistakes - round.mistakes;
    c.font = `600 15px ${FONT}`;
    c.textBaseline = 'middle';
    c.textAlign = 'right';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText('Zbývá pokusů:', W / 2 + 20, y);
    for (let i = 0; i < round.maxMistakes; i++) {
      const on = stage.motion.to(`pokus${i}`, i < left ? 1 : 0, 10), x = W / 2 + 38 + i * 22;
      c.fillStyle = withAlpha(ctx.theme.text, 0.14); c.beginPath(); c.arc(x, y, 7, 0, Math.PI * 2); c.fill();
      if (on > 0.02) orb(c, x, y, 7 * on, '#FF6B81');
    }
    c.textAlign = 'left';
  };

  const scene = (c: CanvasRenderingContext2D): void => {
    table(c, ctx.theme.background);
    if (phase.kind === 'loading' && !fault) drawWait(c, W / 2, H / 2 - 20, stage.time, ctx.theme);
    if (!round || !session) return;

    centerText(c, 'Najdi čtyři skupiny po čtyřech', W / 2, 30, `700 20px ${FONT}`, ctx.theme.text);
    c.font = `600 15px ${FONT}`;
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(session.day === null ? 'Volná hra' : `Spojky #${session.day}`, GRID_X, 66);
    c.textAlign = 'right';
    c.fillStyle = paleta.zelena;
    c.fillText(formatPoints(score), GRID_X + GRID_W, 66);
    c.textAlign = 'left';

    if (phase.kind === 'over') {
      // Konec: všechny skupiny od nalezených, nenalezené zašedlé.
      const summary = phase.summary;
      const groups = summary
        ? [
          ...summary.solved.map((level) => summary.groups.find((g) => g.level === level)!),
          ...summary.groups.filter((g) => !g.found),
        ]
        : round.solved.map((g) => ({ ...g, found: true }));
      groups.forEach((g, row) => {
        const last = g.found && merge?.group.level === g.level && stage.motion.running('spojeni');
        if (last) drawMerge(row); else drawGroup(g, row, !g.found, g.found ? 1 : ease.out(Math.max(0, Math.min(1, stage.motion.t('konec') * 3 - row * 0.4))));
      });
      const won = phase.summary?.won ?? false;
      centerText(c, won ? 'Hotovo! Všechny spojky nalezené.' : 'Došly pokusy.', W / 2, 470, `700 19px ${FONT}`, won ? paleta.zelena : ctx.theme.text);
      const rows = phase.summary?.rows ?? [];
      const square = 14;
      rows.forEach((r, i) => {
        r.forEach((level, j) => {
          c.fillStyle = LEVEL_COLOR[level] ?? ctx.theme.surface;
          c.beginPath(); c.roundRect(W / 2 - 2 * (square + 4) + j * (square + 4), 494 + i * (square + 4), square, square, 3);
          c.fill();
        });
      });
      drawButton(RESULT_BUTTON, 'Výsledek', true);
    } else {
      const flying = stage.motion.running('spojeni') ? merge?.group.level : 0;
      round.solved.forEach((g, i) => { if (g.level !== flying) drawGroup(g, i, false); });
      const rows = round.solved.length;
      const order = words.map((word, i) => ({ word, rect: tileRect(i, rows) }));
      for (const q of order) if (!selected.has(q.word)) drawSlot(q.word, q.rect);
      for (const q of order) if (selected.has(q.word)) drawSlot(q.word, q.rect);
      if (flying) drawMerge(round.solved.findIndex((g) => g.level === flying));
      drawMistakes(470);
      if (message) centerText(c, message, W / 2, 514, `700 17px ${FONT}`, paleta.oranzova);
      const busy = phase.kind === 'sending';
      drawButton(BUTTONS.shuffle, 'Zamíchat', false, !busy);
      drawButton(BUTTONS.clear, 'Zrušit', false, !busy && selected.size > 0);
      drawButton(BUTTONS.send, busy ? '…' : 'Odeslat', true, !busy && selected.size === 4);
    }

    const note = rankedNote(session);
    if (note) centerText(c, note, W / 2, 740, `500 13px ${FONT}`, ctx.theme.textMuted);
  };

  const draw = (c: CanvasRenderingContext2D): void => {
    scene(c);
    stage.particles.render(c);
    if (fault) drawFault(c, W, H, fault, stage.motion.t('vypadek'), look());
  };

  // --- Vstup ---

  const onPointerUp = (e: PointerEvent): void => {
    const p = surface.toLogical(e.clientX, e.clientY);
    if (fault) {
      if (hit(faultButton(W, H), p.x, p.y)) again();
      return;
    }
    if (phase.kind === 'over') {
      if (hit(RESULT_BUTTON, p.x, p.y)) finish();
      return;
    }
    if (phase.kind !== 'play' || !round) return;
    if (hit(BUTTONS.shuffle, p.x, p.y)) return shuffle();
    if (hit(BUTTONS.clear, p.x, p.y)) {
      selected = new Set();
      return;
    }
    if (hit(BUTTONS.send, p.x, p.y)) return submit();
    const index = words.findIndex((_, i) => hit(tileRect(i, round!.solved.length), p.x, p.y));
    if (index >= 0) toggle(words[index]!);
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (fault) again();
      else if (phase.kind === 'over') finish();
      else submit();
    } else if (e.key === 'Escape' && phase.kind === 'play' && selected.size > 0) {
      e.preventDefault();
      selected = new Set();
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const loop = createLoop(
    { update, render(_alpha, dt) { stage.frame(surface, dt, draw); } },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );
  loop.start();
  void begin();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause: () => loop.pause(),
    resume: () => loop.resume(),
    destroy() {
      destroyed = true;
      loop.stop();
      pointer.destroy();
      window.removeEventListener('keydown', onKeyDown);
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
