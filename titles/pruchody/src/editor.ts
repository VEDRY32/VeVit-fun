/**
 * Editor vlastních úrovní Průchodů (S6).
 *
 * Úroveň se sdílí jen odkazem (`?rezim=editor&uroven=…`) — nic se
 * neukládá na server, takže není co moderovat. Kdo odkaz otevře, úroveň
 * rovnou hraje a může si ji upravit. Rozpracovaná úroveň se drží
 * v lokálním úložišti hry.
 */

import {
  createLoop, createSurface, isTouchDevice, centerText, withAlpha, drawButton, hitRect,
  type CanvasButton, type GameContext, type GameInstance,
} from '@vevit-games/engine';
import {
  createPruchody, decodeLevel, encodeLevel, emptyLevel, solveSteps, validateLevel, TILE,
  type LevelSpec, type PruchodyGame, type SolveResult,
} from '@vevit-games/rules/pruchody';
import { drawWorld, placeByFinger } from './draw.js';

const VIEW_W = 640;
const VIEW_H = 288;
const HEADER = 48;
const DRAFT_KEY = 'editor-draft';

type Tool = '#' | 'x' | '^' | '.' | 'B' | 'C';

const TOOLS: { tool: Tool; label: string }[] = [
  { tool: '#', label: 'Zeď' },
  { tool: 'x', label: 'Kov' },
  { tool: '^', label: 'Ostny' },
  { tool: '.', label: 'Guma' },
  { tool: 'B', label: 'Kulička' },
  { tool: 'C', label: 'Cíl' },
];

const spec = (rows: string[], name = 'Vlastní úroveň'): LevelSpec => ({ name, hint: '', rows });

export function mountEditor(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;
  const theme = { text: ctx.theme.text, accent: ctx.theme.accent };

  // Odkaz má přednost před rozpracovanou úrovní.
  const linkCode = new URLSearchParams(window.location.search).get('uroven');
  const linked = linkCode ? decodeLevel(linkCode) : null;
  const draft = ctx.storage.get<string[] | null>(DRAFT_KEY, null);
  let rows: string[] = linked?.rows
    ?? (draft && validateLevel(spec(draft)).length === 0 ? draft : emptyLevel());

  const touch = isTouchDevice();
  /** Prst nemá pravé tlačítko, průchody proto pokládá střídavě. */
  let nextPortal: 0 | 1 = 0;

  let mode: 'edit' | 'test' = linked ? 'test' : 'edit';
  let tool: Tool = '#';
  let preview: PruchodyGame = createPruchody('editor', 0, [spec(rows)]);
  let play: PruchodyGame = createPruchody('editor', 0, [spec(rows)]);
  let painting = false;
  let message = linked
    ? `Úroveň z odkazu. Polož průchody a pusť kuličku ${touch ? 'tlačítkem Pustit' : 'mezerníkem'}.`
    : linkCode ? 'Odkaz je poškozený — začni vlastní úrovní.' : `Kresli ${touch ? 'prstem' : 'myší'}, pak úroveň ověř a sdílej odkazem.`;
  let messageTicks = 300;
  let solver: Generator<number, SolveResult> | null = null;
  let progress = 0;
  let solved: SolveResult | null = null;
  let ticks = 0;
  let winSounded = false;

  const say = (text: string): void => { message = text; messageTicks = 300; };

  const toolButtons = (): CanvasButton[] => TOOLS.map((t, i) => ({
    id: t.tool, label: t.label, x: 8 + i * 60, y: 9, w: 56, h: 30, active: t.tool === tool,
  }));
  const actionButtons = (): CanvasButton[] => mode === 'edit'
    ? [
      { id: 'zkusit', label: 'Zkusit', x: 380, y: 9, w: 76, h: 30 },
      { id: 'overit', label: solver ? `${Math.round(progress * 100)} %` : 'Ověřit', x: 462, y: 9, w: 76, h: 30 },
      { id: 'odkaz', label: 'Odkaz', x: 544, y: 9, w: 88, h: 30, active: solved?.kind === 'reseni' },
    ]
    : [
      { id: 'upravit', label: 'Upravit', x: 8, y: 9, w: 90, h: 30 },
      { id: 'znovu', label: 'Znovu', x: 104, y: 9, w: 80, h: 30 },
      ...(touch ? [{ id: 'pustit', label: 'Pustit', x: 446, y: 9, w: 90, h: 30, active: true }] : []),
      { id: 'odkaz', label: 'Odkaz', x: 544, y: 9, w: 88, h: 30 },
    ];

  const layout = (): { x: number; y: number; k: number } => {
    const g = mode === 'edit' ? preview : play;
    const w = g.state.width * TILE, h = g.state.height * TILE;
    const k = Math.min(1, (VIEW_W - 8) / w, (VIEW_H - HEADER - 4) / h);
    return { x: (VIEW_W - w * k) / 2, y: HEADER + (VIEW_H - HEADER - h * k) / 2, k };
  };

  const changed = (): void => {
    preview = createPruchody('editor', 0, [spec(rows)]);
    solver = null;
    solved = null;
    ctx.storage.set(DRAFT_KEY, rows);
  };

  const paint = (tx: number, ty: number): void => {
    if (ty < 0 || ty >= rows.length || tx < 0 || tx >= rows[0]!.length) return;
    const current = rows[ty]![tx];
    if (current === tool) return;
    // Kulička a cíl jsou jen jednou: neprepisují se, jen přesouvají.
    if ((current === 'B' || current === 'C') && tool !== 'B' && tool !== 'C') return;
    if (tool === 'B' || tool === 'C') {
      rows = rows.map((r) => r.replaceAll(tool, '.'));
      if (current === 'B' || current === 'C') return;
    }
    rows = rows.map((r, y) => (y === ty ? r.slice(0, tx) + tool + r.slice(tx + 1) : r));
    changed();
  };

  const startTest = (): void => {
    const problems = validateLevel(spec(rows));
    if (problems.length > 0) { say(problems[0]!); ctx.audio.play('error'); return; }
    play = createPruchody('editor', 0, [spec(rows)]);
    winSounded = false;
    nextPortal = 0;
    mode = 'test';
    say(touch
      ? 'Ťukni na zeď: nejdřív oranžový průchod, pak modrý. Potom Pustit.'
      : 'Levý klik oranžový průchod, pravý modrý, mezerník pustí kuličku.');
  };

  const shareLink = (): void => {
    const url = `${window.location.origin}${window.location.pathname}?rezim=editor&uroven=${encodeLevel(rows)}`;
    window.history.replaceState(window.history.state, '', url);
    const done = (): void => say('Odkaz je zkopírovaný — pošli ho, komu chceš.');
    const fallback = (): void => say('Odkaz je v adresním řádku prohlížeče.');
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, fallback);
    else fallback();
    ctx.audio.play('click');
  };

  const onButton = (id: string): void => {
    const asTool = TOOLS.find((t) => t.tool === id);
    if (asTool) { tool = asTool.tool; ctx.audio.play('click'); return; }
    if (id === 'zkusit') startTest();
    else if (id === 'upravit') { mode = 'edit'; changed(); say('Upravuješ úroveň.'); }
    else if (id === 'pustit') { if (!play.state.levelDone) { play.release(); ctx.audio.play('move'); } }
    else if (id === 'znovu') { nextPortal = 0; play = createPruchody('editor', 0, [spec(rows)]); winSounded = false; }
    else if (id === 'odkaz') shareLink();
    else if (id === 'overit' && !solver) {
      const problems = validateLevel(spec(rows));
      if (problems.length > 0) { say(problems[0]!); ctx.audio.play('error'); return; }
      solver = solveSteps(spec(rows), 24);
      progress = 0;
      say('Hledám řešení…');
    }
  };

  const toGrid = (e: PointerEvent): { tx: number; ty: number; wx: number; wy: number; local: { x: number; y: number } } => {
    const local = surface.toLogical(e.clientX, e.clientY);
    const { x, y, k } = layout();
    const wx = (local.x - x) / k, wy = (local.y - y) / k;
    return { tx: Math.floor(wx / TILE), ty: Math.floor(wy / TILE), wx, wy, local };
  };

  const onPointerDown = (e: PointerEvent): void => {
    const { tx, ty, wx, wy, local } = toGrid(e);
    if (local.y < HEADER) {
      const b = [...(mode === 'edit' ? toolButtons() : []), ...actionButtons()]
        .find((btn) => hitRect(local, btn.x, btn.y, btn.w, btn.h));
      if (b) onButton(b.id);
      return;
    }
    if (mode === 'edit') {
      painting = true;
      paint(tx, ty);
    } else if (!play.state.won) {
      const byFinger = e.pointerType === 'touch';
      const placed = byFinger
        ? placeByFinger(play, nextPortal, wx, wy)
        : play.place(e.button === 2 ? 1 : 0, wx, wy);
      if (placed && byFinger) nextPortal = nextPortal === 0 ? 1 : 0;
      ctx.audio.play(placed ? 'click' : 'error');
    }
  };
  const onPointerMove = (e: PointerEvent): void => {
    if (!painting || mode !== 'edit') return;
    const { tx, ty } = toGrid(e);
    paint(tx, ty);
  };
  const onPointerUp = (): void => { painting = false; };
  const onContextMenu = (e: Event): void => e.preventDefault();
  surface.canvas.addEventListener('pointerdown', onPointerDown);
  surface.canvas.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  surface.canvas.addEventListener('contextmenu', onContextMenu);

  const runSolver = (): void => {
    if (!solver) return;
    // Pevná várka dvojic na snímek — bez měření času, ať je běh stejný všude.
    {
      const r = solver.next();
      if (!r.done) { progress = r.value; return; }
      solver = null;
      solved = r.value;
      if (solved.kind === 'reseni') {
        preview.place(0, ...solved.a);
        preview.place(1, ...solved.b);
        say('Řešitelná! Ukazuju jedno řešení. Teď ji můžeš sdílet odkazem.');
        ctx.audio.play('win');
      } else if (solved.kind === 'bez-pruchodu') {
        say('Kulička dojede do cíle i bez průchodů — přidej překážku.');
        ctx.audio.play('error');
      } else {
        say('Řešení jsem nenašel. Zkus cíl přiblížit nebo přidat zeď.');
        ctx.audio.play('error');
      }
      return;
    }
  };

  const draw = (): void => {
    const c = surface.ctx;
    c.fillStyle = ctx.theme.background;
    c.fillRect(0, 0, VIEW_W, VIEW_H);

    if (mode === 'edit') for (const b of toolButtons()) drawButton(c, b, theme);
    else {
      c.font = '500 13px Inter, system-ui, sans-serif';
      c.textAlign = 'left';
      c.textBaseline = 'middle';
      c.fillStyle = ctx.theme.textMuted;
      c.fillText(`${linked ? 'Úroveň z odkazu' : 'Zkouška'} · pokusů ${play.state.attempts}`, 196, 24);
    }
    for (const b of actionButtons()) drawButton(c, b, theme);

    const g = mode === 'edit' ? preview : play;
    const { x, y, k } = layout();
    c.save();
    c.translate(x, y);
    c.scale(k, k);
    drawWorld(c, g, ticks, ctx.theme.accent);
    if (mode === 'edit') {
      // Mřížka, ať je vidět, kam se kreslí.
      c.strokeStyle = withAlpha(ctx.theme.text, 0.06);
      c.lineWidth = 1;
      for (let tx = 0; tx <= g.state.width; tx++) {
        c.beginPath(); c.moveTo(tx * TILE, 0); c.lineTo(tx * TILE, g.state.height * TILE); c.stroke();
      }
      for (let ty = 0; ty <= g.state.height; ty++) {
        c.beginPath(); c.moveTo(0, ty * TILE); c.lineTo(g.state.width * TILE, ty * TILE); c.stroke();
      }
    }
    c.restore();

    if (mode === 'test' && play.state.levelDone) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.84);
      c.fillRect(0, HEADER, VIEW_W, VIEW_H - HEADER);
      centerText(c, 'Kulička v cíli!', VIEW_W / 2, VIEW_H / 2 + 6, '600 24px Inter, system-ui, sans-serif', ctx.theme.accent);
    }

    if (messageTicks > 0) {
      c.font = '500 13px Inter, system-ui, sans-serif';
      const w = Math.min(VIEW_W - 24, c.measureText(message).width + 28);
      c.globalAlpha = Math.min(1, messageTicks / 30);
      c.fillStyle = withAlpha(ctx.theme.background, 0.9);
      c.beginPath();
      c.roundRect((VIEW_W - w) / 2, VIEW_H - 34, w, 26, 13);
      c.fill();
      centerText(c, message, VIEW_W / 2, VIEW_H - 21, '500 13px Inter, system-ui, sans-serif', ctx.theme.text);
      c.globalAlpha = 1;
    }
  };

  const loop = createLoop(
    {
      update() {
        input.sample();
        ticks++;
        if (messageTicks > 0) messageTicks--;
        runSolver();
        if (mode === 'test') {
          if (input.pressed('a') && !play.state.levelDone) { play.release(); ctx.audio.play('move'); }
          if (input.pressed('b')) play.reset();
          // Hra s jedinou úrovní po dohrání „vyhraje"; tady jen zůstane stát.
          if (!play.state.won) play.step();
          if (play.state.levelDone && !winSounded) { winSounded = true; ctx.audio.play('win'); }
        }
      },
      render() {
        surface.begin();
        draw();
      },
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
      window.removeEventListener('pointerup', onPointerUp);
      surface.canvas.removeEventListener('contextmenu', onContextMenu);
      surface.destroy();
    },
  };
}
