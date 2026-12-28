/**
 * Okruh — ↑ plyn, ↓ brzda / couvání, ← → zatáčení.
 * Dotykem: drž prst — motokára zatáčí k jeho straně a sama přidává plyn;
 * prst ve spodní čtvrtině brzdí.
 */

import {
  box, cylinder, cone, merge, triangles, compose, mat4, rgb, mount3DGame, hudText, withAttractRenderer, formatTime, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Renderer3D, type Mesh, type Vec3, type TouchControls,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { aiControls, collide, createTrack, LAPS, MAX_SPEED, progress, startGrid, stepCar, type Car, type Controls, type Track } from '@vevit-games/rules/okruh';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 480;
const CAR_COLORS = [herniPaleta.cervena, herniPaleta.modra, herniPaleta.zluta, herniPaleta.fialova];
const COUNTDOWN = 180;

export const controlHints = [
  { action: 'up', label: 'Plyn / brzda', keys: '↑ ↓' },
  { action: 'left', label: 'Zatáčení', keys: '← →' },
  { action: 'pointer', label: 'Drž prst na straně zatáčky', keys: 'dotyk' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right'] },
  right: [
    { action: 'down', label: 'Brzda', icon: '▼' },
    { action: 'up', label: 'Plyn', icon: '▲', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'drž prst ve hře', label: 'auto jede samo, strana = zatáčka' },
];

interface Scene { road: Mesh; ground: Mesh; curb: Mesh; tree: Mesh; trunk: Mesh; line: Mesh; karts: Mesh[]; curbsRed: Float32Array; curbsWhite: Float32Array; trees: Float32Array; trunks: Float32Array }

function kartGeometry(color: string): ReturnType<typeof merge> {
  const c = rgb(color), dark = rgb('#111827'), seat = rgb('#1F2937'), skin = rgb('#FCD34D');
  return merge([
    { geometry: box(1.7, 0.28, 1.0), offset: [0, 0.32, 0], color: c },
    { geometry: box(0.5, 0.18, 1.1), offset: [0.75, 0.3, 0], color: c },
    { geometry: box(0.45, 0.4, 0.6), offset: [-0.25, 0.55, 0], color: seat },
    { geometry: box(0.3, 0.3, 0.3), offset: [-0.2, 0.95, 0], color: skin },
    ...([[0.55, 0.55], [0.55, -0.55], [-0.55, 0.55], [-0.55, -0.55]] as const).map(([x, z]) => ({ geometry: box(0.4, 0.4, 0.26), offset: [x, 0.2, z] as Vec3, color: dark })),
  ]);
}

function buildScene(r: Renderer3D, track: Track, seed: string): Scene {
  const n = track.pts.length;
  const hw = track.width / 2;
  const edge = (i: number, side: number, extra = 0): Vec3 => {
    const p = track.pts[i % n]!, q = track.pts[(i + 1) % n]!;
    const h = Math.atan2(q[1] - p[1], q[0] - p[0]);
    return [p[0] - Math.sin(h) * side * (hw + extra), 0.02, p[1] + Math.cos(h) * side * (hw + extra)];
  };
  const tris: [Vec3, Vec3, Vec3][] = [];
  for (let i = 0; i < n; i++) {
    const l0 = edge(i, -1), r0 = edge(i, 1), l1 = edge(i + 1, -1), r1 = edge(i + 1, 1);
    tris.push([l0, r0, r1], [l0, r1, l1]);
  }
  const red: number[] = [], white: number[] = [];
  const local = mat4();
  for (let i = 0; i < n; i += 2) {
    const p = track.pts[i]!, q = track.pts[(i + 1) % n]!;
    const h = Math.atan2(q[1] - p[1], q[0] - p[0]);
    for (const side of [-1, 1]) {
      const e = edge(i, side, 0.35);
      ((i / 2) % 2 ? red : white).push(...compose(local, [e[0], 0.06, e[2]], [0, -h, 0], [1.5, 0.12, 0.7]));
    }
  }
  const rng = createRng(`stromy:${seed}`);
  const trees: number[] = [], trunks: number[] = [];
  for (let k = 0; k < 260 && trees.length < 16 * 140; k++) {
    const x = rng.range(-150, 150), z = rng.range(-120, 120);
    let near = Infinity;
    for (let i = 0; i < n; i += 3) near = Math.min(near, Math.hypot(track.pts[i]![0] - x, track.pts[i]![1] - z));
    if (near < hw + 4) continue;
    const s = rng.range(1.2, 2.4);
    trees.push(...compose(local, [x, s * 1.6, z], [0, 0, 0], s));
    trunks.push(...compose(local, [x, s * 0.4, z], [0, 0, 0], s));
  }
  return {
    road: r.createMesh(triangles(tris)),
    ground: r.createMesh(box(1, 1, 1)),
    curb: r.createMesh(box(1, 1, 1)),
    tree: r.createMesh(cone(1, 2.2, 7)),
    trunk: r.createMesh(cylinder(0.2, 0.8, 6)),
    line: r.createMesh(box(1, 0.03, 1)),
    karts: CAR_COLORS.map((c) => r.createMesh(kartGeometry(c))),
    curbsRed: new Float32Array(red),
    curbsWhite: new Float32Array(white),
    trees: new Float32Array(trees),
    trunks: new Float32Array(trunks),
  };
}

function drawScene(r: Renderer3D, s: Scene, track: Track, cars: Car[]): void {
  const local = mat4();
  r.draw(s.ground, compose(local, [0, -0.5, 0], [0, 0, 0], [420, 1, 360]), { color: '#4D7C0F' });
  r.draw(s.road, compose(local, [0, 0, 0]), { color: '#3F3F46' });
  r.drawInstanced(s.curb, s.curbsRed, { color: herniPaleta.cervena });
  r.drawInstanced(s.curb, s.curbsWhite, { color: '#F4F4F5' });
  if (s.trees.length) { r.drawInstanced(s.tree, s.trees, { color: '#166534' }); r.drawInstanced(s.trunk, s.trunks, { color: '#713F12' }); }
  const p = track.pts[0]!, q = track.pts[1]!;
  const h = Math.atan2(q[1] - p[1], q[0] - p[0]);
  r.draw(s.line, compose(local, [p[0], 0.03, p[1]], [0, -h, 0], [1.2, 1, track.width]), { color: '#FAFAFA' });
  cars.forEach((c, k) => r.draw(s.karts[k % s.karts.length]!, compose(local, [c.x, 0, c.z], [0, -c.heading, 0])));
}

const SEEDS: Record<string, string> = { mestsky: 'mestsky-okruh', lesni: 'lesni-okruh' };
const PLACE = ['1.', '2.', '3.', '4.'];

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    r.setBackground('#93C5FD');
    r.setFog(60, 170);
    const track = createTrack(SEEDS[ctx.mode] ?? ctx.seed);
    const scene = buildScene(r, track, ctx.mode);
    const cars = startGrid(track, 4);
    const me = cars[cars.length - 1]!;
    const skills = [0.9, 0.86, 0.82];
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
        const p = input.pointer;
        if (p.down) {
          ctl.steer = Math.max(-1, Math.min(1, (p.x - W / 2) / (W * 0.25)));
          ctl.throttle = p.y > H * 0.75 ? -1 : 1;
        }
        if (me.finished) { ctl.throttle = 0; ctl.steer = 0; }
        cars.forEach((c, k) => {
          const ai = c === me ? (me.finished ? aiControls(c, track, 0.5) : ctl) : aiControls(c, track, skills[k] ?? 0.85);
          stepCar(c, ai, track, raceTick);
        });
        if (collide(cars)) { if (tick % 10 === 0) ctx.audio.play('hit'); }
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
      render() {
        const fx = Math.cos(me.heading), fz = Math.sin(me.heading);
        const tx = me.x - fx * 7.5, tz = me.z - fz * 7.5;
        cam.x += (tx - cam.x) * 0.12;
        cam.z += (tz - cam.z) * 0.12;
        cam.y += (3.6 - cam.y) * 0.1;
        r.begin({ eye: [cam.x, cam.y, cam.z], target: [me.x + fx * 5, 0.8, me.z + fz * 5], fov: 62, far: 260 }, api.view.aspect);
        drawScene(r, scene, track, cars);
      },
      hud(c) {
        hudText(c, `Kolo ${Math.min(LAPS, me.lap + 1)}/${LAPS}`, 16, 22);
        hudText(c, `${PLACE[place() - 1]} místo`, 16, 46, 'left', 15, place() === 1 ? '#FDE68A' : '#F8FAFC');
        hudText(c, formatTime(Math.round((raceTick * 1000) / 60)), W - 16, 22, 'right');
        hudText(c, `${Math.round((Math.abs(me.speed) / MAX_SPEED) * 90)} km/h`, W - 16, H - 22, 'right', 16);
        if (me.offroad) hudText(c, 'Mimo trať!', W / 2, H - 28, 'center', 15, '#FCA5A5');
        // Minimapa.
        const xs = track.pts.map((p) => p[0]), zs = track.pts.map((p) => p[1]);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
        const sc = 110 / Math.max(maxX - minX, maxZ - minZ);
        const ox = W - 130, oy = 44;
        c.fillStyle = 'rgba(2,6,23,0.55)';
        c.fillRect(ox - 8, oy - 8, (maxX - minX) * sc + 16, (maxZ - minZ) * sc + 16);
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

let attract: { track: Track; scene: Scene; cars: Car[]; r: Renderer3D; tick: number } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (!attract || attract.r !== r) {
      const track = createTrack('mestsky-okruh');
      attract = { track, scene: buildScene(r, track, 'mestsky'), cars: startGrid(track, 4), r, tick: 0 };
    }
    const a = attract;
    a.tick++;
    a.cars.forEach((c, k) => stepCar(c, aiControls(c, a.track, 0.8 + k * 0.04), a.track, a.tick));
    collide(a.cars);
    const lead = a.cars[0]!;
    r.setBackground('#93C5FD');
    r.setLight([-0.35, -1, -0.45], 1);
    r.setFog(60, 170);
    r.begin({ eye: [lead.x + Math.sin(time * 0.3) * 14, 9, lead.z + Math.cos(time * 0.3) * 14], target: [lead.x, 0.5, lead.z], fov: 55, far: 260 }, aspect);
    drawScene(r, a.scene, a.track, a.cars);
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchControls, touchHints };
