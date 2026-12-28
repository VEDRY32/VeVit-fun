/**
 * Kolik jich je.
 *
 * Obrázek kreslí server; hra ho stáhne až na klepnutí „Ukázat", nechá ho
 * 5 sekund na očích a pak ho zakryje. Tip se píše na klávesnici na
 * obrazovce (nebo číslicemi na fyzické klávesnici).
 */

import {
  centerText, clamp01, createLoop, createStage, createSurface, ease, isEditableTarget, orb, paleta, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { shareText } from '@vevit-games/rules/kviz';
import {
  createKvizClient, kvizMode, rankedNote, toSubmission, formatPoints, formatNumber, hit,
  type KvizAnswer, type KvizStart, type Rect,
} from '@titles/kviz-spolecne/src/klient.js';
import {
  createTable, drawFault, drawPlate, drawPush, drawWait, faultButton, FONT, watchPointer, type ButtonLook, type Fault,
} from '@titles/kviz-spolecne/src/kresba.js';
import { manifest } from './manifest.js';

export { manifest };

const W = 480;
const H = 760;
const LIGHT = '#34D399';
const IMG: Rect = { x: 60, y: 92, w: 360, h: 360 };
const SHOW_TICKS = 5 * 60;
const MAX_DIGITS = 4;
/** Limit serveru na tip od zobrazení obrázku. */
const DEADLINE_TICKS = 20 * 60;

interface Round { index: number; total: number; question: string; seconds: number }
interface Reveal { guess: number; answer: number; points: number; square: string; late: boolean }

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'OK'] as const;
const KEY_W = 112;
const KEY_H = 48;
const KEY_GAP = 8;
const KEYS_TOP = 532;
const keyRects: { key: (typeof KEYS)[number]; rect: Rect }[] = KEYS.map((key, i) => {
  const col = i % 3;
  const row = Math.floor(i / 3);
  const left = (W - (3 * KEY_W + 2 * KEY_GAP)) / 2;
  return { key, rect: { x: left + col * (KEY_W + KEY_GAP), y: KEYS_TOP + row * (KEY_H + KEY_GAP), w: KEY_W, h: KEY_H } };
});

