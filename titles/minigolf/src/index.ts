/**
 * Minigolf — táhni od kuličky dozadu (jako prak) a pusť; nebo šipkami
 * miř (← →) a nastav sílu (↑ ↓), mezerníkem odpal.
 */

import {
  box, cylinder, sphere, disc, compose, mat4, project, rgb, mount3DGame, hudText, withAttractRenderer, starsFor, herniPaleta, paleta,
  type GameContext, type GameInstance, type GameModule, type Keymap, type Renderer3D, type Mesh, type Vec3,
} from '@vevit-games/engine';
import { BALL_R, createGolf, find, HOLES, MAX_STROKES, type Golf } from '@vevit-games/rules/minigolf';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 540;

export const keymap: Partial<Keymap> = { a: ['Space', 'Enter'] };
export const controlHints = [
  { action: 'pointer', label: 'Natáhni od kuličky a pusť', keys: 'táhni' },
  { action: 'left', label: 'Míření / síla', keys: '← → / ↑ ↓' },
  { action: 'a', label: 'Odpal', keys: 'mezerník' },
];

export const touchHints = [
  { action: 'pointer', keys: 'táhni od kuličky', label: 'míření a síla, puštěním odpálíš' },
];

interface Meshes { tile: Mesh; wall: Mesh; ball: Mesh; cup: Mesh; pole: Mesh; flag: Mesh; bumper: Mesh; dot: Mesh; shadow: Mesh; arrow: Mesh }

function createMeshes(r: Renderer3D): Meshes {
  return {
    tile: r.createMesh(box(1, 0.2, 1)),
    wall: r.createMesh(box(1, 0.36, 1)),
    ball: r.createMesh(sphere(BALL_R, 2)),
    cup: r.createMesh(disc(0.22, 20)),
    pole: r.createMesh(cylinder(0.025, 1.1, 6)),
    flag: r.createMesh(box(0.34, 0.22, 0.02)),
    bumper: r.createMesh(cylinder(0.28, 0.4, 16)),
    dot: r.createMesh(sphere(0.045, 0)),
    shadow: r.createMesh(disc(BALL_R, 12)),
    arrow: r.createMesh(box(0.12, 0.02, 0.36)),
  };
}

const TILE_COLOR: Record<string, string> = { '.': '#4ADE80', ':': '#FCD34D', '~': '#38BDF8', S: '#4ADE80', O: '#4ADE80', b: '#4ADE80', '>': '#22C55E', '<': '#22C55E', '^': '#22C55E', v: '#22C55E' };

function drawCourse(r: Renderer3D, m: Meshes, golf: Golf, t: number): void {
  const rows = golf.state.rows;
  const byColor = new Map<string, number[]>();
  const walls: number[] = [];
  const local = mat4();
  rows.forEach((row, z) => [...row].forEach((ch, x) => {
    if (ch === ' ') return;
    if (ch === '#') { walls.push(...compose(local, [x + 0.5, 0.08, z + 0.5])); return; }
    const color = (x + z) % 2 && ch === '.' ? '#45D07A' : TILE_COLOR[ch] ?? '#4ADE80';
    const y = ch === '~' ? -0.16 : -0.1;
    if (!byColor.has(color)) byColor.set(color, []);
    byColor.get(color)!.push(...compose(local, [x + 0.5, y, z + 0.5]));
    if ('<>^v'.includes(ch)) {
      const yaw = { '>': Math.PI / 2, '<': -Math.PI / 2, v: 0, '^': Math.PI }[ch as '>' | '<' | '^' | 'v'];
      const k = ((t * 0.8 + (ch === '>' ? x : ch === '<' ? -x : ch === 'v' ? z : -z) * 0.25) % 1) - 0.5;
      const dx = Math.sin(yaw) * k * 0.6, dz = Math.cos(yaw) * k * 0.6;
      r.draw(m.arrow, compose(mat4(), [x + 0.5 + dx, 0.01, z + 0.5 + dz], [0, yaw, 0]), { color: '#BBF7D0', emissive: true, alpha: 0.6 });
    }
    if (ch === 'b') r.draw(m.bumper, compose(mat4(), [x + 0.5, 0.2, z + 0.5]), { color: herniPaleta.cervena });
  }));
  for (const [color, list] of byColor) r.drawInstanced(m.tile, new Float32Array(list), { color });
  r.drawInstanced(m.wall, new Float32Array(walls), { color: '#B45309' });
  const o = find(rows, 'O');
  r.draw(m.cup, compose(mat4(), [o.x, 0.005, o.z]), { color: '#0B1220' });
  r.draw(m.pole, compose(mat4(), [o.x, 0.55, o.z]), { color: '#F8FAFC' });
  r.draw(m.flag, compose(mat4(), [o.x + 0.17, 0.98, o.z], [0, Math.sin(t * 2) * 0.3, 0]), { color: herniPaleta.cervena });
  const b = golf.state.ball;
  if (!golf.state.inHole) {
    r.draw(m.shadow, compose(mat4(), [b.x + 0.03, 0.004, b.z + 0.03]), { color: '#000000', alpha: 0.3 });
    r.draw(m.ball, compose(mat4(), [b.x, BALL_R, b.z], [b.z * 3, 0, -b.x * 3]), { color: '#F8FAFC' });
  }
}

function camera(golf: Golf): { eye: Vec3; target: Vec3; fov: number } {
  const rows = golf.state.rows;
  const w = rows[0]!.length, h = rows.length;
  const size = Math.max(w * 0.85, h);
  return { eye: [w / 2, size * 1.05, h / 2 + size * 0.72], target: [w / 2, 0, h / 2 + 0.3], fov: 48 };
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    r.setFog(40, 80);
    r.setBackground('#0F2A1D');
    const m = createMeshes(r);
    const golf = createGolf(Math.min(HOLES.length - 1, ctx.startLevel ?? 0));
    const s = golf.state;
    let angle = -Math.PI / 2;
    let power = 0.5;
    let drag: { x: number; y: number } | null = null;
    let holeDone = 0;
    let total = 0;
    let ballScreen = { x: W / 2, y: H / 2 };

    const shoot = (): void => {
      if (golf.shoot(angle, power)) ctx.audio.play('hit');
    };

    return {
      update() {
        if (api.isFinished()) return;
        const input = ctx.input;
        if (holeDone > 0) {
          if (--holeDone === 0) {
            total += s.card[s.hole] ?? 0;
            if (!golf.nextHole()) {
              api.finish({ win: true, score: total, stats: { rany: total }, leaderboard: !ctx.startLevel });
              return;
            }
            angle = -Math.PI / 2;
            ctx.audio.play('levelUp');
          }
          return;
        }
        for (const ev of golf.step()) {
          if (ev === 'stena') ctx.audio.play('tick');
          if (ev === 'sloupek') { ctx.audio.play('pickup'); api.juice.shake(2); }
          if (ev === 'voda') { ctx.audio.play('error'); api.juice.float(W / 2, H / 2, 'Šplouch! +1', '#7DD3FC', 26); }
          if (ev === 'jamka') {
            const par = HOLES[s.hole]!.par;
            const diff = s.strokes - par;
            const label = s.strokes === 1 ? 'Hole in one!' : diff <= -1 ? 'Pod par!' : diff === 0 ? 'Par' : `+${diff}`;
            api.juice.float(W / 2, H / 2 - 30, label, diff <= 0 ? herniPaleta.zluta : '#F8FAFC', 34);
            ctx.audio.play(diff <= 0 ? 'clear' : 'move');
            ctx.emit({ type: 'level', index: s.hole, stars: starsFor(s.strokes, par, par + 2) });
            holeDone = 100;
          }
        }
        if (s.inHole && holeDone === 0) {
          // Vyčerpané rány: jamka se započítá a jde se dál.
          api.juice.float(W / 2, H / 2, `Max. ${MAX_STROKES + 1} ran`, '#FCA5A5', 24);
          ctx.emit({ type: 'level', index: s.hole, stars: 0 });
          holeDone = 90;
        }
        api.score(total + (s.moving || !s.inHole ? s.strokes : 0));
        if (s.moving) return;
        if (input.held('left')) angle -= 0.03;
        if (input.held('right')) angle += 0.03;
        if (input.held('up')) power = Math.min(1, power + 0.015);
        if (input.held('down')) power = Math.max(0.05, power - 0.015);
        if (input.pressed('a')) shoot();
        const p = input.pointer;
        if (p.pressed) drag = { x: p.x, y: p.y };
        if (drag && p.down) {
          const dx = ballScreen.x - p.x, dy = ballScreen.y - p.y;
          const len = Math.hypot(dx, dy);
          if (len > 12) {
            // Z obrazovky zpět do roviny hřiště: kamera kouká zepředu, osa z ≈ dolů na obrazovce.
            angle = Math.atan2(dy * 1.25, dx);
            power = Math.min(1, len / 170);
          }
        }
        if (drag && p.released) {
          const len = Math.hypot(ballScreen.x - p.x, ballScreen.y - p.y);
          drag = null;
          if (len > 18) shoot();
        }
      },
      render(t) {
        r.begin(camera(golf), api.view.aspect);
        drawCourse(r, m, golf, t);
        const b = s.ball;
        const pr = project(r.viewProj, [b.x, BALL_R, b.z], W, H);
        if (pr) ballScreen = { x: pr.x, y: pr.y };
        if (!s.moving && !s.inHole && !api.isFinished()) {
          const n = 4 + Math.round(power * 10);
          const dots: number[] = [];
          for (let k = 1; k <= n; k++) dots.push(...compose(mat4(), [b.x + Math.cos(angle) * k * 0.22, 0.06, b.z + Math.sin(angle) * k * 0.22]));
          r.drawInstanced(m.dot, new Float32Array(dots), { color: rgb(power > 0.75 ? '#F87171' : power > 0.45 ? '#FBBF24' : '#F8FAFC'), emissive: true });
        }
      },
      hud(c) {
        const hole = HOLES[s.hole]!;
        hudText(c, `Jamka ${s.hole + 1}/${HOLES.length} · ${hole.name}`, 16, 20);
        hudText(c, `Par ${hole.par} · rány ${s.strokes}`, 16, 42, 'left', 14, '#CBD5E1');
        hudText(c, `Celkem ${total}`, W - 16, 20, 'right');
        if (!s.moving && !s.inHole) {
          c.fillStyle = 'rgba(2,6,23,0.6)';
          c.fillRect(W - 136, H - 34, 120, 14);
          c.fillStyle = power > 0.75 ? '#F87171' : power > 0.45 ? '#FBBF24' : '#F8FAFC';
          c.fillRect(W - 134, H - 32, 116 * power, 10);
          hudText(c, 'Síla', W - 142, H - 27, 'right', 12, '#CBD5E1');
        }
        if (s.hole === 0 && s.strokes === 0 && !s.moving) hudText(c, 'Táhni od kuličky dozadu a pusť', W / 2, H - 26, 'center', 14, '#E2E8F0');
      },
    };
  });
}

let attractGolf: Golf | null = null;
let attractMeshes: Meshes | null = null;
let attractR: Renderer3D | null = null;
export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (attractR !== r) { attractR = r; attractMeshes = createMeshes(r); }
    attractGolf ??= createGolf(8);
    const g = attractGolf;
    if (!g.state.moving) { if (g.state.inHole) attractGolf = createGolf(8); else g.shoot(-Math.PI / 2 + Math.sin(time) * 0.2, 0.55); }
    g.step();
    r.setBackground(paleta.noc);
    r.setLight([-0.35, -1, -0.45], 1);
    r.setFog(40, 80);
    const cam = camera(g);
    r.begin({ ...cam, eye: [cam.eye[0] + Math.sin(time * 0.3) * 3, cam.eye[1], cam.eye[2]] }, aspect);
    drawCourse(r, attractMeshes!, g, time);
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints };
