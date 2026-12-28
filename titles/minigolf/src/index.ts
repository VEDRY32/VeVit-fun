/**
 * Minigolf — táhni od kuličky dozadu (jako prak) a pusť; nebo šipkami
 * miř (← →) a nastav sílu (↑ ↓), mezerníkem odpal.
 */

import {
  banner, clamp01, createMotion, createParticles, ease, herniPaleta, hudText, mat4, mount3DGame, project, screenRay, starsFor, withAttractRenderer,
  type Camera3D, type GameContext, type GameInstance, type GameModule, type Keymap, type Mat4, type Renderer3D, type Vec3,
} from '@vevit-games/engine';
import { BALL_R, createGolf, find, heightAt, HOLES, MAX_STROKES, trace, type Golf, type GolfState } from '@vevit-games/rules/minigolf';
import { manifest } from './manifest.js';
import { cameraFor, createCourse, createMeshes, deleteCourse, drawScene, prepare, rollBall, WATER_Y, type Course, type Meshes } from './render.js';

export { manifest };

const W = 720;
const H = 540;

export const hintAnchor = 'vlevo-dole' as const;

export const keymap: Partial<Keymap> = { a: ['Space', 'Enter'] };
export const controlHints = [
  { action: 'pointer', label: 'Natáhni od kuličky a pusť', keys: 'táhni' },
  { action: 'left', label: 'Míření / síla', keys: '← → / ↑ ↓' },
  { action: 'a', label: 'Odpal', keys: 'mezerník' },
];

export const touchHints = [
  { action: 'pointer', keys: 'táhni od kuličky', label: 'míření a síla, puštěním odpálíš' },
];

