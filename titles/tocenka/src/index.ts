/** Točenka — otočná kostka ve 3D. Táhnutí po nálepce otočí vrstvu, táhnutí mimo kostku otáčí pohledem. */

import {
  box, place, multiply, mat4, axisRotation, project, screenRay,
  createLoop, createView3D, createJuice, withAttractRenderer, herniPaleta, paleta,
  type GameContext, type GameInstance, type GameModule, type Keymap, type Renderer3D, type Mesh, type Vec3, type TouchControls,
} from '@vevit-games/engine';
import { createTocenka, type Axis, type TocenkaGame, type Turn, type V3 } from '@vevit-games/rules/tocenka';
import { manifest } from './manifest.js';

export { manifest };

const W = 640;
const H = 560;
const ANIM_FRAMES = 9;

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  b: ['KeyZ', 'Backspace'],
};

export const controlHints = [
  { action: 'pointer', label: 'Táhni po nálepce = otoč vrstvu', keys: 'myš / prst' },
  { action: 'left', label: 'Otáčet pohledem', keys: 'šipky / táhni vedle' },
  { action: 'b', label: 'Krok zpět', keys: 'Z' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'b', label: 'Zpět', icon: '↶' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'táhni po nálepce', label: 'otočit vrstvu' },
  { action: 'pointer', keys: 'táhni vedle', label: 'otočit kostku' },
];

export const hintAnchor = 'vlevo-nahore';

const COLORS = [herniPaleta.cervena, herniPaleta.oranzova, '#F4F4F5', herniPaleta.zluta, herniPaleta.zelena, herniPaleta.modra];

interface Meshes { core: Mesh; sticker: [Mesh, Mesh, Mesh] }

function createMeshes(r: Renderer3D): Meshes {
  return {
    core: r.createMesh(box(0.97, 0.97, 0.97)),
    sticker: [r.createMesh(box(0.04, 0.84, 0.84)), r.createMesh(box(0.84, 0.04, 0.84)), r.createMesh(box(0.84, 0.84, 0.04))],
  };
}

interface Anim { turn: Turn; frame: number }

const AXES: [Vec3, Vec3, Vec3] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const CORE = { color: '#0B0C10' }, STICKERS = COLORS.map((color) => ({ color }));
const base = mat4(), layer = mat4(), local = mat4(), out = mat4();

function drawCube(r: Renderer3D, m: Meshes, game: TocenkaGame, anim: Anim | null, spin = 0): void {
  place(base, 0, 0, 0, 0, spin, 0);
  if (anim) {
    const t = 1 - anim.frame / ANIM_FRAMES;
    const eased = t * t * (3 - 2 * t);
    multiply(layer, base, axisRotation(local, AXES[anim.turn.axis], -anim.turn.dir * eased * (Math.PI / 2)));
  }
  for (const c of game.state.cubies) {
    const model = anim && c.pos[anim.turn.axis] === anim.turn.layer ? layer : base;
    const x = c.pos[0] / 2, y = c.pos[1] / 2, z = c.pos[2] / 2;
    r.draw(m.core, multiply(out, model, place(local, x, y, z)), CORE);
    for (const s of c.stickers) {
      const axis = s.normal[0] !== 0 ? 0 : s.normal[1] !== 0 ? 1 : 2;
      place(local, x + s.normal[0] * 0.49, y + s.normal[1] * 0.49, z + s.normal[2] * 0.49);
      r.draw(m.sticker[axis], multiply(out, model, local), STICKERS[s.color]!);
    }
  }
}

function eyeFrom(yaw: number, pitch: number, dist: number): Vec3 {
  return [Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist];
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const view = createView3D(el, { logicalWidth: W, logicalHeight: H, letterbox: ctx.theme.background, lowQuality: ctx.theme.lowQuality });
  const r = view.renderer;
  r.setBackground(ctx.theme.background);
  r.setFog(60, 120);
  const meshes = createMeshes(r);
  const juice = createJuice({ reducedMotion: ctx.theme.reducedMotion, lowQuality: ctx.theme.lowQuality });
  const { input } = ctx;

  const n = ctx.mode === 'dva' ? 2 : ctx.mode === 'ctyri' ? 4 : 3;
  const game = createTocenka(n);
  game.scramble(ctx.seed);
  const dist = n * 2.6 + 2;

  let yaw = 0.6;
  let pitch = 0.5;
  let anim: Anim | null = null;
  const queue: Turn[] = [];
  let startedAt: number | null = null;
  let elapsedTicks = 0;
  let finished = false;
  let celebrate = 0;

  // Táhnutí: buď po nálepce (otočit vrstvu), nebo mimo kostku (otáčet pohledem).
  let drag: { x: number; y: number; hit: { normalAxis: Axis; normalSign: number; cell: V3 } | null; used: boolean } | null = null;

  const camera = () => ({ eye: eyeFrom(yaw, pitch, dist), target: [0, 0, 0] as Vec3, fov: 45 });

  const pick = (x: number, y: number): { normalAxis: Axis; normalSign: number; cell: V3; point: Vec3 } | null => {
    const ray = screenRay(r.viewProj, x, y, W, H);
    if (!ray) return null;
    const half = n / 2;
    let tmin = -Infinity, tmax = Infinity, hitAxis: Axis = 0;
    for (let a = 0; a < 3; a++) {
      const o = ray.origin[a]!, d = ray.dir[a]!;
      if (Math.abs(d) < 1e-9) { if (Math.abs(o) > half) return null; continue; }
      let t1 = (-half - o) / d, t2 = (half - o) / d;
      if (t1 > t2) [t1, t2] = [t2, t1];
      if (t1 > tmin) { tmin = t1; hitAxis = a as Axis; }
      tmax = Math.min(tmax, t2);
    }
    if (tmin > tmax || tmax < 0) return null;
    const point: Vec3 = [ray.origin[0] + ray.dir[0] * tmin, ray.origin[1] + ray.dir[1] * tmin, ray.origin[2] + ray.dir[2] * tmin];
    const cell = point.map((v) => {
      const i = Math.max(0, Math.min(n - 1, Math.floor(v + half)));
      return 2 * i - (n - 1);
    }) as V3;
    return { normalAxis: hitAxis, normalSign: Math.sign(point[hitAxis]) || 1, cell, point };
  };

  const onDown = (e: PointerEvent): void => {
    const p = view.toLogical(e.clientX, e.clientY);
    const hit = pick(p.x, p.y);
    drag = { x: p.x, y: p.y, hit: hit ? { normalAxis: hit.normalAxis, normalSign: hit.normalSign, cell: hit.cell } : null, used: false };
  };
  const onMove = (e: PointerEvent): void => {
    if (!drag) return;
    const p = view.toLogical(e.clientX, e.clientY);
    const dx = p.x - drag.x, dy = p.y - drag.y;
    if (!drag.hit) {
      yaw -= dx * 0.01;
      pitch = Math.max(-1.3, Math.min(1.3, pitch + dy * 0.01));
      drag.x = p.x;
      drag.y = p.y;
      return;
    }
    if (drag.used || Math.hypot(dx, dy) < 14) return;
    drag.used = true;
    const { normalAxis, normalSign, cell } = drag.hit;
    // Vyber tečnou osu, jejíž průmět na obrazovku nejlépe sedí na směr táhnutí.
    const center: Vec3 = [cell[0] / 2, cell[1] / 2, cell[2] / 2];
    center[normalAxis] = normalSign * (n / 2);
    const a0 = project(r.viewProj, center, W, H);
    let best: { axis: Axis; sign: number; score: number } | null = null;
    for (const t of [0, 1, 2] as Axis[]) {
      if (t === normalAxis) continue;
      const q: Vec3 = [...center];
      q[t] += 1;
      const a1 = project(r.viewProj, q, W, H);
      if (!a0 || !a1) continue;
      const sx = a1.x - a0.x, sy = a1.y - a0.y;
      const len = Math.hypot(sx, sy) || 1;
      const dot = (sx * dx + sy * dy) / (len * Math.hypot(dx, dy));
      if (!best || Math.abs(dot) > best.score) best = { axis: t, sign: Math.sign(dot) || 1, score: Math.abs(dot) };
    }
    if (!best) return;
    // Osa otáčení = normála × směr táhnutí.
    const nv: Vec3 = [0, 0, 0]; nv[normalAxis] = normalSign;
    const tv: Vec3 = [0, 0, 0]; tv[best.axis] = best.sign;
    const cross: Vec3 = [nv[1] * tv[2] - nv[2] * tv[1], nv[2] * tv[0] - nv[0] * tv[2], nv[0] * tv[1] - nv[1] * tv[0]];
    const axis = (cross[0] !== 0 ? 0 : cross[1] !== 0 ? 1 : 2) as Axis;
    const dir = (cross[axis] > 0 ? 1 : -1) as 1 | -1;
    queue.push({ axis, layer: cell[axis], dir });
  };
  const onUp = (): void => { drag = null; };
  view.element.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  const finish = (): void => {
    if (finished) return;
    finished = true;
    const durationMs = Math.round((elapsedTicks * 1000) / 60);
    ctx.audio.play('win');
    juice.flash(paleta.zelena, 0.3);
    void ctx.scores.submit({ runId: null, mode: ctx.mode, score: durationMs, durationMs, stats: { tahy: game.state.moves } });
    ctx.emit({ type: 'win', score: durationMs, durationMs, stats: { tahy: game.state.moves } });
  };

  const loop = createLoop(
    {
      update() {
        input.sample();
        if (input.held('left')) yaw -= 0.04;
        if (input.held('right')) yaw += 0.04;
        if (input.held('up')) pitch = Math.min(1.3, pitch + 0.03);
        if (input.held('down')) pitch = Math.max(-1.3, pitch - 0.03);
        if (finished) { celebrate++; return; }
        if (startedAt != null) elapsedTicks++;

        if (anim) {
          anim.frame++;
          if (anim.frame >= ANIM_FRAMES) anim = null;
        }
        if (!anim && input.pressed('b') && game.undo()) {
          ctx.audio.play('move', 0.8);
          ctx.emit({ type: 'score', value: game.state.moves });
        }
        if (!anim && queue.length > 0) {
          const t = queue.shift()!;
          game.turn(t);
          startedAt ??= 0;
          anim = { turn: t, frame: 0 };
          ctx.audio.play('move');
          ctx.emit({ type: 'score', value: game.state.moves });
          if (game.state.solved) finish();
        }
      },
      render() {
        juice.update(1 / 60);
        r.setLight([-0.3, -0.8, -0.5], 1);
        r.renderScene(camera(), view.aspect, {}, () => drawCube(r, meshes, game, anim, finished ? celebrate * 0.03 : 0));
        view.beginHud();
        const c = view.hud;
        c.font = '700 22px Inter, system-ui, sans-serif';
        c.textBaseline = 'top';
        c.textAlign = 'right';
        c.fillStyle = ctx.theme.text;
        c.fillText(`${(elapsedTicks / 60).toFixed(1)} s`, W - 18, 16);
        c.font = '500 14px Inter, system-ui, sans-serif';
        c.fillStyle = ctx.theme.textMuted;
        const m = game.state.moves;
        c.fillText(`${m} ${m === 1 ? 'tah' : m >= 2 && m <= 4 ? 'tahy' : 'tahů'}`, W - 18, 44);
        if (startedAt == null) {
          c.textAlign = 'center';
          c.fillText('Táhni po nálepce — otočí se celá vrstva. Táhni vedle kostky — otočíš pohled.', W / 2, H - 34);
        }
        if (finished) {
          c.textAlign = 'center';
          c.font = '800 34px Inter, system-ui, sans-serif';
          c.fillStyle = paleta.zelena;
          c.fillText('Složeno!', W / 2, 24);
        }
        juice.drawOverlay(c, W, H);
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
      view.element.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      view.destroy();
    },
  };
}

let attractCube: TocenkaGame | null = null;
let attractMeshes: Meshes | null = null;
let attractR: Renderer3D | null = null;

export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (attractR !== r) { attractR = r; attractMeshes = createMeshes(r); }
    if (!attractCube) { attractCube = createTocenka(3); attractCube.scramble('ukazka', 6); }
    r.setBackground(paleta.noc);
    r.setLight([-0.3, -0.8, -0.5], 1);
    r.setFog(60, 120);
    r.renderScene({ eye: eyeFrom(time * 0.4 + 0.6, 0.5, 8.5), target: [0, 0, 0], fov: 45 }, aspect, {}, () => drawCube(r, attractMeshes!, attractCube!, null));
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
