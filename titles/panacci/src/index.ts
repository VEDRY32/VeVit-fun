/** Panáčci — malá strategie na jedné linii. */

import {
  herniPaleta,
  createLoop, createSurface, createStage, between, createReplayRecorder, centerText, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createPanacci, arrowHeight, UNITS, BUYABLE, LANE_LENGTH,
  type PanacciGame, type Unit, type UnitKind, type Difficulty,
} from '@vevit-games/rules/panacci';
import { manifest } from './manifest.js';

import {
  BAR_Y, GROUND_Y, UNIT_COLOR, VIEW_H, VIEW_W, drawArrow, drawCard, drawCastle, drawField, drawUnit, rowY,
} from './render.js';

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['Digit1'],
  up: ['Digit2'],
  right: ['Digit3'],
  down: ['Digit4'],
};

export const controlHints = [
  { action: 'pointer', label: 'Nákup jednotek', keys: 'klik / tap' },
  { action: 'left', label: 'Kopáč, mečník, lučištník, obrněnec', keys: '1 2 3 4' },
];

export const touchControls: TouchControls = {
  left: [
    { action: 'left', label: 'Kopáč', icon: '⛏' },
    { action: 'up', label: 'Mečník', icon: '⚔' },
  ],
  right: [
    { action: 'right', label: 'Lučištník', icon: '🏹' },
    { action: 'down', label: 'Obrněnec', icon: '🛡' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na jednotku = koupit' },
];

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  // Záběr na střed bojiště, ať jsou panáčci i na malé dlaždici vidět.
  const scale = Math.max(width / 560, height / 300);
  c.save();
  c.scale(scale, scale);
  c.translate(-(VIEW_W - width / scale) / 2, height / scale - 300);
  drawField(c, Math.floor(t / 9) * 5400, t);
  const cycle = t % 6;
  const march = Math.min(1, cycle / 2.2) * 130;
  const fight = cycle > 2.2;
  const strike = (offset: number): number => (fight ? Math.max(0, 10 - ((t * 60 + offset) % 42)) : 0);
  const cast = (['mecnik', 'obrnenec', 'mecnik', 'lucistnik', 'lucistnik'] as const).flatMap((kind, i) => [
    { kind, side: 'hrac' as const, x: 296 - i * 30 + march, row: i % 3, n: i },
    { kind, side: 'souper' as const, x: 604 + i * 30 - march, row: i % 3, n: i + 7 },
  ]).sort((a, b) => a.row - b.row);
  for (const u of cast) drawUnit(c, { ...u, hp: 1, maxHp: 1, striking: u.kind === 'lucistnik' ? 0 : strike(u.n * 13), cooldown: 40 - ((t * 60 + u.n * 9) % 40) }, u.x, t, !fight);
  if (fight) for (let i = 0; i < 4; i++) {
    const p = (t * 1.1 + i / 4) % 1;
    const dir = i % 2 ? -1 : 1;
    drawArrow(c, 450 - dir * 120 + dir * p * 170, GROUND_Y - 20 - Math.sin(p * Math.PI) * 46, dir > 0 ? -0.9 + p * 1.8 : Math.PI + 0.9 - p * 1.8);
  }
  c.restore();
}

/** Na koho je která jednotka dobrá. */
const NOTES: Record<UnitKind, string> = {
  kopac: 'zvedá příjem',
  mecnik: 'silný na lučištníky',
  lucistnik: 'střílí zdálky',
  obrnenec: 'odolný proti šípům',
};

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;

  const difficulty = (['snadna', 'stredni', 'tezka'].includes(ctx.mode)
    ? ctx.mode
    : 'stredni') as Difficulty;
  const game: PanacciGame = createPanacci(ctx.seed, difficulty);
  const recorder = createReplayRecorder({
    gameSlug: manifest.slug, mode: ctx.mode, seed: ctx.seed,
    rulesVersion: manifest.rulesVersion, clientVersion: __APP_VERSION__,
  });
  let finished = false;
  let lastScore = 0;
  let lastUnits = 0;

  const finish = (): void => {
    if (finished) return;
    finished = true;
    const won = game.state.won;
    ctx.audio.play(won ? 'win' : 'lose');
    if (won) stage.celebrate();
    const durationMs = game.state.tick * (1000 / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      replay: recorder.finish(),
      stats: { zaklandna: Math.round(game.state.baseHp) },
    });
    ctx.emit({
      type: won ? 'win' : 'gameover', score: game.state.score, durationMs,
      stats: { zaklandna: Math.round(game.state.baseHp) },
    });
  };

  /** Tlačítka nákupu pod linií. */
  const buttons = (): { kind: UnitKind; x: number; y: number; w: number; h: number }[] => {
    const w = 200;
    const gap = 14;
    const total = w * BUYABLE.length + gap * (BUYABLE.length - 1);
    return BUYABLE.map((kind, i) => ({
      kind,
      x: (VIEW_W - total) / 2 + i * (w + gap),
      y: BAR_Y,
      w, h: 62,
    }));
  };

  const stage = createStage(ctx, VIEW_W, VIEW_H);
  let before = new Map<Unit, number>();
  const marks = new WeakMap<Unit, number>();
  let marked = 0;
  /** Šípy zapíchnuté v zemi a padlí, kteří ještě mizí. */
  let stuck: { x: number; y: number; dir: number; age: number }[] = [];
  let fallen: { unit: Unit; age: number }[] = [];
  let bought = -1;

  const draw = (c: CanvasRenderingContext2D, alpha: number): void => {
    const s = game.state;
    const time = ctx.theme.reducedMotion ? 0 : stage.time;
    const m = stage.motion;
    drawField(c, s.tick, time);
    drawCastle(c, 56, s.baseHp, '#3B82F6', 1, time, m.running('hrad0') ? 1 - m.t('hrad0') : 0);
    drawCastle(c, LANE_LENGTH - 56, s.enemyBaseHp, '#E5484D', -1, time, m.running('hrad1') ? 1 - m.t('hrad1') : 0);

    for (const q of stuck) drawArrow(c, q.x, q.y - 3, q.dir > 0 ? 0.9 : Math.PI - 0.9, Math.min(1, (260 - q.age) / 60));
    for (const q of fallen) {
      const k = Math.min(1, q.age / 14);
      c.save();
      c.globalAlpha = Math.min(1, (70 - q.age) / 25);
      c.translate(q.unit.x, rowY(q.unit.row));
      c.rotate((q.unit.side === 'hrac' ? -1 : 1) * k * k * Math.PI / 2);
      c.translate(-q.unit.x, -rowY(q.unit.row));
      drawUnit(c, { ...q.unit, hp: 1, maxHp: 1, striking: 0 }, q.unit.x, 0, false);
      c.restore();
    }
    const miners = { hrac: 0, souper: 0 };
    for (const unit of [...s.units].sort((a, b) => (a.row ?? 0) - (b.row ?? 0))) {
      const was = before.get(unit) ?? unit.x;
      // Kopáči stojí u hradu vedle sebe, ne na sobě.
      const shift = unit.kind === 'kopac' ? (unit.side === 'hrac' ? 1 : -1) * (54 + miners[unit.side]++ * 19) : 0;
      const id = marks.get(unit) ?? -1;
      drawUnit(c, unit, between(was, unit.x, alpha, 20) + shift, time, Math.abs(was - unit.x) > 0.01, m.running(`rana${id}`) ? 1 - m.t(`rana${id}`) : 0);
    }
    for (const a of s.arrows) {
      const at = (age: number): [number, number] => [a.from + ((a.to - a.from) * age) / a.life, rowY(a.row) - arrowHeight({ ...a, age })];
      const age = Math.max(0, a.age - 1 + alpha);
      const [x, y] = at(age);
      const [nx, ny] = at(age + 1);
      drawArrow(c, x, y, Math.atan2(ny - y, nx - x));
    }
    stage.particles.render(c, alpha);

    // Spodní lišta.
    c.fillStyle = 'rgba(9,12,22,0.62)';
    c.fillRect(0, BAR_Y - 8, VIEW_W, VIEW_H);
    c.fillStyle = 'rgba(9,12,22,0.5)';
    c.beginPath(); c.roundRect(8, 8, 170, 50, 10); c.roundRect(VIEW_W - 108, 8, 100, 34, 10); c.fill();
    // HUD
    c.font = '600 20px Inter, system-ui, sans-serif';
    c.textAlign = 'left';
    c.textBaseline = 'top';
    c.fillStyle = herniPaleta.zluta;
    c.fillText(`${Math.floor(s.gold)} zlata`, 16, 14);
    c.font = '500 13px Inter, system-ui, sans-serif';
    c.fillStyle = ctx.theme.textMuted;
    c.fillStyle = 'rgba(255,255,255,0.75)';
    c.fillText(`Příjem ${(game.income('hrac') * 60).toFixed(1)}/s`, 16, 38);

    c.textAlign = 'right';
    c.font = '600 20px Inter, system-ui, sans-serif';
    c.fillStyle = ctx.theme.text;
    c.fillText(String(s.score), VIEW_W - 16, 14);

    // Nákupní karty
    buttons().forEach((button, i) => {
      const stats = UNITS[button.kind];
      const press = bought === i && m.running('nakup') ? Math.sin(m.t('nakup') * Math.PI) * 3 : 0;
      drawCard(c, { ...button, y: button.y + press }, `${i + 1}. ${stats.label}`, stats.cost, NOTES[button.kind], s.gold, time);
    });

    if (s.won || s.over) {
      c.fillStyle = withAlpha(ctx.theme.background, 0.7);
      c.fillRect(0, 0, VIEW_W, VIEW_H);
      centerText(c, s.won ? 'Základna soupeře padla!' : 'Tvoje základna padla',
        VIEW_W / 2, VIEW_H / 2 - 10, '600 28px Inter, system-ui, sans-serif',
        s.won ? herniPaleta.zelena : herniPaleta.cervena);
      centerText(c, `${s.score} bodů`, VIEW_W / 2, VIEW_H / 2 + 24,
        '500 16px Inter, system-ui, sans-serif', ctx.theme.textMuted);
    }
  };

  const buy = (kind: UnitKind): void => {
    const ok = game.buy(kind);
    ctx.audio.play(ok ? 'coin' : 'error');
    if (!ok) return;
    bought = BUYABLE.indexOf(kind);
    stage.motion.play('nakup', 0.2);
    stage.particles.emit({ x: 60, y: GROUND_Y + 20, count: 10, color: UNIT_COLOR[kind], speed: 1.8, life: 24, size: 5, gravity: 0, shape: 'kruh' });
  };

  const onPointerUp = (e: PointerEvent): void => {
    if (game.state.over || game.state.won) return;
    const local = surface.toLogical(e.clientX, e.clientY);
    for (const button of buttons()) {
      if (local.x < button.x || local.x > button.x + button.w) continue;
      if (local.y < button.y || local.y > button.y + button.h) continue;
      buy(button.kind);
      return;
    }
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();
        const mask = input.snapshot();
        recorder.record(mask);

        // Číslice 1–4 kupují stejně jako tlačítka.
        const keys: [ 'left' | 'up' | 'right' | 'down', UnitKind ][] = [
          ['left', 'kopac'], ['up', 'mecnik'], ['right', 'lucistnik'], ['down', 'obrnenec'],
        ];
        for (const [action, kind] of keys) {
          if (input.pressed(action)) buy(kind);
        }

        const st = game.state;
        const old = st.units.map((unit) => ({ unit, hp: unit.hp }));
        const walls = [st.baseHp, st.enemyBaseHp];
        before = new Map(st.units.map((unit) => [unit, unit.x]));
        const scoreBefore = st.score;
        game.step();
        for (const q of stuck) q.age++;
        for (const q of fallen) q.age++;
        stuck = stuck.filter((q) => q.age < 260);
        fallen = fallen.filter((q) => q.age < 70);
        for (const { unit, hp } of old) {
          if (unit.hp >= hp) continue;
          if (!marks.has(unit)) marks.set(unit, ++marked);
          stage.motion.play(`rana${marks.get(unit)!}`, 0.2);
          const y = rowY(unit.row) - 22;
          stage.particles.emit({ x: unit.x, y, count: unit.kind === 'obrnenec' ? 8 : 5, color: unit.kind === 'obrnenec' ? '#FFE9A8' : '#FFB4A8', speed: 2, life: 16, size: 4, gravity: 0.08, shape: 'jiskra' });
          if (unit.hp > 0) continue;
          fallen.push({ unit, age: 0 });
          stage.particles.emit({ x: unit.x, y: y + 16, count: 12, color: '#C9B48A', speed: 1.6, life: 30, size: 7, gravity: -0.01, shape: 'kruh' });
          if (unit.side === 'souper') stage.juice.float(unit.x, y - 24, `+${st.score - scoreBefore}`, herniPaleta.zluta, 16);
        }
        for (const hit of st.landed) if (!hit.hit) stuck.push({ x: hit.x, y: rowY(hit.row), dir: hit.side === 'hrac' ? 1 : -1, age: 0 });
        [st.baseHp, st.enemyBaseHp].forEach((hp, i) => {
          if (hp >= walls[i]!) return;
          stage.motion.play(`hrad${i}`, 0.25);
          stage.juice.shake(i ? 3 : 6, 0.2);
          stage.particles.emit({ x: i ? LANE_LENGTH - 80 : 80, y: GROUND_Y - 20, count: 12, color: '#A8A29E', speed: 2.8, life: 36, size: 7, gravity: 0.2, shape: 'ulomek' });
        });

        const units = game.state.units.length;
        if (units < lastUnits) ctx.audio.play('hit');
        lastUnits = units;

        if (game.state.score !== lastScore) {
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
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
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.destroy();
    },
  };
}

export const hintAnchor = 'vlevo-nahore' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