/** Kulička ve světě: na povrchu trávníku, v jamce pod ním. */
const ballAt = (s: GolfState, x = s.ball.x, z = s.ball.z, y = s.ball.y): Vec3 => [x, heightAt(s.field, x, z) + BALL_R + y, z];

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mount3DGame(el, ctx, { width: W, height: H }, (api) => {
    const r = api.renderer;
    prepare(r);
    const m = createMeshes(r);
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), ctx.theme.lowQuality ? 80 : 260);
    const golf = createGolf(Math.min(HOLES.length - 1, ctx.startLevel ?? 0));
    const s = golf.state;
    let course = createCourse(r, s);
    let angle = -Math.PI / 2;
    let power = 0.5;
    let drag = false;
    let holeDone = 0;
    let total = 0;
    let verdict = { text: '', sub: '', color: '' };
    let ballScreen = { x: W / 2, y: H / 2 };
    let last = { x: s.ball.x, z: s.ball.z, y: 0 };
    const turn: Mat4 = mat4();
    let ripples: { x: number; z: number; age: number }[] = [];
    let path: { key: string; points: { x: number; z: number }[] } = { key: '', points: [] };
    /** Kamera dojíždí za kuličkou; na nové jamce začíná u praporku. */
    let focus = { ...find(s.rows, 'O') };
    /** Po pádu do vody je kulička chvíli pryč, než se vrátí na místo úderu. */
    let sunk = 0;
    let ready = false;

    const shoot = (): void => {
      if (!golf.shoot(angle, power)) return;
      motion.play('uder', 0.28);
      ctx.audio.play('hit', 0.85 + power * 0.4);
    };
    const burst = (at: Vec3, options: Omit<Parameters<typeof fx.emit>[0], 'x' | 'y'>): void => {
      if (!ready) return;
      const p = project(r.viewProj, at, W, H);
      if (p) fx.emit({ x: p.x, y: p.y, ...options });
    };
    const startHole = (): void => {
      deleteCourse(r, course);
      course = createCourse(r, s);
      focus = { ...find(s.rows, 'O') };
      last = { x: s.ball.x, z: s.ball.z, y: 0 };
      angle = -Math.PI / 2;
      ripples = [];
      motion.play('nova', 0.5);
    };
    motion.play('nova', 0.5);

    return {
      update() {
        fx.update();
        last = { x: s.ball.x, z: s.ball.z, y: s.ball.y };
        if (sunk > 0) sunk--;
        if (api.isFinished()) return;
        const input = ctx.input;
        if (holeDone > 0) {
          if (--holeDone === 0) {
            total += s.card[s.hole] ?? 0;
            if (!golf.nextHole()) {
              api.finish({ win: true, score: total, stats: { rany: total }, leaderboard: !ctx.startLevel });
              return;
            }
            startHole();
            ctx.audio.play('levelUp');
          }
          return;
        }
        const before = { ...s.ball }, speed = Math.hypot(before.vx, before.vz);
        for (const ev of golf.step()) {
          const here = ballAt(s);
          if (ev === 'stena' && speed > 0.012) { ctx.audio.play('tick', 0.7 + speed); burst(here, { count: 4, color: '#C98B4E', speed: 1 + speed * 5, life: 18, size: 3, gravity: 0.1 }); }
          if (ev === 'kamen' && speed > 0.012) { ctx.audio.play('land', 1.2); burst(here, { count: 5, color: '#C3C8D0', speed: 1 + speed * 5, life: 20, size: 3, gravity: 0.12, shape: 'ulomek' }); }
          if (ev === 'sloupek') {
            ctx.audio.play('bounce');
            api.juice.shake(2);
            const i = course.bumpers.reduce((best, [x, z], k) => (Math.hypot(x - before.x, z - before.z) < Math.hypot(course.bumpers[best]![0] - before.x, course.bumpers[best]![1] - before.z) ? k : best), 0);
            motion.play(`sloupek${i}`, 0.35);
          }
          if (ev === 'okraj') { ctx.audio.play('tick', 1.6); api.juice.float(ballScreen.x, ballScreen.y - 24, 'Těsně!', '#F8FAFC', 18); }
          if (ev === 'voda') {
            sunk = 45;
            ctx.audio.play('splash');
            ripples.push({ ...s.splash, age: 0 });
            const at: Vec3 = [s.splash.x, WATER_Y, s.splash.z];
            burst(at, { count: 26, color: '#E3F6FF', speed: 3.4, life: 34, size: 4, gravity: 0.17, angle: -Math.PI / 2, spread: 0.9 });
            const p = project(r.viewProj, at, W, H);
            if (p) api.juice.float(p.x, p.y - 26, 'Šplouch! +1 rána', '#E0F2FE', 20);
            last = { x: s.ball.x, z: s.ball.z, y: 0 };
          }
          if (ev === 'jamka') {
            const par = HOLES[s.hole]!.par, diff = s.strokes - par;
            verdict = {
              text: s.strokes === 1 ? 'Na jednu ránu!' : diff < 0 ? 'Pod par!' : diff === 0 ? 'Přesně par' : `${s.strokes} ${s.strokes < 5 ? 'rány' : 'ran'}`,
              sub: `Rány ${s.strokes} · par ${par}`, color: diff <= 0 ? herniPaleta.zluta : '#F8FAFC',
            };
            ctx.audio.play('coin', 0.8);
            ctx.audio.play(diff <= 0 ? 'clear' : 'move');
            for (const color of diff <= 0 ? [herniPaleta.zluta, herniPaleta.ruzova, herniPaleta.tyrkys] : ['#FFFFFF']) burst(ballAt(s), { count: 14, color, speed: 4, life: 46, size: 5, gravity: 0.13, angle: -Math.PI / 2, spread: 0.8 });
            ctx.emit({ type: 'level', index: s.hole, stars: starsFor(s.strokes, par, par + 2) });
            motion.play('vysledek', 0.4, 0.35);
            holeDone = 120;
          }
        }
        if (s.moving) {
          rollBall(turn, s.ball.x - last.x, s.ball.z - last.z);
          const sand = s.rows[Math.floor(s.ball.z)]?.[Math.floor(s.ball.x)] === ':';
          if (speed > (sand ? 0.02 : 0.16) && api.ticks() % 2 === 0) burst([s.ball.x, heightAt(s.field, s.ball.x, s.ball.z), s.ball.z], { count: sand ? 3 : 1, color: sand ? '#EBCF8D' : '#7CCB6B', speed: 1.4, life: 20, size: 3, gravity: 0.1, angle: -Math.PI / 2, spread: 1 });
        }
        if (s.inHole && holeDone === 0) {
          // Vyčerpané rány: jamka se započítá a jde se dál.
          verdict = { text: 'Dál!', sub: `Víc než ${MAX_STROKES} ran na jamku se nepočítá`, color: '#FCA5A5' };
          motion.play('vysledek', 0.4, 0.2);
          ctx.emit({ type: 'level', index: s.hole, stars: 0 });
          holeDone = 110;
        }
        api.score(total + (s.moving || !s.inHole ? s.strokes : 0));
        if (s.moving || s.inHole || sunk > 0) return;
        // Jemné míření krátkým stiskem, rychlé podržením.
        if (input.held('left')) angle -= 0.022;
        if (input.held('right')) angle += 0.022;
        if (input.held('up')) power = Math.min(1, power + 0.012);
        if (input.held('down')) power = Math.max(0.05, power - 0.012);
        if (input.pressed('a')) { shoot(); return; }
        const p = input.pointer;
        if (p.pressed) drag = true;
        if (!drag) return;
        const len = Math.hypot(ballScreen.x - p.x, ballScreen.y - p.y);
        if (p.down && len > 12) {
          // Prst se promítne na trávník, takže míření sedí i v perspektivě.
          const ray = screenRay(r.viewProj, p.x, p.y, W, H), at = ballAt(s);
          if (ray && ray.dir[1] < -0.01) {
            const k = (at[1] - ray.origin[1]) / ray.dir[1];
            angle = Math.atan2(at[2] - (ray.origin[2] + ray.dir[2] * k), at[0] - (ray.origin[0] + ray.dir[0] * k));
          }
          power = Math.max(0.05, Math.min(1, (len - 8) / 175));
        }
        if (p.released) {
          drag = false;
          if (len > 18) shoot();
        }
      },
      render(time, { dt, alpha }) {
        motion.tick(dt);
        const t = ctx.theme.reducedMotion ? 0 : time, still = ctx.theme.reducedMotion;
        const x = last.x + (s.ball.x - last.x) * alpha, z = last.z + (s.ball.z - last.z) * alpha, y = last.y + (s.ball.y - last.y) * alpha;
        const follow = still ? 1 : 1 - Math.exp(-dt * 2.6);
        focus.x += (x - focus.x) * follow;
        focus.z += (z - focus.z) * follow;
        for (const q of ripples) q.age += dt * 0.9;
        ripples = ripples.filter((q) => q.age < 1.3);
        const at = ballAt(s, x, z, y), aiming = !s.moving && !s.inHole && sunk === 0 && !api.isFinished();
        const swing = motion.t('uder');
        if (aiming) {
          const key = `${angle}:${power}:${s.ball.x}:${s.ball.z}:${s.hole}`;
          if (key !== path.key) path = { key, points: trace(s, angle, power, 1) };
        }
        const near = Math.hypot(x - find(s.rows, 'O').x, z - find(s.rows, 'O').z);
        const cam: Camera3D = cameraFor(s, focus, motion.to('zoom', s.moving ? 1 : 0.5, 2));
        drawScene(r, m, course, s, {
          ball: { x: at[0], y: at[1], z: at[2] }, showBall: sunk === 0, turn, time: t, camera: cam, aspect: api.view.aspect, lowQuality: ctx.theme.lowQuality,
          lift: motion.to('praporek', near < 1.3 && (s.moving || s.inHole) ? 1 : 0, 7), kick: (i) => 1 - ease.out(motion.t(`sloupek${i}`)),
          aim: aiming ? { path: path.points, power, angle, putter: 0.04 + power * 0.55 } : swing < 1 ? { path: [], power, angle, putter: (1 - Math.min(1, swing * 3)) * power * 0.55 - Math.max(0, swing - 0.33) * 0.3 } : null,
          ripples,
        });
        ready = true;
        const p = project(r.viewProj, ballAt(s), W, H);
        if (p) ballScreen = { x: p.x, y: p.y };
      },
      hud(c) {
        const hole = HOLES[s.hole]!, active = !s.moving && !s.inHole && !api.isFinished();
        fx.render(c);
        c.fillStyle = 'rgba(8,24,18,0.62)';
        c.beginPath(); c.roundRect(10, 8, 250, 48, 12); c.roundRect(W - 122, 8, 112, 26, 12); c.fill();
        hudText(c, `Jamka ${s.hole + 1}/${HOLES.length} · ${hole.name}`, 22, 23);
        hudText(c, `Par ${hole.par} · rány ${s.strokes}`, 22, 43, 'left', 14, '#CFE3D6');
        hudText(c, `Celkem ${total}`, W - 22, 21, 'right', 15);
        // Karta s výsledky všech jamek.
        const cw = 30, x0 = W / 2 - (HOLES.length * cw) / 2;
        c.fillStyle = 'rgba(8,24,18,0.62)'; c.beginPath(); c.roundRect(x0 - 8, H - 44, HOLES.length * cw + 16, 36, 10); c.fill();
        HOLES.forEach((o, i) => {
          const score = s.card[i], done = score !== undefined && (i < s.hole || s.inHole), now = i === s.hole, cx = x0 + (i + 0.5) * cw;
          if (now) { c.fillStyle = 'rgba(255,255,255,0.14)'; c.beginPath(); c.roundRect(cx - cw / 2 + 1, H - 41, cw - 2, 30, 7); c.fill(); }
          hudText(c, String(i + 1), cx, H - 34, 'center', 10, '#9FBDAA');
          hudText(c, done ? String(score) : '·', cx, H - 19, 'center', 15, !done ? '#6F8F7C' : score < o.par ? '#FFD84D' : score === o.par ? '#8DE0A2' : '#FFB4A6');
        });
        if (active) {
          const px = W - 34, top = H - 178, hgt = 122;
          c.fillStyle = 'rgba(8,24,18,0.62)'; c.beginPath(); c.roundRect(px - 9, top - 24, 34, hgt + 34, 10); c.fill();
          hudText(c, 'Síla', px + 8, top - 12, 'center', 11, '#CFE3D6');
          c.fillStyle = 'rgba(255,255,255,0.14)'; c.beginPath(); c.roundRect(px, top, 16, hgt, 8); c.fill();
          const g = c.createLinearGradient(0, top + hgt, 0, top); g.addColorStop(0, '#8DE0A2'); g.addColorStop(0.55, '#FFC43D'); g.addColorStop(1, '#FF5E4D');
          c.fillStyle = g; c.beginPath(); c.roundRect(px, top + hgt * (1 - power), 16, Math.max(8, hgt * power), 8); c.fill();
        }
        if (s.hole === 0 && s.strokes === 0 && active && !drag) {
          c.fillStyle = 'rgba(8,24,18,0.62)'; c.beginPath(); c.roundRect(W / 2 - 150, H - 82, 300, 28, 14); c.fill();
          hudText(c, 'Táhni od kuličky dozadu a pusť', W / 2, H - 68, 'center', 14, '#E8F5EC');
        }
        if (holeDone > 0) banner(c, W / 2, H * 0.32, verdict.text, verdict.sub, ease.back(clamp01(motion.t('vysledek'))), verdict.color);
        const fresh = motion.t('nova');
        if (fresh < 1) { c.fillStyle = `rgba(8,24,18,${1 - fresh})`; c.fillRect(0, 0, W, H); }
      },
    };
  });
}

