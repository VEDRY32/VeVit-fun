/**
 * Víc nebo míň.
 *
 * Dvě karty nad sebou (ovládání palcem), hráč klepne na tu s víc obyvateli.
 * Číslo pravé karty zná jen server; po tipu ho pošle a hra ho „napočítá".
 * Pravá karta pak vyjede nahoru a přijde nová.
 */

import {
  centerText, clamp01, createLoop, createStage, createSurface, ease, easing, isEditableTarget, paleta, shade, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { shareText } from '@vevit-games/rules/kviz';
import {
  createKvizClient, kvizMode, rankedNote, toSubmission, fitFont, formatNumber, hit,
  type KvizAnswer, type KvizStart, type Rect,
} from '@titles/kviz-spolecne/src/klient.js';
import {
  createTable, drawFault, drawPlate, drawWait, faultButton, FONT, watchPointer, type ButtonLook, type Fault,
} from '@titles/kviz-spolecne/src/kresba.js';
import { manifest } from './manifest.js';

export { manifest };

const W = 480;
const H = 760;
const LIGHT = '#5B8CFF';
const CARD_A: Rect = { x: 24, y: 104, w: W - 48, h: 236 };
const CARD_B: Rect = { x: 24, y: 384, w: W - 48, h: 236 };
const SHIFT = CARD_B.y - CARD_A.y;

interface Card { name: string; sub: string; value?: number }
interface Round { category: 'obce' | 'staty'; question: string; index: number; total: number; a: Card; b: Card }
type CardState = 'idle' | 'picked' | 'right' | 'wrong';
interface Reveal { correct: boolean; a: number; b: number; source: string }

/** Délky animací v krocích logiky (60 za sekundu). */
const COUNT_TICKS = 48;
const HOLD_TICKS = 34;
const SLIDE_TICKS = 22;

export const controlHints = [
  { action: 'up', label: 'Horní / dolní karta', keys: '↑ / ↓' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const k = Math.min(canvas.width / 480, canvas.height / 320), phase = (t * 0.5) % 2, done = phase > 1;
  attractTable(c, canvas.width, canvas.height);
  c.save(); c.translate((canvas.width - 480 * k) / 2, (canvas.height - 320 * k) / 2); c.scale(k, k);
  const count = Math.round(easing.outCubic(clamp01(phase)) * 48_731);
  for (const [y, name, value, tone, win] of [[20, 'Kladno', '69 337', '#5B8CFF', true], [172, 'Mladá Boleslav', formatNumber(done ? 48_731 : count), '#F58A4B', false]] as const) {
    drawPlate(c, { x: 60, y, w: 360, h: 128 }, '#1A1F2C', { lift: win && done ? 9 : 5, glow: 1, ...(win && done ? { border: paleta.uspech } : {}) });
    c.fillStyle = tone; c.fillRect(62, y + 14, 6, 100);
    centerText(c, name, 240, y + 44, `800 28px ${FONT}`, paleta.text);
    centerText(c, value, 240, y + 90, `800 26px ${FONT}`, '#4BE0A5');
  }
  c.fillStyle = '#F07A2C'; c.beginPath(); c.arc(240, 160, 22, 0, Math.PI * 2); c.fill();
  centerText(c, done ? '>' : '?', 240, 161, `800 24px ${FONT}`, paleta.noc);
  c.restore();
}
const attractTable = (c: CanvasRenderingContext2D, w: number, h: number): void => { const g = c.createRadialGradient(w * 0.4, h * 0.2, 5, w * 0.4, h * 0.3, w * 0.8); g.addColorStop(0, '#24335C'); g.addColorStop(1, '#0A0D16'); c.fillStyle = g; c.fillRect(0, 0, w, h); };

type Phase =
  | { kind: 'loading' }
  | { kind: 'choose' }
  | { kind: 'waiting'; pick: 'a' | 'b' }
  | { kind: 'reveal'; pick: 'a' | 'b'; reveal: Reveal; t: number; next: KvizAnswer<Round, Reveal> }
  | { kind: 'slide'; t: number; next: Round }
  | { kind: 'over'; t: number; reveal: Reveal | null };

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
  let phase: Phase = { kind: 'loading' };
  let tick = 0;
  let destroyed = false;
  let lastAnswer: KvizAnswer<Round, Reveal | null> | null = null;
  let source = '';
  let won = false;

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
    phase = { kind: 'choose' };
  };

  const pick = (choice: 'a' | 'b'): void => {
    if (phase.kind !== 'choose' || !session || fault) return;
    phase = { kind: 'waiting', pick: choice };
    ctx.audio.play('click');
    void send(choice, false);
  };

  const send = async (choice: 'a' | 'b', repeat: boolean): Promise<void> => {
    if (!session || !round) return;
    const at = round.index;
    const result = repeat ? await client.retry(session.sessionId, choice, (r) => r.index === at) : await client.answer(session.sessionId, choice);
    if (destroyed) return;
    if (!result.ok) {
      fail(result.error, result.net, () => void send(choice, true));
      return;
    }
    const { data } = result, { reveal } = data;
    lastAnswer = data;
    if (reveal) {
      source = reveal.source;
      won = reveal.correct;
      phase = { kind: 'reveal', pick: choice, reveal, t: 0, next: { ...data, reveal } };
      return;
    }
    // Tip dorazil, jen se ztratilo jeho vyhodnocení: naváže se tam, kde je server.
    score = data.score;
    ctx.emit({ type: 'score', value: score });
    won = data.done && score >= round.total;
    if (data.done || !data.round) phase = { kind: 'over', t: 0, reveal: null };
    else { round = data.round; phase = { kind: 'choose' }; }
  };

  const finish = (): void => {
    if (!session || !lastAnswer) return;
    const share = shareText({
      title: manifest.title.cs,
      day: session.day,
      result: won ? `všech ${score} ✔` : `${score} v řadě`,
      slug: manifest.slug,
    });
    ctx.emit({
      type: won ? 'win' : 'gameover',
      score,
      durationMs: Math.round((tick * 1000) / 60),
      stats: { 'v řadě': score },
      shareText: share,
      submission: toSubmission(session, lastAnswer),
    });
  };

  const update = (): void => {
    tick++;
    stage.step();
    if (phase.kind === 'reveal') {
      phase.t++;
      if (phase.t < COUNT_TICKS && phase.t % 5 === 0) ctx.audio.play('tick', 0.9 + phase.t * 0.012);
      if (phase.t === COUNT_TICKS) {
        ctx.audio.play(phase.reveal.correct ? 'win' : 'lose');
        const card = phase.reveal.a > phase.reveal.b ? CARD_A : CARD_B;
        if (phase.reveal.correct) {
          stage.motion.play('serie', 0.45);
          for (const color of ['#FFE08A', '#8FF0B4']) stage.particles.emit({ x: card.x + card.w / 2, y: card.y + 180, count: 14, color, speed: 4, life: 38, size: 5, shape: 'jiskra', glow: true });
        } else stage.juice.shake(7, 0.35);
      }
      if (phase.t >= COUNT_TICKS + HOLD_TICKS) {
        score = phase.next.score;
        ctx.emit({ type: 'score', value: score });
        if (phase.next.done || !phase.next.round) {
          if (won) stage.celebrate();
          phase = { kind: 'over', t: 0, reveal: phase.reveal };
        } else {
          phase = { kind: 'slide', t: 0, next: phase.next.round };
        }
      }
    } else if (phase.kind === 'slide') {
      phase.t++;
      if (phase.t >= SLIDE_TICKS) {
        round = phase.next;
        phase = { kind: 'choose' };
      }
    } else if (phase.kind === 'over') {
      phase.t++;
      if (phase.t === 50) finish();
    }
  };

  // --- Vykreslení ---

  /** Obrys obydlí na kartě: věže města, u států zeměkoule. */
  const drawEmblem = (c: CanvasRenderingContext2D, x: number, y: number, key: string, tone: string): void => {
    let n = 7;
    for (const ch of key) n = (n * 31 + ch.charCodeAt(0)) >>> 0;
    c.fillStyle = withAlpha(tone, 0.2);
    if (round?.category === 'staty') {
      c.strokeStyle = withAlpha(tone, 0.24); c.lineWidth = 3;
      c.beginPath(); c.arc(x, y - 40, 62, 0, 7); c.stroke();
      for (const k of [0.35, 0.75]) { c.beginPath(); c.ellipse(x, y - 40, 62 * k, 62, 0, 0, 7); c.stroke(); c.beginPath(); c.ellipse(x, y - 40, 62, 62 * k, 0, 0, 7); c.stroke(); }
      return;
    }
    for (let i = 0; i < 7; i++) {
      const w = 20 + ((n >> i) % 9), h = 34 + ((n >> (i * 2)) % 74), px = x - 84 + i * 25;
      c.fillStyle = withAlpha(tone, 0.16 + (i % 3) * 0.05); c.fillRect(px, y - h, w, h);
      if ((n >> i) % 3 === 0) { c.beginPath(); c.moveTo(px - 2, y - h); c.lineTo(px + w / 2, y - h - 18); c.lineTo(px + w + 2, y - h); c.fill(); }
      c.fillStyle = withAlpha('#FFE9A8', 0.3); for (let q = 0; q < h - 14; q += 14) if (((n >> (q % 13)) + i) % 2) c.fillRect(px + 5, y - h + 8 + q, 4, 6);
    }
  };

  const drawCard = (rect: Rect, card: Card, valueText: string, state: CardState, dy = 0, alpha = 1): void => {
    const c = surface.ctx, key = rect === CARD_A ? 'a' : 'b', over = phase.kind === 'choose' && !fault && hit(rect, pointer.x, pointer.y);
    const lift = stage.motion.to(`karta${key}`, over ? (pointer.down ? 1 : 9) : state === 'picked' || state === 'right' ? 8 : 4, 16), y = rect.y + dy - (lift - 4) * 0.6;
    c.globalAlpha = alpha;
    const tone = key === 'a' ? '#5B8CFF' : '#F58A4B', border = state === 'right' ? paleta.uspech : state === 'wrong' ? paleta.chyba : state === 'picked' || over ? ctx.theme.accent : undefined;
    const at = { x: rect.x, y, w: rect.w, h: rect.h };
    drawPlate(c, at, shade(ctx.theme.surface, 0.06), { lift, glow: state === 'right' ? 1 : 0, ...(border ? { border } : {}) });
    c.save(); c.beginPath(); c.roundRect(at.x, y, at.w, at.h, 14); c.clip();
    drawEmblem(c, at.x + at.w - 100, y + at.h - 3, card.name, tone);
    c.fillStyle = tone; c.fillRect(at.x, y, 7, at.h);
    c.restore();
    const { font, lines, size } = fitFont(c, card.name, rect.w - 48, 2, [36, 32, 28, 24, 20], '800 {s}px Inter, system-ui, sans-serif');
    const lineH = size * 1.15, top = y + 70 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, i) => centerText(c, line, W / 2, top + i * lineH, font, ctx.theme.text));
    if (card.sub) centerText(c, card.sub, W / 2, y + 128, `500 16px ${FONT}`, ctx.theme.textMuted);
    centerText(c, valueText, W / 2, y + 180, `800 34px ${FONT}`, valueText === '?' ? ctx.theme.textMuted : state === 'wrong' ? '#FF9A9A' : '#4BE0A5');
    centerText(c, 'obyvatel', W / 2, y + 212, `500 14px ${FONT}`, ctx.theme.textMuted);
    if (state === 'right' || state === 'wrong') {
      c.fillStyle = state === 'right' ? paleta.uspech : paleta.chyba; c.beginPath(); c.arc(at.x + at.w - 26, y + 26, 15, 0, 7); c.fill();
      c.strokeStyle = '#FFFFFF'; c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath();
      if (state === 'right') { c.moveTo(at.x + at.w - 33, y + 27); c.lineTo(at.x + at.w - 28, y + 32); c.lineTo(at.x + at.w - 19, y + 20); }
      else { c.moveTo(at.x + at.w - 31, y + 21); c.lineTo(at.x + at.w - 21, y + 31); c.moveTo(at.x + at.w - 21, y + 21); c.lineTo(at.x + at.w - 31, y + 31); }
      c.stroke();
    }
    c.globalAlpha = 1;
  };

  const scene = (c: CanvasRenderingContext2D): void => {
    table(c, ctx.theme.background);
    if (phase.kind === 'loading' && !fault) drawWait(c, W / 2, H / 2 - 20, stage.time, ctx.theme);
    if (!round || !session) return;

    // Hlavička: otázka, série, kolo.
    centerText(c, round.question, W / 2, 34, `700 20px ${FONT}`, ctx.theme.text);
    const progress = session.mode === 'denni' ? `Dvojice ${Math.min(round.index + 1, round.total)} z ${round.total}` : 'Volná hra';
    c.font = `600 15px ${FONT}`;
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    c.fillText(progress, 24, 72);
    c.textAlign = 'right';
    c.fillStyle = paleta.zelena;
    c.save();
    const pop = 1 + ease.pulse(stage.motion.t('serie')) * 0.35;
    c.translate(W - 24, 72); c.scale(pop, pop); c.fillText(`Série ${score}`, 0, 0); c.restore();
    c.textAlign = 'left';
    // Série jako řada světýlek, po deseti se začíná znovu.
    for (let i = 0; i < 10; i++) { const on = i < (score > 0 && score % 10 === 0 ? 10 : score % 10); c.fillStyle = on ? '#FFC93C' : withAlpha(ctx.theme.text, 0.12); c.beginPath(); c.arc(W / 2 - 63 + i * 14, 72, on ? 4.5 : 3.5, 0, 7); c.fill(); }

    const valueOf = (card: Card): string => (card.value === undefined ? '?' : formatNumber(card.value));

    if (phase.kind === 'slide') {
      const t = easing.inOutQuad(clamp01(phase.t / SLIDE_TICKS));
      drawCard(CARD_A, round.a, valueOf(round.a), 'idle', -SHIFT * t, 1 - t);
      drawCard(CARD_B, { ...round.b, value: phase.next.a.value }, formatNumber(phase.next.a.value ?? 0), 'idle', -SHIFT * t);
      drawCard(CARD_B, phase.next.b, '?', 'idle', SHIFT * (1 - t) * 0.6, t);
    } else {
      let stateA: CardState = 'idle';
      let stateB: CardState = 'idle';
      let bText = '?';
      if (phase.kind === 'waiting') {
        if (phase.pick === 'a') stateA = 'picked'; else stateB = 'picked';
      }
      if (phase.kind === 'reveal' || phase.kind === 'over') {
        const reveal = phase.reveal;
        if (reveal) {
        const t = phase.kind === 'reveal' ? clamp01(phase.t / COUNT_TICKS) : 1;
        const shown = ctx.theme.reducedMotion ? reveal.b : reveal.b * easing.outCubic(t);
        bText = formatNumber(shown);
        if (t >= 1) {
          const winner = reveal.a > reveal.b ? 'a' : 'b';
          stateA = winner === 'a' ? 'right' : 'wrong';
          stateB = winner === 'b' ? 'right' : 'wrong';
        } else if (phase.kind === 'reveal') {
          if (phase.pick === 'a') stateA = 'picked'; else stateB = 'picked';
        }
        }
      }
      drawCard(CARD_A, round.a, valueOf(round.a), stateA);
      drawCard(CARD_B, round.b, bText, stateB);
    }

    // Kolečko mezi kartami.
    const midY = (CARD_A.y + CARD_A.h + CARD_B.y) / 2;
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.arc(W / 2 + 3, midY + 5, 25, 0, Math.PI * 2); c.fill();
    const ball = c.createRadialGradient(W / 2 - 8, midY - 9, 2, W / 2, midY, 25); ball.addColorStop(0, '#FFC08A'); ball.addColorStop(1, '#E0641A');
    c.fillStyle = ball; c.beginPath(); c.arc(W / 2, midY, 24, 0, Math.PI * 2); c.fill();
    if (phase.kind === 'waiting' && !fault && !ctx.theme.reducedMotion) { c.strokeStyle = '#FFFFFF'; c.lineWidth = 3; c.beginPath(); c.arc(W / 2, midY, 28, stage.time * 6, stage.time * 6 + 1.8); c.stroke(); }
    centerText(c, 'víc?', W / 2, midY + 1, `800 14px ${FONT}`, paleta.noc);

    // Pata: nápověda, poznámka k žebříčku, zdroj.
    const note = rankedNote(session);
    const hint = phase.kind === 'over'
      ? (won ? `Hotovo! Všech ${score} dvojic.` : `Konec. Série ${score}.`)
      : 'Klepni na kartu, která má víc obyvatel.';
    centerText(c, hint, W / 2, 656, `600 17px ${FONT}`, phase.kind === 'over' ? paleta.oranzova : ctx.theme.text);
    if (note) centerText(c, note, W / 2, 686, `500 13px ${FONT}`, ctx.theme.textMuted);
    if (source) centerText(c, `Zdroj: ${source}`, W / 2, 732, `400 11px ${FONT}`, withAlpha(ctx.theme.textMuted, 0.8));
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
    if (hit(CARD_A, p.x, p.y)) pick('a');
    else if (hit(CARD_B, p.x, p.y)) pick('b');
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
    if (fault) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); again(); }
      return;
    }
    if (['ArrowUp', '1', 'w', 'W'].includes(e.key)) {
      e.preventDefault();
      pick('a');
    } else if (['ArrowDown', '2', 's', 'S'].includes(e.key)) {
      e.preventDefault();
      pick('b');
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const loop = createLoop(
    {
      update,
      render(_alpha, dt) { stage.frame(surface, dt, draw); },
    },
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

export const module_: GameModule = { manifest, mount, renderAttract, controlHints };
