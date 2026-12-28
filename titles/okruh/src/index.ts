/**
 * Okruh — ↑ plyn, ↓ brzda / couvání, ← → zatáčení.
 * Dotykem: drž prst — motokára zatáčí k jeho straně a sama přidává plyn;
 * prst ve spodní čtvrtině brzdí. Mezerník v zatáčce = řízený smyk;
 * po chvíli z něj auto na výjezdu vystřelí.
 */

import {
  mount3DGame, hudText, withAttractRenderer, formatTime, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Keymap, type Renderer3D, type TouchControls,
} from '@vevit-games/engine';
import { aiControls, collide, createTrack, DRIFT_TICKS, LAPS, MAX_SPEED, progress, startGrid, stepCar, type Car, type Controls, type Track } from '@vevit-games/rules/okruh';
import { buildScene, CAR_COLORS, createTrails, drawScene, prepare, stepTrails, type Scene, type Trails } from './render.js';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 480;
const COUNTDOWN = 180;

export const keymap: Partial<Keymap> = { a: ['Space', 'ShiftLeft'] };
export const controlHints = [
  { action: 'up', label: 'Plyn / brzda', keys: '↑ ↓' },
  { action: 'left', label: 'Zatáčení', keys: '← →' },
  { action: 'a', label: 'Smyk v zatáčce, pak zrychlení', keys: 'mezerník' },
  { action: 'pointer', label: 'Drž prst na straně zatáčky', keys: 'dotyk' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right'] },
  right: [
    { action: 'down', label: 'Brzda', icon: '▼' },
    { action: 'a', label: 'Smyk', icon: '↯' },
    { action: 'up', label: 'Plyn', icon: '▲', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'drž prst ve hře', label: 'auto jede samo, strana = zatáčka' },
];

const SEEDS: Record<string, string> = { mestsky: 'mestsky-okruh', lesni: 'lesni-okruh' };
const PLACE = ['1.', '2.', '3.', '4.'];

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    prepare(r);
    const track = createTrack(SEEDS[ctx.mode] ?? ctx.seed);
    const scene = buildScene(r, track, ctx.mode);
    const cars = startGrid(track, 4);
    const me = cars[cars.length - 1]!;
    const skills = [0.9, 0.86, 0.82];
    const trails = createTrails(cars);
    let shift = 0;
    let tick = 0;
    let raceTick = 0;
    const cam = { x: me.x - Math.cos(me.heading) * 8, y: 4, z: me.z - Math.sin(me.heading) * 8 };
    let lastLap = 0;
    let finishedAt = 0;

    const place = (): number => {
      const ranking = [...cars].sort((a, b) => progress(b, track) - progress(a, track));
      return ranking.indexOf(me) + 1;
    };

    return {
      update() {
        if (api.isFinished()) return;
        tick++;
        if (tick < COUNTDOWN) {
          if (tick % 60 === 0) ctx.audio.play('tick');
          api.setClock(false);
          return;
        }
        if (tick === COUNTDOWN) { ctx.audio.play('levelUp'); api.setClock(true); }
        raceTick++;
        const input = ctx.input;
        const ctl: Controls = { steer: 0, throttle: 0 };
        if (input.held('up')) ctl.throttle = 1;
        if (input.held('down')) ctl.throttle = -1;
        if (input.held('left')) ctl.steer = -1;
        if (input.held('right')) ctl.steer = 1;
        ctl.drift = input.held('a');
        const p = input.pointer;
        if (p.down) {
          ctl.steer = Math.max(-1, Math.min(1, (p.x - W / 2) / (W * 0.25)));
          ctl.throttle = p.y > H * 0.75 ? -1 : 1;
        }
        if (me.finished) { ctl.throttle = 0; ctl.steer = 0; }
        const boosted = me.boost;
        const steer = cars.map((c, k) => {
          const ai = c === me ? (me.finished ? aiControls(c, track, 0.5, cars) : ctl) : aiControls(c, track, skills[k] ?? 0.85, cars);
          stepCar(c, ai, track, raceTick);
          return ai.steer;
        });
        const bump = me.bump;
        collide(cars);
        if (me.bump > 0.25 && (me.bump > bump || bump > 0.85) && tick % 6 === 0) { ctx.audio.play('hit', 1.2 - me.bump * 0.4); api.juice.shake(3 + me.bump * 7, 0.2); }
        if (me.boost > boosted) { ctx.audio.play('whoosh', 0.8); api.juice.float(W / 2, H * 0.62, 'Zrychlení!', herniPaleta.oranzova, 24); }
        if (me.drift === DRIFT_TICKS) ctx.audio.play('pickup', 1.3);
        if (me.drift > 0 && tick % 9 === 0) ctx.audio.play('slide', 1.1);
        stepTrails(trails, steer, tick);
        if (me.lap !== lastLap && !me.finished) {
          lastLap = me.lap;
          ctx.audio.play('clear');
          api.juice.float(W / 2, H * 0.3, me.lap === LAPS - 1 ? 'Poslední kolo!' : `Kolo ${me.lap + 1}`, herniPaleta.zluta, 30);
        }
        if (me.finished && !finishedAt) {
          finishedAt = tick;
          const pl = place();
          api.juice.float(W / 2, H * 0.35, `${PLACE[pl - 1]} místo!`, pl === 1 ? herniPaleta.zluta : '#F8FAFC', 40);
          ctx.audio.play(pl === 1 ? 'win' : 'clear');
        }
        if (finishedAt && tick - finishedAt > 150) {
          const ms = Math.round((me.finished * 1000) / 60);
          api.finish({ win: place() === 1, score: ms, stats: { misto: place() } });
          return;
        }
        api.score(Math.round((raceTick * 1000) / 60));
        if (me.offroad && tick % 20 === 0 && me.speed > 0.2) api.juice.shake(1.5, 0.1);
      },
      render(time, { alpha, dt }) {
        const pose = trails.poses.at(-1)!, before = trails.before.at(-1)!;
        const mix = (a: number, b: number): number => a + (b - a) * alpha;
        const x = mix(before.x, pose.x), z = mix(before.z, pose.z), h = mix(before.heading, pose.heading);
        // Kamera dojíždí podle skutečného času, takže je stejná na každém displeji.
        const k = 1 - Math.exp(-dt * 7.5);
        const fx = Math.cos(h), fz = Math.sin(h);
        cam.x += (x - fx * 7.2 - cam.x) * k;
        cam.z += (z - fz * 7.2 - cam.z) * k;
        cam.y += (3.4 - cam.y) * k;
        shift += ((ctx.theme.reducedMotion ? 0 : (me.speed / MAX_SPEED) * 9 + (me.boost > 0 ? 8 : 0)) - shift) * k;
        drawScene(r, scene, trails, alpha, { eye: [cam.x, cam.y, cam.z], target: [x + fx * 5, 0.9, z + fz * 5], fov: 56 + shift, far: 420 }, api.view.aspect, time, !ctx.theme.lowQuality);
      },
      hud(c) {
        hudText(c, `Kolo ${Math.min(LAPS, me.lap + 1)}/${LAPS}`, 16, 22);
        hudText(c, `${PLACE[place() - 1]} místo`, 16, 46, 'left', 15, place() === 1 ? '#FDE68A' : '#F8FAFC');
        hudText(c, formatTime(Math.round((raceTick * 1000) / 60)), W - 16, 22, 'right');
        hudText(c, `${Math.round((Math.abs(me.speed) / MAX_SPEED) * 90)} km/h`, W - 16, H - 22, 'right', 16);
        const charge = Math.min(1, me.drift / DRIFT_TICKS);
        if (charge > 0 || me.boost > 0) {
          c.fillStyle = 'rgba(2,6,23,0.55)'; c.beginPath(); c.roundRect(W / 2 - 62, H - 60, 124, 12, 6); c.fill();
          c.fillStyle = charge >= 1 || me.boost > 0 ? herniPaleta.oranzova : herniPaleta.zluta; c.beginPath(); c.roundRect(W / 2 - 60, H - 58, Math.max(8, 120 * (me.boost > 0 ? me.boost / 45 : charge)), 8, 4); c.fill();
        }
        if (me.offroad) hudText(c, 'Mimo trať!', W / 2, H - 28, 'center', 15, '#FCA5A5');
        // Minimapa.
        const xs = track.pts.map((p) => p[0]), zs = track.pts.map((p) => p[1]);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
        const sc = 110 / Math.max(maxX - minX, maxZ - minZ);
        const ox = W - 130, oy = 44;
        c.fillStyle = 'rgba(2,6,23,0.55)';
        c.beginPath(); c.roundRect(ox - 10, oy - 10, (maxX - minX) * sc + 20, (maxZ - minZ) * sc + 20, 10); c.fill();
        c.strokeStyle = '#A1A1AA';
        c.lineWidth = 3;
        c.beginPath();
        track.pts.forEach((p, i) => { const x = ox + (p[0] - minX) * sc, y = oy + (p[1] - minZ) * sc; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
        c.closePath();
        c.stroke();
        cars.forEach((car, k) => {
          c.fillStyle = CAR_COLORS[k]!;
          c.beginPath(); c.arc(ox + (car.x - minX) * sc, oy + (car.z - minZ) * sc, car === me ? 4.5 : 3, 0, Math.PI * 2); c.fill();
        });
        if (tick < COUNTDOWN) {
          const n = 3 - Math.floor(tick / 60);
          hudText(c, n > 0 ? String(n) : 'Start!', W / 2, H * 0.4, 'center', 64, n > 0 ? '#F8FAFC' : '#86EFAC');
        } else if (tick < COUNTDOWN + 50) hudText(c, 'Jeď!', W / 2, H * 0.4, 'center', 64, '#86EFAC');
      },
    };
  });
}

let attract: { track: Track; scene: Scene; trails: Trails; cars: Car[]; r: Renderer3D; tick: number } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (!attract || attract.r !== r) {
      const track = createTrack('mestsky-okruh');
      const cars = startGrid(track, 4);
      attract = { track, scene: buildScene(r, track, 'mestsky'), cars, trails: createTrails(cars), r, tick: 0 };
      for (let k = 0; k < 200; k++) { attract.tick++; cars.forEach((c, i) => stepCar(c, aiControls(c, track, 0.8 + i * 0.04, cars), track, attract!.tick)); collide(cars); }
    }
    const a = attract;
    a.tick++;
    const steer = a.cars.map((c, k) => { const ctl = aiControls(c, a.track, 0.8 + k * 0.04, a.cars); stepCar(c, ctl, a.track, a.tick); return ctl.steer; });
    collide(a.cars);
    stepTrails(a.trails, steer, a.tick);
    const lead = a.cars[0]!;
    prepare(r);
    const turn = lead.heading + 2.5 + Math.sin(time * 0.4) * 0.5;
    drawScene(r, a.scene, a.trails, 1, { eye: [lead.x + Math.cos(turn) * 7, 2.6, lead.z + Math.sin(turn) * 7], target: [lead.x, 0.7, lead.z], fov: 55, far: 420 }, aspect, time, true);
  });
}

export const hintAnchor = 'vlevo-dole' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
