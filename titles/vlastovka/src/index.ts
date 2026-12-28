/**
 * Vlaštovka — šipky: nahoru / dolů = sklon, vlevo / vpravo = zatáčení.
 * Dotykem: drž prst — vlaštovka míří tam, kam ukazuješ.
 *
 * Fyzika klouzání: rychlost a výška se přelévají (stoupání brzdí, klesání
 * zrychluje), odpor vzduchu bere energii. Kroužky přidají rychlost,
 * termika zvedá. Svět se generuje po úsecích ze seedu hry.
 */

import {
  box, cylinder, cone, sphere, triangles, compose, mat4, mount3DGame, hudText, withAttractRenderer, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Renderer3D, type Mesh, type Vec3, type TouchControls,
} from '@vevit-games/engine';
import { createRng, type Rng } from '@vevit-games/engine/core';
import { hitsGate } from '@vevit-games/rules/vlastovka';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 480;
const CHUNK = 14;
const XMAX = 6;
const YMAX = 9;
const G = 0.0055;
const DRAG = 0.008;

export const controlHints = [
  { action: 'up', label: 'Sklon nahoru / dolů', keys: '↑ ↓' },
  { action: 'left', label: 'Zatáčení', keys: '← →' },
  { action: 'pointer', label: 'Drž prst tam, kam má letět', keys: 'dotyk' },
];

export const touchControls: TouchControls = {
  right: { dirs: ['left', 'right', 'up', 'down'], diagonals: true },
};

export const touchHints = [
  { action: 'pointer', keys: 'drž prst ve hře', label: 'vlaštovka letí za ním' },
];

type Kind = 'kruh' | 'vez' | 'brana' | 'termika' | 'balon';
interface Obstacle { kind: Kind; x: number; y: number; z: number; h: number; done: boolean; color: string }

interface Meshes { plane: Mesh; ground: Mesh; tower: Mesh; bead: Mesh; thermal: Mesh; balloon: Mesh; tree: Mesh; trunk: Mesh; bar: Mesh; shadow: Mesh }

function createMeshes(r: Renderer3D): Meshes {
  const nose: Vec3 = [0, 0, -0.55];
  return {
    plane: r.createMesh(triangles([
      [nose, [-0.42, 0.04, 0.35], [0, 0, 0.3]],
      [nose, [0, 0, 0.3], [0.42, 0.04, 0.35]],
      [nose, [0, 0, 0.3], [0, -0.12, 0.28]],
    ])),
    ground: r.createMesh(box(1, 1, 1)),
    tower: r.createMesh(box(1, 1, 1)),
    bead: r.createMesh(sphere(0.09, 0)),
    thermal: r.createMesh(cylinder(1.1, 1, 14)),
    balloon: r.createMesh(sphere(0.5, 1)),
    tree: r.createMesh(cone(0.6, 1.6, 7)),
    trunk: r.createMesh(cylinder(0.12, 0.5, 5)),
    bar: r.createMesh(box(1, 0.25, 0.3)),
    shadow: r.createMesh(cylinder(0.35, 0.01, 10)),
  };
}

function genChunk(rng: Rng, index: number): Obstacle[] {
  const z = -(index * CHUNK + CHUNK);
  const out: Obstacle[] = [];
  if (index < 2) return [{ kind: 'kruh', x: 0, y: 3, z, h: 0, done: false, color: '' }];
  const hard = Math.min(1, index / 60);
  const roll = rng.next();
  if (roll < 0.3) out.push({ kind: 'kruh', x: rng.range(-4, 4), y: rng.range(1.6, 6.5), z, h: 0, done: false, color: '' });
  else if (roll < 0.45) out.push({ kind: 'termika', x: rng.range(-4, 4), y: 0, z, h: YMAX, done: false, color: '' });
  else if (roll < 0.7) {
    const n = 1 + Math.floor(rng.next() * (1 + hard * 2.5));
    for (let k = 0; k < n; k++) out.push({ kind: 'vez', x: rng.range(-5, 5), y: 0, z: z + rng.range(-3, 3), h: rng.range(2.5, 4.5 + hard * 3), done: false, color: '' });
    if (rng.chance(0.5)) out.push({ kind: 'kruh', x: rng.range(-4, 4), y: rng.range(2, 6), z: z - 6, h: 0, done: false, color: '' });
  } else if (roll < 0.85) {
    out.push({ kind: 'brana', x: 0, y: 0, z, h: rng.range(2.4, 5.2), done: false, color: '' });
  } else {
    const n = 2 + Math.floor(hard * 4);
    for (let k = 0; k < n; k++) out.push({ kind: 'balon', x: rng.range(-5, 5), y: rng.range(1.5, 7), z: z + rng.range(-5, 5), h: 0, done: false, color: rng.pick([herniPaleta.cervena, herniPaleta.zluta, herniPaleta.fialova, herniPaleta.oranzova]) });
  }
  return out;
}

interface World { obstacles: Obstacle[]; trees: number[]; generated: number; rng: Rng }

function ensure(world: World, z: number): void {
  while (-world.generated * CHUNK > z - 90) {
    world.obstacles.push(...genChunk(world.rng, world.generated));
    for (let k = 0; k < 5; k++) {
      const side = world.rng.chance(0.5) ? -1 : 1;
      world.trees.push(side * world.rng.range(XMAX + 1.5, XMAX + 9), -(world.generated * CHUNK + world.rng.range(0, CHUNK)), world.rng.range(0.7, 1.4));
    }
    world.generated++;
  }
  world.obstacles = world.obstacles.filter((o) => o.z < z + 12);
  while (world.trees.length && world.trees[1]! > z + 12) world.trees.splice(0, 3);
}

interface Plane { x: number; y: number; z: number; speed: number; pitch: number; vx: number; roll: number }

function drawWorld(r: Renderer3D, m: Meshes, world: World, p: Plane, t: number): void {
  const local = mat4();
  // Pole pod tratí v pruzích.
  const g0 = Math.floor(p.z / 6) * 6;
  for (let k = -2; k < 18; k++) {
    const zz = g0 - k * 6;
    const stripe = Math.abs(Math.floor(zz / 6)) % 2;
    r.draw(m.ground, compose(local, [0, -0.5, zz], [0, 0, 0], [60, 1, 6]), { color: stripe ? '#65A30D' : '#4D7C0F' });
    r.draw(m.ground, compose(local, [0, -0.49, zz], [0, 0, 0], [XMAX * 2 + 1, 1, 6]), { color: stripe ? '#84CC16' : '#73B512' });
  }
  const trees: number[] = [], trunks: number[] = [];
  for (let i = 0; i < world.trees.length; i += 3) {
    const [x, z, s] = [world.trees[i]!, world.trees[i + 1]!, world.trees[i + 2]!];
    trees.push(...compose(local, [x, 0.5 * s + 0.8 * s, z], [0, 0, 0], s));
    trunks.push(...compose(local, [x, 0.25 * s, z], [0, 0, 0], s));
  }
  if (trees.length) { r.drawInstanced(m.tree, new Float32Array(trees), { color: '#166534' }); r.drawInstanced(m.trunk, new Float32Array(trunks), { color: '#713F12' }); }
  for (const o of world.obstacles) {
    if (o.kind === 'vez') r.draw(m.tower, compose(local, [o.x, o.h / 2, o.z], [0, 0, 0], [1.2, o.h, 1.2]), { color: '#A8A29E' });
    if (o.kind === 'brana') {
      r.draw(m.tower, compose(local, [-XMAX - 0.4, YMAX / 2, o.z], [0, 0, 0], [0.8, YMAX, 0.8]), { color: '#B45309' });
      r.draw(m.tower, compose(local, [XMAX + 0.4, YMAX / 2, o.z], [0, 0, 0], [0.8, YMAX, 0.8]), { color: '#B45309' });
      r.draw(m.bar, compose(local, [0, o.h, o.z], [0, 0, 0], [XMAX * 2 + 1, 1, 1]), { color: herniPaleta.cervena });
      r.draw(m.bar, compose(local, [0, o.h + 1.7, o.z], [0, 0, 0], [XMAX * 2 + 1, 1, 1]), { color: herniPaleta.cervena });
    }
    if (o.kind === 'balon' && !o.done) {
      r.draw(m.balloon, compose(local, [o.x, o.y + Math.sin(t * 1.5 + o.z) * 0.15, o.z]), { color: o.color });
    }
    if (o.kind === 'kruh' && !o.done) {
      const beads: number[] = [];
      for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 + t; beads.push(...compose(local, [o.x + Math.cos(a) * 0.9, o.y + Math.sin(a) * 0.9, o.z])); }
      r.drawInstanced(m.bead, new Float32Array(beads), { color: herniPaleta.zluta, emissive: true });
    }
  }
  for (const o of world.obstacles) if (o.kind === 'termika') r.draw(m.thermal, compose(local, [o.x, YMAX / 2, o.z], [0, t, 0], [1, YMAX, 1]), { color: '#FDE68A', alpha: 0.18, emissive: true });
  r.draw(m.shadow, compose(local, [p.x, 0.02, p.z], [0, 0, 0], [1, 1, 1.4]), { color: '#000000', alpha: 0.25 });
  r.draw(m.plane, compose(local, [p.x, p.y, p.z], [p.pitch, 0, -p.roll], 1), { color: '#F8FAFC' });
}

const cameraFor = (p: Plane): { eye: Vec3; target: Vec3; fov: number; far: number } => ({ eye: [p.x * 0.7, p.y + 1.2, p.z + 4.3], target: [p.x * 0.85, p.y + 0.1, p.z - 5], fov: 62, far: 120 });

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    r.setBackground('#8FCBEA');
    r.setFog(45, 95);
    const m = createMeshes(r);
    const world: World = { obstacles: [], trees: [], generated: 0, rng: ctx.rng.fork('svet') };
    const p: Plane = { x: 0, y: 3, z: 0, speed: 0.28, pitch: 0, vx: 0, roll: 0 };
    let rings = 0;
    let lift = 0;
    let crashed = 0;
    const score = (): number => Math.floor(-p.z / 5) + rings * 25;
    ensure(world, 0);

    return {
      update() {
        if (api.isFinished()) return;
        if (crashed > 0) { if (--crashed === 0) api.finish({ win: false, score: score(), stats: { metry: Math.floor(-p.z), krouzky: rings } }); return; }
        const input = ctx.input;
        let pitchTarget = -0.02;
        let turn = 0;
        if (input.held('up')) pitchTarget = 0.42;
        if (input.held('down')) pitchTarget = -0.55;
        if (input.held('left')) turn = -1;
        if (input.held('right')) turn = 1;
        const ptr = input.pointer;
        if (ptr.down) {
          turn = Math.max(-1, Math.min(1, (ptr.x - W / 2) / (W * 0.3)));
          pitchTarget = Math.max(-0.55, Math.min(0.42, ((H * 0.45 - ptr.y) / (H * 0.4)) * 0.5));
        }
        p.pitch += (pitchTarget - p.pitch) * 0.08;
        p.vx += (turn * 0.11 - p.vx) * 0.1;
        p.roll += (turn * 0.6 - p.roll) * 0.1;
        const from = { y: p.y, z: p.z };
        // Energie: stoupání brzdí, klesání zrychluje, odpor vzduchu bere.
        p.speed += -G * Math.sin(p.pitch) * 4 - DRAG * p.speed * p.speed;
        p.speed = Math.max(0.1, Math.min(0.75, p.speed));
        const stall = p.speed < 0.16;
        const climb = p.speed * Math.sin(p.pitch) - (stall ? 0.03 : 0);
        p.y += climb + lift;
        lift *= 0.94;
        p.z -= p.speed * Math.cos(p.pitch) + 0.06;
        p.x += p.vx;
        if (Math.abs(p.x) > XMAX) { p.x = Math.sign(p.x) * XMAX; p.vx = 0; }
        if (p.y > YMAX) { p.y = YMAX; p.pitch = Math.min(p.pitch, 0); }
        ensure(world, p.z);
        const crash = (): void => {
          crashed = 50;
          api.juice.shake(10, 0.4);
          api.juice.flash('#FFFFFF', 0.15);
          ctx.audio.play('hit');
        };
        if (p.y < 0.15) { crash(); return; }
        for (const o of world.obstacles) {
          const dz = Math.abs(o.z - p.z);
          if (o.kind === 'vez' && dz < 0.75 && Math.abs(o.x - p.x) < 0.8 && p.y < o.h + 0.1) { crash(); return; }
          if (o.kind === 'brana' && hitsGate(from, p, o.h, o.z)) { crash(); return; }
          if (o.kind === 'balon' && !o.done && Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) < 0.7) { o.done = true; crash(); return; }
          if (o.kind === 'termika' && Math.hypot(o.x - p.x, o.z - p.z) < 1.1) lift = Math.max(lift, 0.11);
          if (o.kind === 'kruh' && !o.done && dz < 0.45 && Math.hypot(o.x - p.x, o.y - p.y) < 0.95) {
            o.done = true;
            rings++;
            p.speed = Math.min(0.75, p.speed + 0.09);
            ctx.audio.play('pickup');
            api.juice.float(W / 2, H * 0.4, '+25', herniPaleta.zluta, 22);
          }
          if (o.kind === 'brana' && !o.done && o.z > p.z) { o.done = true; ctx.audio.play('tick'); }
        }
        if (stall && api.ticks() % 30 === 0) ctx.audio.play('error');
        api.score(score());
      },
      render(t) {
        r.begin(cameraFor(p), api.view.aspect);
        drawWorld(r, m, world, p, t);
      },
      hud(c) {
        hudText(c, `${Math.floor(-p.z)} m`, 16, 20);
        hudText(c, `◯ ${rings}`, 16, 42, 'left', 14, '#FEF08A');
        hudText(c, `${score()}`, W - 16, 20, 'right');
        c.fillStyle = 'rgba(2,6,23,0.5)';
        c.fillRect(W - 136, 38, 120, 10);
        c.fillStyle = p.speed < 0.18 ? '#F87171' : '#F8FAFC';
        c.fillRect(W - 135, 39, 118 * ((p.speed - 0.1) / 0.65), 8);
        hudText(c, 'rychlost', W - 142, 43, 'right', 11, '#E2E8F0');
        if (p.speed < 0.17) hudText(c, 'Pád! Skloň nos dolů', W / 2, H - 30, 'center', 16, '#FCA5A5');
        else if (-p.z < 30) hudText(c, 'Stoupání brzdí, klesání zrychluje', W / 2, H - 30, 'center', 14, '#F8FAFC');
      },
    };
  });
}

let attractWorld: World | null = null;
let attractMeshes: Meshes | null = null;
let attractR: Renderer3D | null = null;
export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (attractR !== r) { attractR = r; attractMeshes = createMeshes(r); }
    attractWorld ??= { obstacles: [], trees: [], generated: 0, rng: createRng('vlastovka-ukazka') };
    const z = -((time * 6) % 400);
    if (z > -1) { attractWorld = { obstacles: [], trees: [], generated: 0, rng: createRng('vlastovka-ukazka') }; }
    ensure(attractWorld, z);
    const p: Plane = { x: Math.sin(time * 0.7) * 3, y: 3 + Math.sin(time * 0.9), z, speed: 0.3, pitch: Math.cos(time * 0.9) * 0.2, vx: 0, roll: Math.cos(time * 0.7) * 0.4 };
    r.setBackground('#8FCBEA');
    r.setLight([-0.35, -1, -0.45], 1);
    r.setFog(45, 95);
    r.begin(cameraFor(p), aspect);
    drawWorld(r, attractMeshes!, attractWorld, p, time);
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchControls, touchHints };
