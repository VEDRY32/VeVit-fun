/**
 * Emojiflix.
 *
 * Hádanka je pár emoji; hráč píše název. Psaní jde přes skutečné
 * `<input>` nad plátnem, jinak by se na mobilu neukázala klávesnice.
 * Nabídka názvů (včetně návnad) přichází se zadáním ze serveru; správnou
 * odpověď server neposílá, dokud kolo neskončí (D-024).
 */

import {
  centerText, createLoop, createStage, createSurface, ease, isEditableTarget, paleta, shade, withAlpha,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { foldText, shareText } from '@vevit-games/rules/kviz';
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
const LIGHT = '#F43F5E';
const CARD: Rect = { x: 24, y: 84, w: 432, h: 150 };
const INPUT: Rect = { x: 24, y: 452, w: 316, h: 50 };
const SEND: Rect = { x: 348, y: 452, w: 108, h: 50 };
const SUGGEST_TOP = 512;
const SUGGEST_H = 40;
const SUGGEST_MAX = 5;
const NEXT_BUTTON: Rect = { x: W / 2 - 110, y: 560, w: 220, h: 56 };

interface Hint { label: string; value: string }
interface Round {
  index: number;
  total: number;
  emoji: string;
  kind: string;
  attempt: number;
  maxAttempts: number;
  wrong: string[];
  hints: Hint[];
  titles: string[];
}
interface Answer { title: string; year: number; creator: string; kind: string }
interface Reveal { correct: boolean; roundOver: boolean; attempt: number; points?: number; answer?: Answer }
interface Summary { attempts: number[]; max: number }

export const controlHints = [
  { action: 'pointer', label: 'Psaní názvu', keys: 'klávesnice' },
  { action: 'start', label: 'Tipnout / další', keys: 'Enter' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'do políčka a piš název' },
];

const KIND_LABEL: Record<string, string> = { film: 'Film', 'seriál': 'Seriál', kniha: 'Kniha' };

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas, sets = ['🚢🧊💔', '🦖🏝️🧬', '🐋⚓🦵', '👦🌹🦊'];
  c.fillStyle = '#0B0A10'; c.fillRect(0, 0, width, height);
  // Kužel promítačky a filmový pás, který popojíždí po políčkách.
  const beam = c.createLinearGradient(0, 0, 0, height); beam.addColorStop(0, 'rgba(255,190,200,0.35)'); beam.addColorStop(1, 'rgba(255,190,200,0.02)');
  c.fillStyle = beam; c.beginPath(); c.moveTo(width * 0.46, 0); c.lineTo(width * 0.54, 0); c.lineTo(width * 0.95, height); c.lineTo(width * 0.05, height); c.fill();
  const w = width * 0.62, h = height * 0.5, y = height * 0.2, at = t / 1.8, k = ease.inOut(Math.min(1, (at % 1) * 3)), base = Math.floor(at);
  c.fillStyle = '#17161F'; c.fillRect(0, y, width, h);
  c.fillStyle = '#05060A'; const holes = width / 22, move = ((base + k) * w) % (width / 11);
  for (let i = -1; i < 13; i++) for (const q of [y + h * 0.04, y + h * 0.88]) c.fillRect(i * (width / 11) - move + holes, q, holes, h * 0.08);
  for (let i = -1; i <= 2; i++) {
    const x = width / 2 + (i - k) * w + w * 0, g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#6B3346'); g.addColorStop(1, '#2C2030');
    c.fillStyle = g; c.fillRect(x - w * 0.47, y + h * 0.17, w * 0.94, h * 0.66);
    centerText(c, sets[(((base + i) % 4) + 4) % 4]!, x, y + h * 0.5, `${Math.round(h * 0.42)}px ${FONT}`, paleta.text);
  }
  centerText(c, 'Co je to?', width / 2, height * 0.85, `800 ${Math.round(height * 0.09)}px ${FONT}`, '#FF8FA8');
}

