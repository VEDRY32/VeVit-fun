/** Šťastná opice — klikací hlavolam ve čtyřech scénách. */

import {
  backdrop, block, createLoop, createStage, createSurface, ease, herniPaleta, starsFor, centerText,
  type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import {
  createStastnaOpice, SCENE_W, SCENE_H,
  SCENES, type OpiceGame, type Hotspot,
} from '@vevit-games/rules/stastna-opice';
import { manifest } from './manifest.js';
import { drawBackdrop, drawHint, drawItem, drawMonkey, drawProp, drawWeather, HIDDEN, MONKEY } from './render.js';

const VIEW_W = 640;
/** Hlavička, scéna a pod ní batoh — výška musí sednout na všechno tři. */
const SCENE_TOP = 40;
const BAG_H = 54;
const VIEW_H = SCENE_TOP + SCENE_H + BAG_H;
const BAG_Y = SCENE_TOP + SCENE_H + 6;
const SLOT = 106;

export { manifest };

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  a: ['Space', 'Enter'],
};

export const controlHints = [
  { action: 'pointer', label: 'Prohlížet a používat', keys: 'klik / tap' },
  { action: 'left', label: 'Výběr místa', keys: '← →' },
  { action: 'a', label: 'Použít', keys: 'mezerník' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na předmět nebo místo' },
];

/** Popisky předmětů; data pravidel drží jen jejich id. */
const ITEM_LABELS: Record<string, string> = {
  klacek: 'Klacek',
  banan: 'Banán',
  'susene-vetve': 'Suché větve',
  pazourek: 'Pazourek',
  prkno: 'Prkno',
  liana: 'Liána',
  sitka: 'Síťka',
  klic: 'Klíč',
  zebrik: 'Žebřík',
  svicka: 'Svíčka',
  'zapalena-svicka': 'Hořící svíčka',
  klicek: 'Klíček',
  krapnik: 'Krápník',
  podlozka: 'Podložka',
  listy: 'Listy',
  tyce: 'Tyče',
  musle: 'Mušle',
  sekyrka: 'Sekyrka',
  kmen: 'Kmen',
};

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  const scene = SCENES[0]!;
  const scale = Math.max(width / SCENE_W, height / SCENE_H);
  c.save();
  c.translate((width - SCENE_W * scale) / 2, (height - SCENE_H * scale) / 2);
  c.scale(scale, scale);
  drawBackdrop(c, scene, t, 0);
  for (const spot of scene.hotspots) drawProp(c, spot, false, 0, t, () => false);
  const [x, y, size] = MONKEY[scene.name]!;
  drawMonkey(c, x, y, size * 1.25, 0.6 + Math.sin(t * 0.8) * 0.4, t, Math.max(0, Math.sin(t * 0.8)) > 0.6 ? 1 : 0);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const surface = createSurface(el, {
    logicalWidth: VIEW_W, logicalHeight: VIEW_H, letterbox: ctx.theme.background,
  });
  const { input } = ctx;
  const stage = createStage(ctx, VIEW_W, VIEW_H);

  const game: OpiceGame = createStastnaOpice(ctx.seed, ctx.startLevel ?? 0);
  let clicksBefore = 0;
  const emitLevel = (index: number): void => {
    const optimal = game.scenes[index]?.hotspots.length ?? 1;
    ctx.emit({ type: 'level', index, stars: starsFor(clicksBefore, optimal, optimal * 2) });
  };
  let finished = false;
  let lastScore = 0;
  let lastScene = game.state.scene;
  /** Místo vybrané klávesnicí; myš ho jen zvýrazňuje. */
  let focus = 0;
  /** Výběr je vidět, až když hráč najede myší nebo sáhne na klávesy. */
  let showFocus = false;
  /** Věc letící ze scény do batohu. */
  const flying = new Map<string, { x: number; y: number }>();
  const bag = (): string[] => game.state.inventory.filter((item) => !HIDDEN.has(item));

  const use = (spot: Hotspot | undefined): void => {
    const s = game.state;
    const items = s.inventory.length;
    const name = game.scenes[s.scene]!.name;
    const ok = game.click(spot?.id ?? 'mimo');
    if (!spot) { ctx.audio.play('tick'); return; }
    if (!ok) { ctx.audio.play('error'); stage.juice.shake(2); return; }
    const key = `${name}:${spot.id}`;
    stage.motion.play(key, 0.7);
    if (spot.id === 'paka') stage.motion.play(`${name}:balvan`, 0.9);
    const x = spot.x + spot.w / 2, y = SCENE_TOP + spot.y + spot.h / 2;
    stage.particles.emit({ x, y, count: 14, color: '#FFF3B0', speed: 2.4, life: 30, size: 5, gravity: 0.02, shape: 'kruh', glow: true });
    if (s.inventory.length > items) {
      const item = s.inventory[items]!;
      if (!HIDDEN.has(item)) { flying.set(item, { x, y }); stage.motion.play(`let:${item}`, 0.55, 0.15); }
    }
    ctx.audio.play(s.solved ? 'clear' : 'pickup');
    if (spot.gives || spot.solves) stage.juice.float(x, y - 24, s.solved ? 'Výborně!' : '+50', herniPaleta.zluta, s.solved ? 30 : 20);
  };

  const finish = (): void => {
    if (finished) return;
    finished = true;
    ctx.audio.play('win');
    stage.celebrate();
    const durationMs = game.state.ticks * (1000 / 60);
    void ctx.scores.submit({
      runId: null, mode: ctx.mode, score: game.state.score, durationMs,
      stats: { sceny: game.scenes.length },
    });
    ctx.emit({
      type: 'win', score: game.state.score, durationMs,
      stats: { sceny: game.scenes.length },
    });
  };

  const draw = (c: CanvasRenderingContext2D): void => {
    const s = game.state;
    const time = ctx.theme.reducedMotion ? 0 : stage.time;
    const scene = game.scenes[s.scene]!;
    c.fillStyle = '#2A1D12';
    c.fillRect(0, 0, VIEW_W, VIEW_H);
    backdrop(c, VIEW_W, SCENE_TOP, { top: '#5A3D22', bottom: '#3A2614', light: '#FFD9A0', vignette: 0 });
    c.font = '600 15px Inter, system-ui, sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = '#FFEFD6';
    c.fillText(`Scéna ${s.scene + 1}/${game.scenes.length} · ${scene.name}`, 14, SCENE_TOP / 2);
    c.textAlign = 'right';
    c.font = '800 19px Inter, system-ui, sans-serif';
    c.fillText(String(Math.round(stage.motion.to('body', s.score, 9))), VIEW_W - 14, SCENE_TOP / 2);

    c.save();
    c.translate(0, SCENE_TOP);
    c.beginPath(); c.rect(0, 0, SCENE_W, SCENE_H); c.clip();
    drawBackdrop(c, scene, time, stage.motion.to(`svetlo${s.scene}`, s.solved ? 1 : 0, 4));
    const has = (id: string): boolean => s.inventory.includes(id) || (id === 'svazano' && s.solved);
    for (const spot of scene.hotspots) drawProp(c, spot, s.used.includes(spot.id) || (s.solved && !!spot.solves), stage.motion.t(`${scene.name}:${spot.id}`), time, has);
    const [mx, my, size] = MONKEY[scene.name] ?? [305, 356, 1];
    // V poslední scéně opice po liáně vyšplhá domů.
    const climb = s.solved && scene.name === 'Domů' ? ease.inOut(Math.min(1, s.ticks / 100)) : 0;
    drawMonkey(c, mx + (340 - mx) * Math.min(1, climb * 2), my - climb * 220, size, stage.motion.to('nalada', s.mood, 5), stage.time, s.solved && climb === 0 ? 1 : 0);
    drawWeather(c, scene, time, ctx.theme.reducedMotion);
    if (!s.solved) game.spots().forEach((spot, i, all) => drawHint(c, spot, showFocus && i === focus % all.length, i, stage.time));

    if (s.messageTicks > 0) {
      const fade = Math.min(1, s.messageTicks / 30);
      c.globalAlpha = fade;
      c.font = '600 15px Inter, system-ui, sans-serif';
      const w = Math.min(SCENE_W - 30, c.measureText(s.message).width + 44);
      c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect((SCENE_W - w) / 2 + 2, 15, w, 40, 20); c.fill();
      c.fillStyle = '#FFF8EA'; c.beginPath(); c.roundRect((SCENE_W - w) / 2, 12, w, 40, 20); c.fill();
      centerText(c, s.message, SCENE_W / 2, 33, '600 15px Inter, system-ui, sans-serif', '#3A2614');
      c.globalAlpha = 1;
    }
    c.restore();

    // Batoh
    backdropBag(c);
    const items = bag();
    if (items.length === 0) { c.textAlign = 'left'; c.font = '500 13px Inter, system-ui, sans-serif'; c.fillStyle = 'rgba(255,239,214,0.6)'; c.fillText('zatím prázdný', 88, BAG_Y + 21); }
    items.forEach((item, i) => {
      const x = 82 + i * SLOT, held = s.held === item;
      block(c, x, BAG_Y + 2, SLOT - 6, 36, held ? '#C98A3A' : '#7A5230', { radius: 9, depth: 2, shadow: false });
      const from = flying.get(item), k = ease.inOut(stage.motion.t(`let:${item}`));
      if (from && k < 1) drawItem(c, item, from.x + (x + 20 - from.x) * k, from.y + (BAG_Y + 20 - from.y) * k - Math.sin(k * Math.PI) * 60, 44 - k * 16);
      else drawItem(c, item, x + 20, BAG_Y + 20, 28);
      c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '600 11px Inter, system-ui, sans-serif'; c.fillStyle = '#FFF3DF'; c.fillText(ITEM_LABELS[item] ?? item, x + 38, BAG_Y + 21, SLOT - 48);
    });
    stage.particles.render(c);

    if (s.won) {
      c.fillStyle = 'rgba(30,18,8,0.72)';
      c.fillRect(0, 0, VIEW_W, VIEW_H);
      centerText(c, 'Opice je šťastná!', VIEW_W / 2, VIEW_H / 2 - 10, '800 30px Inter, system-ui, sans-serif', '#FFD75E');
      centerText(c, `${s.score} bodů`, VIEW_W / 2, VIEW_H / 2 + 26, '600 16px Inter, system-ui, sans-serif', '#FFEFD6');
    }
  };
  const backdropBag = (c: CanvasRenderingContext2D): void => {
    c.fillStyle = '#3A2614'; c.fillRect(0, SCENE_TOP + SCENE_H, VIEW_W, BAG_H);
    c.fillStyle = 'rgba(255,217,160,0.25)'; c.fillRect(0, SCENE_TOP + SCENE_H, VIEW_W, 2);
    c.textAlign = 'left'; c.textBaseline = 'middle'; c.font = '700 14px Inter, system-ui, sans-serif'; c.fillStyle = '#FFEFD6'; c.fillText('Batoh', 22, BAG_Y + 21);
  };

  const spotAt = (x: number, y: number): number => game.spots().findIndex((spot) => x >= spot.x && x <= spot.x + spot.w && y >= spot.y && y <= spot.y + spot.h);
  const onPointerMove = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') return;
    const at = surface.toLogical(e.clientX, e.clientY), over = spotAt(at.x, at.y - SCENE_TOP);
    showFocus = over >= 0;
    if (over >= 0) focus = over;
  };
  surface.canvas.addEventListener('pointermove', onPointerMove);

  const onPointerUp = (e: PointerEvent): void => {
    if (game.state.won) return;
    const local = surface.toLogical(e.clientX, e.clientY);

    // Klik do batohu vezme předmět do ruky.
    if (local.y >= BAG_Y) {
      bag().forEach((item, i) => {
        const x = 82 + i * SLOT;
        if (local.x >= x && local.x <= x + SLOT - 6) {
          game.hold(game.state.held === item ? null : item);
          ctx.audio.play('tick');
        }
      });
      return;
    }

    use(game.spots()[spotAt(local.x, local.y - SCENE_TOP)]);
  };
  surface.canvas.addEventListener('pointerup', onPointerUp);

  const loop = createLoop(
    {
      update() {
        stage.step();
        if (finished) return;
        input.sample();

        // Klávesnicová alternativa: šipky vybírají místo, mezerník použije.
        const spots = game.spots();
        if (spots.length > 0) {
          if (input.pressed('right')) { focus = showFocus ? (focus + 1) % spots.length : 0; showFocus = true; }
          if (input.pressed('left')) { focus = showFocus ? (focus - 1 + spots.length) % spots.length : spots.length - 1; showFocus = true; }
          if (input.pressed('a')) {
            showFocus = true;
            use(spots[focus % spots.length]);
          }
        }

        if (game.state.clicks > 0) clicksBefore = game.state.clicks;
        game.step();

        if (game.state.score !== lastScore) {
          lastScore = game.state.score;
          ctx.emit({ type: 'score', value: lastScore });
        }
        if (game.state.scene !== lastScene) {
          emitLevel(lastScene);
          clicksBefore = 0;
          lastScene = game.state.scene;
          focus = 0;
          flying.clear();
          stage.motion.clear();
          stage.motion.set('body', lastScore);
          ctx.audio.play('levelUp');
        }
        if (game.state.won) {
          emitLevel(game.state.scene);
          finish();
        }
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
      surface.canvas.removeEventListener('pointerup', onPointerUp);
      surface.canvas.removeEventListener('pointermove', onPointerMove);
      surface.destroy();
    },
  };
}

export const hintAnchor = 'vpravo-dole' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints, hintAnchor };
