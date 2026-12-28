/**
 * Vlaštovka — šipky: nahoru / dolů = sklon, vlevo / vpravo = zatáčení.
 * Dotykem: drž prst — vlaštovka míří tam, kam ukazuješ.
 *
 * Fyzika klouzání: rychlost a výška se přelévají (stoupání brzdí, klesání
 * zrychluje), odpor vzduchu bere energii. Kroužky přidají rychlost,
 * termika zvedá. Svět se generuje po úsecích ze seedu hry.
 */

import {
  mount3DGame, hudText, withAttractRenderer, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Renderer3D, type TouchControls,
} from '@vevit-games/engine';
import { createFlight, createWorld, ensureWorld, STALL_SPEED, type Plane, type World } from '@vevit-games/rules/vlastovka';
import { createMeshes, drawWorld, mixPlane, prepare, type Meshes, type Trail } from './render.js';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 480;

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

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    prepare(r);
    const m = createMeshes(r);
    const flight = createFlight(ctx.seed);
    const s = flight.state;
    const p = s.plane;
    let before: Plane = { ...p };
    let trail: Trail[] = [];
    let rings: { x: number; y: number; z: number; age: number }[] = [];
    let crashed = 0;
    let spin = 0;
    let shift = 0;

    return {
      update() {
        if (api.isFinished()) return;
        for (const q of rings) q.age++;
        rings = rings.filter((q) => q.age < 24);
        if (crashed > 0) {
          // Po nárazu se vlaštovka přetočí a snese k zemi.
          before = { ...p };
          spin += 0.13;
          p.y = Math.max(0.12, p.y - 0.05);
          if (--crashed === 0) api.finish({ win: false, score: flight.score(), stats: { metry: Math.floor(-p.z), krouzky: s.rings } });
          return;
        }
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
        before = { ...p };
        for (const ev of flight.step({ turn, pitch: pitchTarget })) {
          if (ev.type === 'kruh') {
            ctx.audio.play('pickup', 1 + Math.min(5, ev.streak) * 0.08);
            rings.push({ x: ev.x, y: ev.y, z: ev.z, age: 0 });
            api.juice.float(W / 2, H * 0.36, ev.streak > 1 ? `+${25 + Math.min(4, ev.streak - 1) * 5} série ${ev.streak}` : '+25', herniPaleta.zluta, 22);
          }
          if (ev.type === 'brana') ctx.audio.play('whoosh');
          if (ev.type === 'naraz' || ev.type === 'pad') {
            crashed = 55;
            api.juice.shake(10, 0.4);
            api.juice.flash('#FFFFFF', 0.15);
            ctx.audio.play('hit');
          }
        }
        trail = [...trail, { x: p.x, y: p.y, z: p.z, roll: p.roll }].slice(ctx.theme.lowQuality ? -8 : -22);
        if (s.stall && api.ticks() % 30 === 0) ctx.audio.play('error');
        api.score(flight.score());
      },
      render(t, { alpha, dt }) {
        shift += ((ctx.theme.reducedMotion ? 0 : p.speed * 18) - shift) * (1 - Math.exp(-dt * 4));
        drawWorld(r, m, s.world, { plane: mixPlane(before, p, alpha), trail, time: t, gust: s.gust, spin, effects: !ctx.theme.lowQuality, rings }, api.view.aspect, shift);
      },
      hud(c) {
        hudText(c, `${Math.floor(-p.z)} m`, 16, 20);
        hudText(c, `◯ ${s.rings}`, 16, 42, 'left', 14, '#FEF08A');
        hudText(c, `${flight.score()}`, W - 16, 20, 'right');
        c.fillStyle = 'rgba(2,6,23,0.5)';
        c.beginPath(); c.roundRect(W - 136, 37, 120, 12, 6); c.fill();
        c.fillStyle = s.stall ? '#F87171' : p.speed > 0.5 ? herniPaleta.zelena : '#F8FAFC';
        c.beginPath(); c.roundRect(W - 134, 39, Math.max(8, 116 * ((p.speed - 0.1) / 0.65)), 8, 4); c.fill();
        // Výškoměr: kde je země a kde vlaštovka.
        c.fillStyle = 'rgba(2,6,23,0.5)'; c.beginPath(); c.roundRect(W - 24, 62, 8, 130, 4); c.fill();
        c.fillStyle = p.y < 1 ? '#F87171' : herniPaleta.zluta; c.beginPath(); c.arc(W - 20, 188 - (p.y / 9) * 122, 6, 0, Math.PI * 2); c.fill();
        if (Math.abs(s.gust) > 0.008) hudText(c, s.gust > 0 ? 'poryv →' : '← poryv', W / 2, 24, 'center', 14, '#E0F2FE');
        hudText(c, 'rychlost', W - 142, 43, 'right', 11, '#E2E8F0');
        if (p.speed < STALL_SPEED) hudText(c, 'Pád! Skloň nos dolů', W / 2, H - 30, 'center', 16, '#FCA5A5');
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
    const z = -((time * 9) % 400);
    if (!attractWorld || z > -1 || attractWorld.generated * 14 > -z + 200) attractWorld = createWorld('vlastovka-ukazka');
    ensureWorld(attractWorld, z);
    const at = (k: number): Plane => { const u = time - k; return { x: Math.sin(u * 0.7) * 3, y: 3 + Math.sin(u * 0.9), z: z + k * 9, speed: 0.3, pitch: Math.cos(u * 0.9) * 0.2, vx: Math.cos(u * 0.7) * 0.06, roll: Math.cos(u * 0.7) * 0.5 }; };
    prepare(r);
    drawWorld(r, attractMeshes!, attractWorld, { plane: at(0), trail: Array.from({ length: 20 }, (_, i) => at((19 - i) * 0.03)), time, gust: 0, spin: 0, effects: true, rings: [] }, aspect);
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchControls, touchHints };