export const controlHints = [
  { action: 'start', label: 'Odeslat', keys: 'Enter' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas, unit = Math.min(width, height);
  const g = c.createRadialGradient(width * 0.4, height * 0.2, 5, width * 0.4, height * 0.3, width * 0.8);
  g.addColorStop(0, '#1C3A3A'); g.addColorStop(1, '#0A1114');
  c.fillStyle = g; c.fillRect(0, 0, width, height);
  // Deterministické „náhodné" rozmístění: ukázka se nesmí lišit snímek od snímku.
  const colors = ['#34D399', '#F97316', '#60A5FA'], visible = Math.floor((t * 6) % 40) + 8;
  for (let i = 0; i < visible; i++) orb(c, width * (0.07 + (((i * 97) % 89) / 89) * 0.86), height * (0.1 + (((i * 61) % 83) / 83) * 0.8), unit * 0.042, colors[i % 3]!);
  const s = height * 0.3;
  drawPlate(c, { x: width / 2 - s * 0.8, y: height / 2 - s / 2, w: s * 1.6, h: s }, '#161B26', { lift: 8, border: '#34D399', glow: 0.8 });
  centerText(c, `${visible}?`, width / 2, height / 2 + 2, `800 ${Math.round(s * 0.56)}px ${FONT}`, paleta.text);
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'intro' }
  | { kind: 'fetching' }
  | { kind: 'showing'; t: number }
  | { kind: 'guessing' }
  | { kind: 'sending' }
  | { kind: 'reveal'; reveal: Reveal; next: KvizAnswer<Round, Reveal> }
  | { kind: 'over' };

/** Chyba, kterou poslal server (na rozdíl od ztraceného spojení). */
class ServerSays extends Error {
  readonly status: number;
  constructor(message: string, status: number) { super(message); this.status = status; }
}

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
  let score = 0;
  let typed = '';
  let shownScore = 0;
  let counted = true;
  let image: ImageBitmap | null = null;
  let phase: Phase = { kind: 'loading' };
  let squares: string[] = [];
  let lastAnswer: KvizAnswer<Round, Reveal | null> | null = null;
  let tick = 0;
  let destroyed = false;
  let message = '';
  /** Zbývající čas na tip; hlídá ho server, tady se jen ukazuje. */
  let deadline = 0;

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
    score = 0;
    squares = [];
    phase = { kind: 'intro' };
  };

  /** Stáhne obrázek kola. Server od této chvíle měří čas. */
  const showImage = async (): Promise<void> => {
    if (phase.kind !== 'intro' || !session || fault) return;
    phase = { kind: 'fetching' };
    try {
      const response = await fetch(`/api/kviz/${manifest.slug}/media/${session.sessionId}`, { credentials: 'same-origin', signal: AbortSignal.timeout(12_000) });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new ServerSays(body?.error ?? 'Obrázek se nepodařilo načíst.', response.status);
      }
      const bitmap = await createImageBitmap(await response.blob());
      if (destroyed) return;
      image?.close();
      image = bitmap;
      typed = '';
      message = '';
      phase = { kind: 'showing', t: 0 };
      deadline = DEADLINE_TICKS;
      stage.motion.play('obraz', 0.35);
      ctx.audio.play('click');
    } catch (error) {
      if (destroyed) return;
      phase = { kind: 'intro' };
      const lost = !(error instanceof ServerSays);
      if (!lost && error.status === 410) { phase = { kind: 'guessing' }; message = 'Obrázek už podruhé neuvidíš, zkus odhad od oka.'; return; }
      fail(lost ? 'Obrázek se nepodařilo načíst.' : error.message, lost || error.status >= 500, () => void showImage());
    }
  };

  const submit = (): void => {
    if ((phase.kind !== 'guessing' && phase.kind !== 'showing') || !session || fault) return;
    const guess = Number(typed);
    if (!typed || guess < 1) {
      message = 'Napiš svůj odhad.';
      stage.motion.play('prazdno', 0.35);
      ctx.audio.play('error');
      return;
    }
    phase = { kind: 'sending' };
    void send(guess, false);
  };

  const send = async (guess: number, repeat: boolean): Promise<void> => {
    if (!session || !round) return;
    const at = round.index;
    const result = repeat ? await client.retry(session.sessionId, guess, (r) => r.index === at) : await client.answer(session.sessionId, guess);
    if (destroyed) return;
    if (!result.ok) {
      fail(result.error, result.net, () => void send(guess, true));
      return;
    }
    const { data } = result, { reveal } = data;
    lastAnswer = data;
    score = data.score;
    ctx.emit({ type: 'score', value: score });
    if (!reveal) {
      // Tip dorazil, ztratilo se jen vyhodnocení.
      squares.push('⬜');
      if (data.done || !data.round) { phase = { kind: 'over' }; finish(); return; }
      round = data.round;
      image?.close();
      image = null;
      phase = { kind: 'intro' };
      return;
    }
    squares.push(reveal.square);
    shownScore = score - reveal.points;
    counted = false;
    stage.motion.play('pocitani', ctx.theme.reducedMotion ? 0.01 : 1.1);
    phase = { kind: 'reveal', reveal, next: { ...data, reveal } };
  };

  const advance = (): void => {
    if (phase.kind !== 'reveal') return;
    if (phase.next.done || !phase.next.round) {
      phase = { kind: 'over' };
      finish();
      return;
    }
    round = phase.next.round;
    image?.close();
    image = null;
    phase = { kind: 'intro' };
  };

  const finish = (): void => {
    if (!session || !lastAnswer) return;
    const max = (round?.total ?? 5) * 100;
    ctx.emit({
      type: 'gameover',
      score,
      durationMs: Math.round((tick * 1000) / 60),
      stats: { body: score },
      shareText: shareText({
        title: manifest.title.cs, day: session.day, result: `${score}/${max}`,
        squares: squares.join(''), slug: manifest.slug,
      }),
      submission: toSubmission(session, lastAnswer),
    });
  };

  const press = (key: string): void => {
    if (fault) { if (key === 'Enter' || key === 'OK') again(); return; }
    if (phase.kind === 'intro' && (key === 'OK' || key === 'Enter')) {
      void showImage();
      return;
    }
    if (phase.kind === 'reveal' && (key === 'OK' || key === 'Enter')) {
      advance();
      return;
    }
    if (phase.kind !== 'showing' && phase.kind !== 'guessing') return;
    if (key === '⌫' || key === 'Backspace') typed = typed.slice(0, -1);
    else if (key === 'OK' || key === 'Enter') submit();
    else if (/^\d$/.test(key) && typed.length < MAX_DIGITS && !(typed === '' && key === '0')) {
      typed += key;
      ctx.audio.play('tick');
    }
  };

  const update = (): void => {
    tick++;
    stage.step();
    if (deadline > 0 && (phase.kind === 'showing' || phase.kind === 'guessing') && !fault) deadline--;
    if (phase.kind === 'reveal') {
      if (stage.motion.running('pocitani')) { if (tick % 5 === 0) ctx.audio.play('tick', 1 + stage.motion.t('pocitani') * 0.6); }
      else if (!counted) {
        counted = true;
        shownScore = score;
        const { points } = phase.reveal;
        ctx.audio.play(points >= 80 ? 'win' : points > 0 ? 'pickup' : 'lose');
        stage.motion.play('body', 0.4);
        if (points >= 80) for (const color of ['#FFE08A', '#8FF0B4', '#8CC8FF']) stage.particles.emit({ x: W / 2, y: 492, count: 12, color, speed: 4.4, life: 42, size: 5, shape: 'jiskra', glow: true });
      }
    }
    if (phase.kind === 'showing') {
      phase.t++;
      if (phase.t >= SHOW_TICKS) phase = { kind: 'guessing' };
    }
  };

  // --- Vykreslení ---

  const drawButton = (rect: Rect, label: string, primary: boolean, enabled = true): void => drawPush(surface.ctx, rect, label, look(primary, enabled, 20));

  /** Lamelová roleta přes obrázek; `k` je zakrytá část. */
  const drawShutter = (c: CanvasRenderingContext2D, k: number): void => {
    c.save(); c.beginPath(); c.rect(IMG.x, IMG.y, IMG.w, IMG.h); c.clip();
    for (let i = 0; i < 12; i++) { const h = IMG.h / 12, y = IMG.y + i * h - IMG.h * (1 - k), g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#39404F'); g.addColorStop(0.8, '#232936'); g.addColorStop(1, '#141822'); c.fillStyle = g; c.fillRect(IMG.x, y, IMG.w, h); }
    c.restore();
  };

  const scene = (c: CanvasRenderingContext2D): void => {
    table(c, ctx.theme.background);
    if (phase.kind === 'loading' && !fault) drawWait(c, W / 2, H / 2 - 20, stage.time, ctx.theme);
    if (!round || !session) return;

    centerText(c, round.question, W / 2, 30, `700 20px ${FONT}`, ctx.theme.text);
    c.font = `600 15px ${FONT}`;
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(`Kolo ${Math.min(round.index + 1, round.total)} z ${round.total}`, 24, 64);
    c.textAlign = 'right';
    c.fillStyle = paleta.zelena;
    c.fillText(formatPoints(phase.kind === 'reveal' ? Math.round(stage.motion.to('skore', shownScore, 9)) : score), W - 24, 64);
    c.textAlign = 'left';

    // Plocha obrázku.
    drawPlate(c, { x: IMG.x - 12, y: IMG.y - 10, w: IMG.w + 24, h: IMG.h + 20 }, '#3B2A1C', { lift: 7, radius: 14 });
    c.fillStyle = '#0B0E14'; c.fillRect(IMG.x, IMG.y, IMG.w, IMG.h);
    const showPicture = image && (phase.kind === 'showing' || phase.kind === 'reveal' || phase.kind === 'over');
    if (showPicture && image) {
      c.save(); c.beginPath(); c.rect(IMG.x, IMG.y, IMG.w, IMG.h); c.clip();
      c.drawImage(image, IMG.x, IMG.y, IMG.w, IMG.h);
      // Obrázek se odkryje jako roleta.
      const open = phase.kind === 'showing' ? ease.out(stage.motion.t('obraz')) : 1;
      if (open < 1) drawShutter(c, 1 - open);
      if (phase.kind === 'reveal' && stage.motion.running('pocitani')) { const y = IMG.y + IMG.h * stage.motion.t('pocitani'); c.fillStyle = 'rgba(120,255,200,0.16)'; c.fillRect(IMG.x, y - 40, IMG.w, 40); c.fillStyle = 'rgba(190,255,230,0.85)'; c.fillRect(IMG.x, y, IMG.w, 2); }
      c.restore();
    } else if (phase.kind === 'intro' || phase.kind === 'fetching') {
      drawShutter(c, 1);
      centerText(c, 'Obrázek uvidíš 5 sekund.', W / 2, IMG.y + IMG.h / 2 - 50, `600 18px ${FONT}`, ctx.theme.text);
      drawButton({ x: W / 2 - 110, y: IMG.y + IMG.h / 2 - 10, w: 220, h: 56 }, phase.kind === 'fetching' ? 'Načítám…' : 'Ukázat obrázek', true);
    } else {
      drawShutter(c, 1);
      centerText(c, '?', W / 2, IMG.y + IMG.h / 2, `800 120px ${FONT}`, withAlpha(ctx.theme.text, 0.15));
    }

    // Odpočet pod obrázkem.
    if (phase.kind === 'showing') {
      const left = 1 - clamp01(phase.t / SHOW_TICKS);
      c.fillStyle = withAlpha(ctx.theme.text, 0.12);
      c.beginPath(); c.roundRect(IMG.x, IMG.y + IMG.h + 12, IMG.w, 6, 3);
      c.fill();
      c.fillStyle = left > 0.3 ? paleta.zelena : paleta.oranzova;
      c.beginPath(); c.roundRect(IMG.x, IMG.y + IMG.h + 12, IMG.w * left, 6, 3);
      c.fill();
    }

    // Tip nebo vyhodnocení.
    if (phase.kind === 'reveal') {
      const r = phase.reveal;
      const k = ease.out(stage.motion.t('pocitani')), counting = stage.motion.running('pocitani');
      centerText(c, `Bylo jich ${formatNumber(Math.round(r.answer * k))}`, W / 2, 492, `800 ${Math.round(26 + ease.pulse(stage.motion.t('body')) * 5)}px ${FONT}`, ctx.theme.text);
      // Osa: kde je tip a kde pravda.
      const top = Math.max(r.answer, r.guess) * 1.15, px = (v: number): number => IMG.x + (IMG.w * v) / top;
      c.fillStyle = withAlpha(ctx.theme.text, 0.14); c.beginPath(); c.roundRect(IMG.x, 556, IMG.w, 10, 5); c.fill();
      c.fillStyle = '#34D399'; c.beginPath(); c.roundRect(IMG.x, 556, Math.max(10, px(r.answer * k) - IMG.x), 10, 5); c.fill();
      c.fillStyle = '#FFC93C'; c.beginPath(); c.moveTo(px(r.guess), 554); c.lineTo(px(r.guess) - 7, 543); c.lineTo(px(r.guess) + 7, 543); c.fill();
      centerText(c, 'tvůj tip', Math.max(IMG.x + 24, Math.min(IMG.x + IMG.w - 24, px(r.guess))), 580, `500 12px ${FONT}`, '#FFC93C');
      const detail = counting ? 'Počítám…' : r.late ? 'Tip přišel po limitu, kolo je bez bodů.' : `Tvůj tip ${formatNumber(r.guess)} · ${formatPoints(r.points)} ${r.square}`;
      centerText(c, detail, W / 2, 526, `600 17px ${FONT}`, r.points >= 80 ? paleta.zelena : ctx.theme.textMuted);
      drawButton({ x: W / 2 - 110, y: 600, w: 220, h: 56 }, phase.next.done ? 'Výsledek' : 'Další kolo', true);
    } else if (phase.kind !== 'intro' && phase.kind !== 'fetching' && phase.kind !== 'over') {
      const dx = stage.motion.running('prazdno') ? Math.sin(stage.motion.t('prazdno') * 28) * 7 * (1 - stage.motion.t('prazdno')) : 0;
      c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.roundRect(W / 2 - 110 + dx, 468, 220, 46, 10); c.fill();
      c.strokeStyle = typed ? ctx.theme.accent : withAlpha(ctx.theme.text, 0.2); c.lineWidth = 2; c.stroke();
      if (typed && Math.floor(stage.time * 2) % 2 === 0) { c.font = `800 28px ${FONT}`; c.fillStyle = ctx.theme.accent; c.fillRect(W / 2 + c.measureText(typed).width / 2 + 5 + dx, 478, 2, 26); }
      if (phase.kind === 'guessing' && deadline > 0) { const s = Math.ceil(deadline / 60); centerText(c, `${s} s`, W - 82, 492, `700 16px ${FONT}`, s <= 5 ? '#FF8A5C' : ctx.theme.textMuted); }
      centerText(c, typed || 'tvůj odhad', W / 2 + dx, 492, typed ? `800 28px ${FONT}` : `500 18px ${FONT}`, typed ? ctx.theme.text : ctx.theme.textMuted);
      for (const { key, rect } of keyRects) drawButton(rect, key, key === 'OK', phase.kind !== 'sending');
      if (message) centerText(c, message, W / 2, 522, `500 13px ${FONT}`, paleta.oranzova);
    }

    const note = rankedNote(session);
    if (note && (phase.kind === 'intro' || phase.kind === 'over')) {
      centerText(c, note, W / 2, 740, `500 13px ${FONT}`, ctx.theme.textMuted);
    }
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
    if (phase.kind === 'intro') {
      if (hit({ x: W / 2 - 110, y: IMG.y + IMG.h / 2 - 10, w: 220, h: 56 }, p.x, p.y)) void showImage();
      return;
    }
    if (phase.kind === 'reveal') {
      if (hit({ x: W / 2 - 110, y: 600, w: 220, h: 56 }, p.x, p.y)) advance();
      return;
    }
    const key = keyRects.find((k) => hit(k.rect, p.x, p.y));
    if (key) press(key.key);
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
    if (/^\d$/.test(e.key) || e.key === 'Backspace' || e.key === 'Enter') {
      e.preventDefault();
      press(e.key);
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
      image?.close();
      window.removeEventListener('keydown', onKeyDown);
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints };
