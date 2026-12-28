/**
 * Podzemí — ↑ ↓ krok, ← → otočka, Q / E úkrok, mezerník čekat.
 * Dotykem: levá / pravá třetina otáčí, střed nahoře krok vpřed, dole vzad.
 */

import {
  mount3DGame, project, hudText, withAttractRenderer, herniPaleta,
  type GameContext, type GameInstance, type GameModule, type Keymap, type Renderer3D, type Vec3, type TouchControls,
} from '@vevit-games/engine';
import { createPodzemi, DIRS, scoreOf, type Action, type Podzemi } from '@vevit-games/rules/podzemi';
import { manifest } from './manifest.js';
import { createMeshes, drawDungeon, prepare, type Meshes, type Mood, type Spark } from './render.js';

export { manifest };

const W = 720;
const H = 480;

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

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    prepare(r);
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
    /** Poslední útok a zásah každé příšery v krocích, pro pohyb těla. */
    const moods = new Map<number, Mood>();
    let sparks: Spark[] = [];
    let weapon = 0;
    let walk = 0;
    let before = { x: cam.x, z: cam.z, yaw: cam.yaw };
    const seen = new Map<number, [number, number, number]>();
    const burst = (x: number, y: number, z: number, color: string, count: number): void => {
      if (ctx.theme.lowQuality) count = Math.ceil(count / 3);
      for (let k = 0; k < count; k++) { const a = (k / count) * Math.PI * 2, v = 0.012 + (k % 4) * 0.006; sparks.push({ x, y, z, vx: Math.cos(a) * v, vy: 0.02 + (k % 3) * 0.012, vz: Math.sin(a) * v, age: 0, life: 26 + (k % 5) * 3, color }); }
    };
    /** Číslo nad příšerou tam, kde ji hráč vidí. */
    const floatAt = (id: number, text: string, color: string, size: number): void => {
      const at = seen.get(id);
      const p = at && project(r.viewProj, [at[0], at[1], at[2]], W, H);
      api.juice.float(p ? Math.max(60, Math.min(W - 60, p.x)) : W / 2, p ? Math.max(70, Math.min(H - 90, p.y)) : H / 2, text, color, size);
    };

    const say = (msg: string): void => { log = [msg, ...log].slice(0, 3); };
    const act = (a: Action): void => {
      const dir = s.dir;
      for (const mon of s.monsters) seen.set(mon.id, [mon.x + 0.5, 0.8, mon.y + 0.5]);
      for (const ev of game.act(a)) {
        if (ev.type === 'krok') ctx.audio.play('tick');
        if (ev.type === 'naraz') { bump = 8; ctx.audio.play('error'); }
        if (ev.type === 'utok') { ctx.audio.play('hit'); weapon = 1; api.juice.shake(3); moods.set(ev.id, { lunge: 0, hurt: 1 }); floatAt(ev.id, `−${ev.dmg}`, '#FFFFFF', 26); { const at = seen.get(ev.id); if (at) burst(at[0], 0.5, at[2], ev.kill ? '#FFC24B' : '#FF8A7A', ev.kill ? 34 : 12); } if (ev.kill) ctx.audio.play('explode', 1.4); say(ev.kill ? `Příšera padla! (${ev.dmg})` : `Zásah za ${ev.dmg}.`); if (ev.kill) api.juice.float(W / 2, H / 2 - 90, '+20', herniPaleta.zluta, 22); }
        if (ev.type === 'zraneni') { hurt = 14; ctx.audio.play('explode', 0.8); moods.set(ev.id, { lunge: 1, hurt: moods.get(ev.id)?.hurt ?? 0 }); api.juice.shake(5); say(`Dostal jsi ránu za ${ev.dmg}.`); }
        if (ev.type === 'predmet') { ctx.audio.play(ev.item === 'zlato' ? 'coin' : 'pickup'); burst(s.px + 0.5, 0.3, s.py + 0.5, ev.item === 'lektvar' ? '#FF7A93' : '#FFD75E', 14); say({ lektvar: 'Lektvar: +6 zdraví.', zlato: 'Zlaťáky!', mec: 'Lepší meč: útok +1.', stit: 'Štít: obrana +1.' }[ev.item]); }
        if (ev.type === 'uroven') { ctx.audio.play('levelUp'); say('Zkušenosti: útok +1, zdraví +3.'); }
        if (ev.type === 'schody') { ctx.audio.play('levelUp'); }
        if (ev.type === 'smrt') { dead = 80; say('Padl jsi…'); }
      }
      if (s.dir !== dir) {
        let d = yawFor(s.dir) - targetYaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        targetYaw += d;
      }
      if (s.floor !== lastFloor) {
        lastFloor = s.floor;
        cam.x = s.px + 0.5; cam.z = s.py + 0.5;
        targetYaw = cam.yaw = yawFor(s.dir);
        before = { x: cam.x, z: cam.z, yaw: cam.yaw };
        monPos.clear();
        moods.clear();
        sparks = [];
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
        before = { x: cam.x, z: cam.z, yaw: cam.yaw };
        if (Math.hypot(s.px + 0.5 - cam.x, s.py + 0.5 - cam.z) > 0.04) walk += 0.09;
        if (weapon > 0) weapon = Math.max(0, weapon - 0.075);
        for (const q of moods.values()) { q.lunge = Math.max(0, q.lunge - 0.07); q.hurt = Math.max(0, q.hurt - 0.09); }
        for (const q of sparks) { q.age++; q.vy -= 0.0022; q.x += q.vx; q.y = Math.max(0.02, q.y + q.vy); q.z += q.vz; }
        sparks = sparks.filter((q) => q.age < q.life);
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
      render(t, { alpha }) {
        const mix = (a: number, b: number): number => a + (b - a) * alpha;
        const yaw = mix(before.yaw, cam.yaw);
        const fx = Math.sin(yaw), fz = Math.cos(yaw);
        const calm = ctx.theme.reducedMotion;
        const shake = bump > 0 && !calm ? Math.sin(bump * 2) * 0.02 : 0;
        const bob = calm ? 0 : Math.abs(Math.sin(walk * Math.PI)) * 0.022;
        const eye: Vec3 = [mix(before.x, cam.x) - fx * 0.3 + shake, 0.53 + bob, mix(before.z, cam.z) - fz * 0.3];
        drawDungeon(r, m, { state: s, camera: { eye, target: [eye[0] + fx, eye[1] - 0.04, eye[2] + fz], fov: 72, near: 0.05, far: 14 }, aspect: api.view.aspect, time: t, monPos, moods, sparks, weapon, walk: calm ? 0 : walk, calm, lights: ctx.theme.lowQuality ? 3 : 6 });
      },
      hud(c) {
        if (hurt > 0) { c.fillStyle = `rgba(220,38,38,${hurt / 40})`; c.fillRect(0, 0, W, H); }
        // Ztmavení okrajů.
        const v = c.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, W * 0.62); v.addColorStop(0, 'rgba(4,2,8,0)'); v.addColorStop(1, 'rgba(4,2,8,0.55)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
        // Zdraví.
        c.fillStyle = 'rgba(2,6,23,0.7)';
        c.beginPath(); c.roundRect(14, 14, 184, 18, 9); c.fill();
        c.fillStyle = s.hp / s.maxHp < 0.3 ? '#EF4444' : '#22C55E';
        if (s.hp > 0) { c.beginPath(); c.roundRect(16, 16, Math.max(14, 180 * (s.hp / s.maxHp)), 14, 7); c.fill(); }
        hudText(c, `${s.hp}/${s.maxHp}`, 106, 23, 'center', 12);
        hudText(c, `Patro ${s.floor} · ⚔ ${s.atk} · 🛡 ${s.def} · ◎ ${s.gold}`, 16, 48, 'left', 13, '#E2E8F0');
        log.forEach((line, k) => hudText(c, line, 16, H - 20 - k * 20, 'left', 13, k ? 'rgba(226,232,240,0.55)' : '#F8FAFC'));
        // Minimapa probádaného.
        const cell = Math.min(7, Math.floor(150 / s.w));
        const mx = W - s.w * cell - 14, my = 14;
        c.fillStyle = 'rgba(2,6,23,0.7)';
        c.beginPath(); c.roundRect(mx - 6, my - 6, s.w * cell + 12, s.h * cell + 12, 8); c.fill();
        for (const i of s.seen) {
          const x = i % s.w, y = Math.floor(i / s.w);
          const ch = s.map[y]![x]!;
          c.fillStyle = ch === '#' ? '#57534E' : ch === '>' ? '#38BDF8' : '#1F2937';
          c.fillRect(mx + x * cell, my + y * cell, cell, cell);
        }
        for (const [i, item] of s.items) if (s.seen.has(i)) { c.fillStyle = item === 'zlato' ? '#FACC15' : item === 'lektvar' ? '#FB7185' : '#60A5FA'; c.beginPath(); c.arc(mx + (i % s.w + 0.5) * cell, my + (Math.floor(i / s.w) + 0.5) * cell, 1.6, 0, Math.PI * 2); c.fill(); }
        // Varování, když příšera stojí vedle.
        const close = s.monsters.find((mon) => Math.abs(mon.x - s.px) + Math.abs(mon.y - s.py) === 1);
        if (close) { const rel = (Math.atan2(close.x - s.px, close.y - s.py) - yawFor(s.dir) + Math.PI * 5) % (Math.PI * 2) - Math.PI; if (Math.abs(rel) > 0.3) hudText(c, Math.abs(rel) > 2.5 ? 'Příšera je za tebou!' : rel > 0 ? '← Příšera vlevo' : 'Příšera vpravo →', W / 2, 84, 'center', 16, '#FCA5A5'); }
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
    prepare(r);
    const cx = s.px + 0.5, cz = s.py + 0.5;
    // Příšera kousek před hráčem, ať je na ukázce co vidět.
    const ahead = s.map[s.py + 1]?.[s.px] !== '#' ? [0, 1] : [1, 0];
    const mon = { ...s.monsters[0]!, x: s.px, y: s.py, hp: 1, maxHp: 1, kind: (['kostlivec', 'slizak', 'golem', 'netopyr'] as const)[Math.floor(time / 5) % 4]! };
    const pos = new Map<number, [number, number]>([[mon.id, [cx + ahead[0]! * 1.25, cz + ahead[1]! * 1.25]]]);
    const sway = Math.sin(time * 0.7) * 0.16, fx = ahead[0]! + sway * ahead[1]!, fz = ahead[1]! + sway * ahead[0]!;
    const eye: Vec3 = [cx - ahead[0]! * 0.3, 0.55, cz - ahead[1]! * 0.3];
    drawDungeon(r, attractMeshes!, { state: { ...s, monsters: [mon] }, camera: { eye, target: [eye[0] + fx, 0.5, eye[2] + fz], fov: 72, near: 0.05, far: 14 }, aspect, time, monPos: pos, moods: new Map([[mon.id, { lunge: Math.max(0, Math.sin(time * 2.5) - 0.6), hurt: 0 }]]), sparks: [], weapon: Math.max(0, Math.sin(time * 2.5 + 2)), walk: 0, calm: false, lights: 6 });
  });
}

export const hintAnchor = 'vpravo-dole' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
