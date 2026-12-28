/**
 * Podzemí — ↑ ↓ krok, ← → otočka, Q / E úkrok, mezerník čekat.
 * Dotykem: levá / pravá třetina otáčí, střed nahoře krok vpřed, dole vzad.
 */

import {
  box, sphere, cylinder, cone, compose, mat4, mount3DGame, hudText, withAttractRenderer, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Keymap, type Renderer3D, type Mesh, type Vec3, type TouchControls,
} from '@vevit-games/engine';
import { createPodzemi, DIRS, scoreOf, type Action, type Monster, type Podzemi, type PodzemiState } from '@vevit-games/rules/podzemi';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 480;
const VIEW = 8;

export const keymap: Partial<Keymap> = { l: ['KeyQ'], r: ['KeyE'], a: ['Space'] };
export const controlHints = [
  { action: 'up', label: 'Krok vpřed / vzad', keys: '↑ ↓' },
  { action: 'left', label: 'Otočit se', keys: '← →' },
  { action: 'l', label: 'Úkrok', keys: 'Q / E' },
  { action: 'pointer', label: 'Třetiny obrazovky: otočka, krok', keys: 'tap' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'] },
  right: [
    { action: 'l', label: 'Úkrok vlevo', icon: '⇤' },
    { action: 'r', label: 'Úkrok vpravo', icon: '⇥' },
    { action: 'a', label: 'Čekat', icon: '…' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'střed = krok, kraj = otočka' },
];

interface Meshes { wall: Mesh; tile: Mesh; ball: Mesh; cube: Mesh; disc: Mesh; cone: Mesh; potion: Mesh }

function createMeshes(r: Renderer3D): Meshes {
  return { wall: r.createMesh(box(1, 1, 1)), tile: r.createMesh(box(1, 0.05, 1)), ball: r.createMesh(sphere(0.5, 1)), cube: r.createMesh(box(1, 1, 1)), disc: r.createMesh(cylinder(0.14, 0.03, 10)), cone: r.createMesh(cone(0.25, 0.4, 8)), potion: r.createMesh(cylinder(0.09, 0.22, 8)) };
}

const MONSTER_COLOR: Record<Monster['kind'], string> = { slizak: '#4ADE80', netopyr: '#A78BFA', kostlivec: '#E7E5E4', golem: '#78716C' };

function drawMonster(r: Renderer3D, m: Meshes, mon: Monster, x: number, z: number, t: number, cam: [number, number]): void {
  const local = mat4();
  const toCam = Math.atan2(cam[0] - x, cam[1] - z);
  const ex = Math.sin(toCam), ez = Math.cos(toCam);
  const color = MONSTER_COLOR[mon.kind];
  let eyeY = 0.4;
  let eyeR = 0.2;
  if (mon.kind === 'slizak') {
    const s = 1 + Math.sin(t * 5 + mon.id) * 0.08;
    r.draw(m.ball, compose(local, [x, 0.2, z], [0, 0, 0], [0.62 * s, 0.42 / s, 0.62 * s]), { color, alpha: 0.85 });
    eyeY = 0.28; eyeR = 0.28;
  } else if (mon.kind === 'netopyr') {
    const y = 0.6 + Math.sin(t * 4 + mon.id) * 0.08;
    r.draw(m.ball, compose(local, [x, y, z], [0, 0, 0], 0.32), { color });
    const flap = Math.sin(t * 18) * 0.5;
    r.draw(m.cube, compose(local, [x + ez * 0.25, y, z - ex * 0.25], [0, toCam, flap], [0.4, 0.03, 0.22]), { color: '#4C1D95' });
    r.draw(m.cube, compose(local, [x - ez * 0.25, y, z + ex * 0.25], [0, toCam, -flap], [0.4, 0.03, 0.22]), { color: '#4C1D95' });
    eyeY = y + 0.03; eyeR = 0.15;
  } else if (mon.kind === 'kostlivec') {
    r.draw(m.cube, compose(local, [x, 0.4, z], [0, toCam, 0], [0.32, 0.55, 0.18]), { color });
    r.draw(m.ball, compose(local, [x, 0.8, z], [0, 0, 0], 0.26), { color });
    eyeY = 0.82; eyeR = 0.13;
  } else {
    r.draw(m.cube, compose(local, [x, 0.45, z], [0, toCam, 0], [0.7, 0.85, 0.5]), { color });
    eyeY = 0.7; eyeR = 0.36;
  }
  for (const side of [-1, 1]) {
    r.draw(m.ball, compose(local, [x + ex * eyeR + ez * side * 0.07, eyeY, z + ez * eyeR - ex * side * 0.07], [0, 0, 0], 0.06), { color: '#F87171', emissive: true });
  }
  // Ukazatel zdraví nad hlavou.
  if (mon.hp < mon.maxHp) r.draw(m.cube, compose(local, [x, eyeY + 0.35, z], [0, toCam, 0], [0.5 * (mon.hp / mon.maxHp), 0.04, 0.02]), { color: '#EF4444', emissive: true });
}

function drawDungeon(r: Renderer3D, m: Meshes, s: PodzemiState, cx: number, cz: number, t: number, monPos: Map<number, [number, number]>): void {
  const local = mat4();
  const walls: number[] = [], floors: number[] = [], ceils: number[] = [];
  const x0 = Math.max(0, Math.floor(cx) - VIEW), x1 = Math.min(s.w - 1, Math.floor(cx) + VIEW);
  const y0 = Math.max(0, Math.floor(cz) - VIEW), y1 = Math.min(s.h - 1, Math.floor(cz) + VIEW);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const ch = s.map[y]![x]!;
    if (ch === '#') walls.push(...compose(local, [x + 0.5, 0.5, y + 0.5], [0, 0, 0], [1, 1.02, 1]));
    else {
      floors.push(...compose(local, [x + 0.5, -0.025, y + 0.5]));
      ceils.push(...compose(local, [x + 0.5, 1.02, y + 0.5]));
      if (ch === '>') r.draw(m.cone, compose(local, [x + 0.5, 0.45 + Math.sin(t * 3) * 0.06, y + 0.5], [Math.PI, t, 0]), { color: '#38BDF8', emissive: true });
      const item = s.items.get(y * s.w + x);
      if (item === 'zlato') r.draw(m.disc, compose(local, [x + 0.5, 0.18, y + 0.5], [Math.PI / 2, t * 2, 0]), { color: '#FACC15', emissive: true });
      if (item === 'lektvar') r.draw(m.potion, compose(local, [x + 0.5, 0.12, y + 0.5]), { color: '#F43F5E', emissive: true });
      if (item === 'mec') r.draw(m.cube, compose(local, [x + 0.5, 0.3, y + 0.5], [0, t, 0.3], [0.05, 0.5, 0.08]), { color: '#E2E8F0', emissive: true });
      if (item === 'stit') r.draw(m.disc, compose(local, [x + 0.5, 0.3, y + 0.5], [Math.PI / 2, t, 0], [1.8, 1, 1.8]), { color: '#60A5FA', emissive: true });
    }
  }
  r.drawInstanced(m.wall, new Float32Array(walls), { color: '#57534E' });
  r.drawInstanced(m.tile, new Float32Array(floors), { color: '#292524' });
  r.drawInstanced(m.tile, new Float32Array(ceils), { color: '#1C1917' });
  for (const mon of s.monsters) {
    const p = monPos.get(mon.id) ?? [mon.x + 0.5, mon.y + 0.5];
    if (Math.abs(p[0] - cx) > VIEW || Math.abs(p[1] - cz) > VIEW) continue;
    drawMonster(r, m, mon, p[0], p[1], t, [cx, cz]);
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    r.setBackground('#050407');
    r.setFog(1.2, 7.5);
    r.setLight([-0.2, -1, -0.3], 0.9);
    const m = createMeshes(r);
    const game: Podzemi = createPodzemi(ctx.seed);
    const s = game.state;
    const cam = { x: s.px + 0.5, z: s.py + 0.5, yaw: 0 };
    const yawFor = (d: number): number => Math.atan2(DIRS[d]![0], DIRS[d]![1]);
    cam.yaw = yawFor(s.dir);
    let targetYaw = cam.yaw;
    const monPos = new Map<number, [number, number]>();
    let log: string[] = ['Najdi schody dolů (modrá šipka).'];
    let hurt = 0;
    let bump = 0;
    let lastFloor = s.floor;
    let dead = 0;

    const say = (msg: string): void => { log = [msg, ...log].slice(0, 3); };
    const act = (a: Action): void => {
      const before = s.dir;
      for (const ev of game.act(a)) {
        if (ev.type === 'krok') ctx.audio.play('tick');
        if (ev.type === 'naraz') { bump = 8; ctx.audio.play('error'); }
        if (ev.type === 'utok') { ctx.audio.play('hit'); api.juice.shake(3); say(ev.kill ? `Příšera padla! (${ev.dmg})` : `Zásah za ${ev.dmg}.`); if (ev.kill) api.juice.float(W / 2, H / 2 - 40, '+20', herniPaleta.zluta, 22); }
        if (ev.type === 'zraneni') { hurt = 14; ctx.audio.play('lose'); api.juice.shake(5); say(`Dostal jsi ránu za ${ev.dmg}.`); }
        if (ev.type === 'predmet') { ctx.audio.play('pickup'); say({ lektvar: 'Lektvar: +6 zdraví.', zlato: 'Zlaťáky!', mec: 'Lepší meč: útok +1.', stit: 'Štít: obrana +1.' }[ev.item]); }
        if (ev.type === 'uroven') { ctx.audio.play('levelUp'); say('Zkušenosti: útok +1, zdraví +3.'); }
        if (ev.type === 'schody') { ctx.audio.play('levelUp'); }
        if (ev.type === 'smrt') { dead = 80; say('Padl jsi…'); }
      }
      if (s.dir !== before) {
        let d = yawFor(s.dir) - targetYaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        targetYaw += d;
      }
      if (s.floor !== lastFloor) {
        lastFloor = s.floor;
        cam.x = s.px + 0.5; cam.z = s.py + 0.5;
        targetYaw = cam.yaw = yawFor(s.dir);
        monPos.clear();
        api.juice.flash('#000000', 0.4);
        say(`Patro ${s.floor}.`);
      }
      api.score(scoreOf(s));
    };

    return {
      update() {
        if (api.isFinished()) return;
        if (dead > 0) { if (--dead === 0) api.finish({ win: false, score: scoreOf(s), stats: { patro: s.floor, zabito: s.kills } }); return; }
        // Dokud kamera dojíždí, nový vstup se nebere (tah = jeden krok).
        const moving = Math.hypot(cam.x - (s.px + 0.5), cam.z - (s.py + 0.5)) > 0.08 || Math.abs(cam.yaw - targetYaw) > 0.08;
        if (!moving) {
          const input = ctx.input;
          if (input.repeated('up')) act('vpred');
          else if (input.repeated('down')) act('vzad');
          else if (input.pressed('left')) act('otocL');
          else if (input.pressed('right')) act('otocP');
          else if (input.repeated('l')) act('vlevo');
          else if (input.repeated('r')) act('vpravo');
          else if (input.pressed('a')) act('cekat');
          const p = input.pointer;
          if (p.released) {
            if (p.x < W / 3) act('otocL');
            else if (p.x > (W * 2) / 3) act('otocP');
            else act(p.y > H * 0.7 ? 'vzad' : 'vpred');
          }
        }
        cam.x += (s.px + 0.5 - cam.x) * 0.25;
        cam.z += (s.py + 0.5 - cam.z) * 0.25;
        cam.yaw += (targetYaw - cam.yaw) * 0.25;
        for (const mon of s.monsters) {
          const p = monPos.get(mon.id) ?? [mon.x + 0.5, mon.y + 0.5];
          p[0] += (mon.x + 0.5 - p[0]) * 0.2;
          p[1] += (mon.y + 0.5 - p[1]) * 0.2;
          monPos.set(mon.id, p);
        }
        if (hurt > 0) hurt--;
        if (bump > 0) bump--;
      },
      render(t) {
        const fx = Math.sin(cam.yaw), fz = Math.cos(cam.yaw);
        const shake = bump > 0 ? Math.sin(bump * 2) * 0.02 : 0;
        const eye: Vec3 = [cam.x - fx * 0.3 + shake, 0.52 + Math.sin(t * 2) * 0.008, cam.z - fz * 0.3];
        r.begin({ eye, target: [eye[0] + fx, 0.5, eye[2] + fz], fov: 70, near: 0.05, far: 12 }, api.view.aspect);
        drawDungeon(r, m, s, cam.x, cam.z, t, monPos);
      },
      hud(c) {
        if (hurt > 0) { c.fillStyle = `rgba(220,38,38,${hurt / 40})`; c.fillRect(0, 0, W, H); }
        // Zdraví.
        c.fillStyle = 'rgba(2,6,23,0.7)';
        c.fillRect(14, 14, 184, 18);
        c.fillStyle = s.hp / s.maxHp < 0.3 ? '#EF4444' : '#22C55E';
        c.fillRect(16, 16, 180 * (s.hp / s.maxHp), 14);
        hudText(c, `${s.hp}/${s.maxHp}`, 106, 23, 'center', 12);
        hudText(c, `Patro ${s.floor} · ⚔ ${s.atk} · 🛡 ${s.def} · ◎ ${s.gold}`, 16, 48, 'left', 13, '#E2E8F0');
        log.forEach((line, k) => hudText(c, line, 16, H - 20 - k * 20, 'left', 13, k ? 'rgba(226,232,240,0.55)' : '#F8FAFC'));
        // Minimapa probádaného.
        const cell = Math.min(7, Math.floor(150 / s.w));
        const mx = W - s.w * cell - 14, my = 14;
        c.fillStyle = 'rgba(2,6,23,0.7)';
        c.fillRect(mx - 4, my - 4, s.w * cell + 8, s.h * cell + 8);
        for (const i of s.seen) {
          const x = i % s.w, y = Math.floor(i / s.w);
          const ch = s.map[y]![x]!;
          c.fillStyle = ch === '#' ? '#57534E' : ch === '>' ? '#38BDF8' : '#1F2937';
          c.fillRect(mx + x * cell, my + y * cell, cell, cell);
        }
        c.fillStyle = '#FACC15';
        c.beginPath();
        const [dx, dy] = DIRS[s.dir]!;
        const pcx = mx + (s.px + 0.5) * cell, pcy = my + (s.py + 0.5) * cell;
        c.moveTo(pcx + dx * cell, pcy + dy * cell);
        c.lineTo(pcx - dy * cell * 0.6 - dx * cell * 0.4, pcy + dx * cell * 0.6 - dy * cell * 0.4);
        c.lineTo(pcx + dy * cell * 0.6 - dx * cell * 0.4, pcy - dx * cell * 0.6 - dy * cell * 0.4);
        c.fill();
        for (const mon of s.monsters) if (s.seen.has(mon.y * s.w + mon.x) && Math.abs(mon.x - s.px) + Math.abs(mon.y - s.py) <= 4) { c.fillStyle = '#F87171'; c.fillRect(mx + mon.x * cell + 1, my + mon.y * cell + 1, cell - 2, cell - 2); }
      },
    };
  });
}

let attract: Podzemi | null = null;
let attractMeshes: Meshes | null = null;
let attractR: Renderer3D | null = null;
export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (attractR !== r) { attractR = r; attractMeshes = createMeshes(r); }
    attract ??= createPodzemi('ukazka');
    const s = attract.state;
    const yaw = time * 0.35;
    r.setBackground('#050407');
    r.setLight([-0.2, -1, -0.3], 0.9);
    r.setFog(1.2, 7.5);
    const cx = s.px + 0.5, cz = s.py + 0.5;
    r.begin({ eye: [cx, 0.52, cz], target: [cx + Math.sin(yaw), 0.5, cz + Math.cos(yaw)], fov: 70, near: 0.05, far: 12 }, aspect);
    drawDungeon(r, attractMeshes!, s, cx, cz, time, new Map());
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