type Phase =
  | { kind: 'loading' }
  | { kind: 'play' }
  | { kind: 'sending' }
  | { kind: 'reveal'; reveal: Reveal; next: KvizAnswer<Round, Reveal> }
  | { kind: 'over' };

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

  if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
  const input = document.createElement('input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.enterKeyHint = 'send';
  input.placeholder = 'Napiš název…';
  input.setAttribute('aria-label', 'Tvůj tip');
  Object.assign(input.style, {
    position: 'absolute', boxSizing: 'border-box', border: '2px solid transparent', borderRadius: '10px',
    outline: 'none', padding: '0 12px', background: ctx.theme.surface, color: ctx.theme.text,
    fontFamily: FONT, fontWeight: '600', display: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  el.appendChild(input);

  let session: KvizStart<Round> | null = null;
  let round: Round | null = null;
  let score = 0;
  let phase: Phase = { kind: 'loading' };
  let message = '';
  let suggestions: string[] = [];
  let attempts: number[] = [];
  let lastAnswer: KvizAnswer<Round, Reveal | null> | null = null;
  let tick = 0;
  let destroyed = false;
  let layoutKey = '';

  /** Postaví `<input>` přesně na jeho místo v logických souřadnicích. */
  const placeInput = (): void => {
    const visible = (phase.kind === 'play' || phase.kind === 'sending') && !fault;
    const rect = surface.canvas.getBoundingClientRect();
    const box = el.getBoundingClientRect();
    const s = surface.scale;
    const ox = rect.left - box.left + (rect.width - W * s) / 2;
    const oy = rect.top - box.top + (rect.height - H * s) / 2;
    const key = `${visible}:${ox}:${oy}:${s}`;
    if (key === layoutKey) return;
    layoutKey = key;
    input.style.display = visible ? 'block' : 'none';
    input.style.left = `${ox + INPUT.x * s}px`;
    input.style.top = `${oy + INPUT.y * s}px`;
    input.style.width = `${INPUT.w * s}px`;
    input.style.height = `${INPUT.h * s}px`;
    // Pod 16 px iOS při psaní přiblíží celou stránku.
    input.style.fontSize = `${Math.max(16, 16 * s)}px`;
  };

  const refreshSuggestions = (): void => {
    const q = foldText(input.value);
    if (!round || q.length < 2) {
      suggestions = [];
      return;
    }
    const tried = new Set(round.wrong.map(foldText));
    const scored = round.titles
      .map((title) => ({ title, f: foldText(title) }))
      .filter(({ f }) => f.includes(q) && !tried.has(f))
      .sort((a, b) => Number(!a.f.startsWith(q)) - Number(!b.f.startsWith(q)));
    suggestions = scored.slice(0, SUGGEST_MAX).map((s) => s.title);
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
    score = 0;
    attempts = [];
    input.value = '';
    suggestions = [];
    stage.motion.play('karta', 0.45);
    phase = { kind: 'play' };
  };

  const submit = (): void => {
    if (phase.kind !== 'play' || !session || fault) return;
    const guess = input.value.trim();
    if (!foldText(guess)) {
      message = 'Napiš název.';
      ctx.audio.play('error');
      return;
    }
    phase = { kind: 'sending' };
    void send(guess, false);
  };

  const send = async (guess: string, repeat: boolean): Promise<void> => {
    if (!session || !round) return;
    const at = round;
    const result = repeat
      ? await client.retry(session.sessionId, guess, (r) => r.index === at.index && r.attempt === at.attempt)
      : await client.answer(session.sessionId, guess);
    if (destroyed) return;
    if (!result.ok) {
      phase = { kind: 'play' };
      // Napsaný tip zůstává v políčku, po obnovení spojení se jen pošle znovu.
      if (result.net) { phase = { kind: 'sending' }; input.blur(); fail(result.error, true, () => void send(guess, true)); }
      else { message = result.error; ctx.audio.play('error'); }
      return;
    }
    const { data } = result, { reveal } = data;
    lastAnswer = data;
    score = data.score;
    ctx.emit({ type: 'score', value: score });
    input.value = '';
    suggestions = [];
    message = '';
    if (reveal ? !reveal.roundOver : data.round?.index === at.index) {
      round = data.round;
      message = 'Vedle. Přibyla nápověda.';
      ctx.audio.play('lose');
      stage.motion.play('vedle', 0.4);
      stage.motion.play('napoveda', 0.4);
      phase = { kind: 'play' };
      input.focus();
      return;
    }
    if (!reveal) {
      // Kolo na serveru skončilo, ztratilo se jen jeho vyhodnocení.
      attempts.push(0);
      if (data.done || !data.round) { phase = { kind: 'over' }; finish(); return; }
      round = data.round;
      stage.motion.play('karta', 0.45);
      phase = { kind: 'play' };
      return;
    }
    attempts.push(reveal.correct ? reveal.attempt : 0);
    ctx.audio.play(reveal.correct ? 'win' : 'lose');
    input.blur();
    stage.motion.play('odhaleni', 0.5);
    if (reveal.correct) for (const color of ['#FFE08A', '#FF8FA8', '#8FF0B4']) stage.particles.emit({ x: W / 2, y: CARD.y + CARD.h / 2, count: 14, color, speed: 5, life: 46, size: 5, shape: 'jiskra', glow: true });
    else stage.juice.shake(4, 0.25);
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
    stage.motion.play('karta', 0.45);
    ctx.audio.play('slide');
    phase = { kind: 'play' };
  };

  const finish = (): void => {
    if (!session || !lastAnswer) return;
    const summary = lastAnswer.summary as Summary | undefined;
    const max = summary?.max ?? attempts.length * 5;
    const squares = attempts
      .map((a) => (a > 0 ? `${'⬛'.repeat(a - 1)}🟩` : '⬛'.repeat(5)))
      .join(' ');
    ctx.emit({
      type: score > 0 ? 'win' : 'gameover',
      score,
      durationMs: Math.round((tick * 1000) / 60),
      stats: { body: score },
      shareText: shareText({ title: manifest.title.cs, day: session.day, result: `${score}/${max}`, squares, slug: manifest.slug }),
      submission: toSubmission(session, lastAnswer),
    });
  };

  const update = (): void => {
    tick++;
    stage.step();
  };

  // --- Vykreslení ---

  const drawButton = (rect: Rect, label: string, primary: boolean, enabled = true): void => drawPush(surface.ctx, rect, label, look(primary, enabled));

  /** Filmové políčko s perforací, na kterém emoji leží. */
  const drawFilm = (c: CanvasRenderingContext2D, r: Rect): void => {
    drawPlate(c, r, '#1B1D27', { lift: 7, radius: 12 });
    const g = c.createRadialGradient(r.x + r.w / 2, r.y + 20, 10, r.x + r.w / 2, r.y + r.h / 2, r.w * 0.6); g.addColorStop(0, '#5A3040'); g.addColorStop(1, '#22202C');
    c.fillStyle = g; c.fillRect(r.x + 10, r.y + 20, r.w - 20, r.h - 40);
    c.fillStyle = '#05060A'; for (let x = r.x + 14; x < r.x + r.w - 16; x += 24) for (const y of [r.y + 6, r.y + r.h - 15]) { c.beginPath(); c.roundRect(x, y, 13, 9, 2); c.fill(); }
  };

  const suggestRect = (i: number): Rect => ({ x: INPUT.x, y: SUGGEST_TOP + i * SUGGEST_H, w: INPUT.w, h: SUGGEST_H - 4 });

  const scene = (c: CanvasRenderingContext2D): void => {
    table(c, ctx.theme.background);
    if (phase.kind === 'loading' && !fault) drawWait(c, W / 2, H / 2 - 20, stage.time, ctx.theme);
    if (!round || !session) return;

    centerText(c, 'Uhodni film, seriál nebo knihu', W / 2, 30, `700 20px ${FONT}`, ctx.theme.text);
    c.font = `600 15px ${FONT}`;
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ctx.theme.textMuted;
    const label = session.day === null ? `Kolo ${Math.min(round.index + 1, round.total)} z ${round.total}` : `Emojiflix #${session.day}`;
    c.fillText(label, 24, 62);
    c.textAlign = 'right';
    c.fillStyle = paleta.zelena;
    c.fillText(formatPoints(score), W - 24, 62);
    c.textAlign = 'left';

    // Karta s emoji: přijede ze strany, po omylu se zatřese.
    const slide = 1 - ease.out(stage.motion.t('karta')), wrong = stage.motion.running('vedle') ? Math.sin(stage.motion.t('vedle') * 30) * 8 * (1 - stage.motion.t('vedle')) : 0;
    c.save(); c.translate(slide * W + wrong, 0); c.rotate(slide * 0.05);
    drawFilm(c, CARD);
    const emoji = fitFont(c, round.emoji, CARD.w - 48, 1, [64, 56, 48, 40], '{s}px Inter, system-ui, sans-serif');
    c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = 12; c.shadowOffsetY = 7;
    c.font = emoji.font; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = ctx.theme.text; c.fillText(emoji.lines[0] ?? round.emoji, W / 2, CARD.y + CARD.h / 2 - 8);
    c.shadowColor = 'transparent';
    centerText(c, KIND_LABEL[round.kind] ?? round.kind, W / 2, CARD.y + CARD.h - 32, `700 14px ${FONT}`, '#F6C9D2');
    c.restore();

    if (phase.kind === 'reveal' || phase.kind === 'over') {
      const reveal = phase.kind === 'reveal' ? phase.reveal : lastAnswer?.reveal;
      const answer = reveal?.answer;
      if (reveal && answer) {
        const k = ease.back(stage.motion.t('odhaleni'));
        drawPlate(c, { x: 24, y: 256, w: W - 48, h: 262 }, ctx.theme.surface, { lift: 6, border: reveal.correct ? paleta.uspech : '#6B7280', glow: reveal.correct ? 0.9 : 0 });
        c.save(); c.translate(W / 2, 290); c.scale(k, k); c.translate(-W / 2, -290);
        centerText(c, reveal.correct ? 'Správně!' : 'Tentokrát ne.', W / 2, 290, `800 26px ${FONT}`, reveal.correct ? '#4BE0A5' : ctx.theme.text);
        c.restore();
        const title = fitFont(c, answer.title, W - 48, 2, [26, 22, 20, 18]);
        title.lines.forEach((line, i) => centerText(c, line, W / 2, 340 + i * (title.size + 6), title.font, ctx.theme.text));
        const y = 340 + title.lines.length * (title.size + 6) + 6;
        centerText(c, `${answer.year} · ${answer.creator}`, W / 2, y, `500 16px ${FONT}`, ctx.theme.textMuted);
        centerText(c, `+${formatPoints(reveal.points ?? 0)}`, W / 2, y + 36, `700 18px ${FONT}`, paleta.zelena);
      }
      if (phase.kind === 'reveal') drawButton(NEXT_BUTTON, phase.next.done ? 'Výsledek' : 'Další hádanka', true);
    } else {
      // Nápovědy.
      round.hints.forEach((hint, i) => {
        const y = 262 + i * 32, k = i === round!.hints.length - 1 ? ease.out(stage.motion.t('napoveda')) : 1;
        c.save(); c.globalAlpha = k; c.translate((1 - k) * -30, 0);
        c.fillStyle = i === round!.hints.length - 1 ? 'rgba(255,201,60,0.14)' : 'rgba(255,255,255,0.05)'; c.beginPath(); c.roundRect(24, y - 14, W - 48, 28, 8); c.fill();
        c.font = `600 16px ${FONT}`;
        c.textAlign = 'left';
        c.fillStyle = ctx.theme.textMuted;
        c.fillText(`${hint.label}:`, 32, y);
        const value = fitFont(c, hint.value, W - 144, 1, [17, 15, 14, 13]);
        c.font = value.font;
        c.fillStyle = ctx.theme.text;
        c.fillText(value.lines[0] ?? '', 120, y);
        c.restore();
      });
      if (round.hints.length === 0) {
        centerText(c, 'Po každém omylu přibude nápověda.', W / 2, 290, `500 15px ${FONT}`, ctx.theme.textMuted);
      }

      // Pokusy.
      const dotsY = 404;
      for (let i = 0; i < round.maxAttempts; i++) {
        const used = i < round.wrong.length;
        c.fillStyle = used ? paleta.oranzova : i === round.wrong.length ? ctx.theme.text : withAlpha(ctx.theme.text, 0.15);
        c.beginPath();
        c.arc(W / 2 - 2 * 22 + i * 22, dotsY, 7, 0, Math.PI * 2);
        c.fill();
      }
      if (message) centerText(c, message, W / 2, 432, `600 15px ${FONT}`, paleta.oranzova);

      c.fillStyle = 'rgba(0,0,0,0.4)'; c.beginPath(); c.roundRect(INPUT.x + 2, INPUT.y + 4, INPUT.w, INPUT.h, 11); c.fill();
      drawButton(SEND, phase.kind === 'sending' ? '…' : 'Tipnout', true, phase.kind === 'play');
      suggestions.forEach((title, i) => {
        const r = suggestRect(i);
        c.fillStyle = hit(r, pointer.x, pointer.y) ? shade(ctx.theme.surface, 0.25) : shade(ctx.theme.surface, 0.1);
        c.beginPath(); c.roundRect(r.x, r.y, r.w, r.h, 8);
        c.fill();
        const fit = fitFont(c, title, r.w - 24, 1, [16, 14, 13], '600 {s}px Inter, system-ui, sans-serif');
        c.font = fit.font;
        c.textAlign = 'left';
        c.fillStyle = ctx.theme.text;
        c.fillText(fit.lines[0] ?? title, r.x + 12, r.y + r.h / 2 + 1);
      });
    }

    const note = rankedNote(session);
    if (note && phase.kind !== 'play') centerText(c, note, W / 2, 740, `500 13px ${FONT}`, ctx.theme.textMuted);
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
    if (phase.kind === 'reveal') {
      if (hit(NEXT_BUTTON, p.x, p.y)) advance();
      return;
    }
    if (phase.kind !== 'play') return;
    if (hit(SEND, p.x, p.y)) return submit();
    const index = suggestions.findIndex((_, i) => hit(suggestRect(i), p.x, p.y));
    if (index >= 0) {
      input.value = suggestions[index]!;
      suggestions = [];
      input.focus();
    }
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const onInput = (): void => {
    message = '';
    refreshSuggestions();
  };
  const onInputKey = (e: KeyboardEvent): void => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  };
  input.addEventListener('input', onInput);
  input.addEventListener('keydown', onInputKey);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return;
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (fault) again();
    else if (phase.kind === 'reveal') advance();
    else if (phase.kind === 'play') input.focus();
  };
  window.addEventListener('keydown', onKeyDown);

  const loop = createLoop(
    { update, render(_alpha, dt) { stage.frame(surface, dt, draw); placeInput(); } },
    { onAutoPause: () => ctx.emit({ type: 'paused' }) },
  );
  loop.start();
  void begin();
  ctx.emit({ type: 'ready' });
  ctx.emit({ type: 'started' });

  return {
    pause() {
      loop.pause();
      // Pauza kryje plátno překryvem portálu; pole by koukalo skrz.
      input.style.display = 'none';
      layoutKey = '';
    },
    resume: () => loop.resume(),
    destroy() {
      destroyed = true;
      loop.stop();
      pointer.destroy();
      window.removeEventListener('keydown', onKeyDown);
      input.removeEventListener('input', onInput);
      input.removeEventListener('keydown', onInputKey);
      input.remove();
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