let attract: { golf: Golf; r: Renderer3D; m: Meshes; course: Course; turn: Mat4 } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, time: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (!attract || attract.r !== r) { const golf = createGolf(7); attract = { golf, r, m: createMeshes(r), course: createCourse(r, golf.state), turn: mat4() }; }
    const { golf, m, course, turn } = attract, s = golf.state;
    if (s.inHole) { attract.golf = createGolf(7); return; }
    if (!s.moving) golf.shoot(-Math.PI / 2 + Math.sin(time * 3) * 0.05, 0.52 + Math.sin(time) * 0.08);
    const from = { x: s.ball.x, z: s.ball.z };
    golf.step();
    rollBall(turn, s.ball.x - from.x, s.ball.z - from.z);
    prepare(r);
    const cam = cameraFor(s, { x: 5.5, z: 3.5 }, 1), [x, y, z] = ballAt(s);
    drawScene(r, m, course, s, {
      ball: { x, y, z }, showBall: true, turn, time, camera: { ...cam, eye: [cam.eye[0] + Math.sin(time * 0.3) * 3, cam.eye[1] * 0.72, cam.eye[2] * 0.92] }, aspect, lowQuality: false,
      lift: 0, kick: () => 0, aim: null, ripples: [],
    });
  });
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints };
