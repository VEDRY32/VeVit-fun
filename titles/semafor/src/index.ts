/**
 * Semafor — klik na semafor ho přepne (zelená → žlutá → červená a zpět).
 * Klávesy: Z = sever–jih, X = západ–východ, mezerník = prohodit obě.
 * Auta jedou rovně; bouračka v křižovatce i přetečená trpělivost končí hru.
 */

import {
  mountCanvasGame, drawHeader, createParticles, herniPaleta, withAlpha, shade,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 540;
const CX = W / 2;
const CY = H / 2 + 14;
const ROAD = 84;
const HALF = ROAD / 2;
const STOP = HALF + 14;

export const keymap: Partial<Keymap> = { b: ['KeyZ'], x: ['KeyX'], a: ['Space'] };
export const controlHints = [
  { action: 'pointer', label: 'Přepnout semafor', keys: 'klik na semafor' },
  { action: 'b', label: 'Sever–jih / západ–východ', keys: 'Z / X' },
  { action: 'a', label: 'Prohodit obě světla', keys: 'mezerník' },
];

export const touchControls: TouchControls = {
  left: [
    { action: 'b', label: 'Sever–jih', icon: '↕' },
    { action: 'x', label: 'Západ–východ', icon: '↔' },
  ],
  right: [
    { action: 'a', label: 'Obě', icon: '⇄', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na semafor nebo silnici = přepnout' },
];

/** Směry: 0 = jede na jih (od severu), 1 = na sever, 2 = na východ, 3 = na západ. */
const DIR: { dx: number; dy: number; axis: 0 | 1 }[] = [
  { dx: 0, dy: 1, axis: 0 }, { dx: 0, dy: -1, axis: 0 }, { dx: 1, dy: 0, axis: 1 }, { dx: -1, dy: 0, axis: 1 },
];

interface Car { dir: number; pos: number; speed: number; max: number; len: number; color: string; wait: number; done: boolean; kind: 'auto' | 'nakladak' | 'motorka' | 'sanitka' }
type Light = 'zelena' | 'zluta' | 'cervena';

/** Poloha na obrazovce: `pos` = vzdálenost čela auta za stopčárou (záporná = před ní). */
function carXY(c: Car): { x: number; y: number } {
  const lane = 20;
  const d = c.pos - STOP;
  switch (c.dir) {
    case 0: return { x: CX - lane, y: CY + d };
    case 1: return { x: CX + lane, y: CY - d };
    case 2: return { x: CX + d, y: CY + lane };
    default: return { x: CX - d, y: CY - lane };
  }
}

function box(c: Car): { x0: number; y0: number; x1: number; y1: number } {
  const { x, y } = carXY(c);
  const { dx, dy } = DIR[c.dir]!;
  const w = c.kind === 'motorka' ? 8 : 14;
  const tx = x - dx * c.len, ty = y - dy * c.len;
  return { x0: Math.min(x, tx) - (dx ? 0 : w), y0: Math.min(y, ty) - (dy ? 0 : w), x1: Math.max(x, tx) + (dx ? 0 : w), y1: Math.max(y, ty) + (dy ? 0 : w) };
}

const overlap = (a: ReturnType<typeof box>, b: ReturnType<typeof box>): boolean => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const inBox = (b: ReturnType<typeof box>): boolean => b.x1 > CX - HALF && b.x0 < CX + HALF && b.y1 > CY - HALF && b.y0 < CY + HALF;

function drawCar(c: CanvasRenderingContext2D, car: Car, t: number): void {
  const { x, y } = carXY(car);
  const { dx, dy } = DIR[car.dir]!;
  c.save();
  c.translate(x, y);
  c.rotate(Math.atan2(dy, dx));
  const L = car.len, Wd = car.kind === 'motorka' ? 10 : 26;
  c.fillStyle = 'rgba(0,0,0,0.3)';
  c.fillRect(-L + 2, -Wd / 2 + 3, L, Wd);
  c.fillStyle = car.color;
  c.beginPath(); c.roundRect(-L, -Wd / 2, L, Wd, 5); c.fill();
  if (car.kind !== 'motorka') {
    c.fillStyle = shade(car.color, -0.4);
    c.fillRect(-L * 0.45, -Wd / 2 + 4, L * 0.25, Wd - 8);
  }
  if (car.kind === 'nakladak') { c.fillStyle = '#E7E5E4'; c.fillRect(-L, -Wd / 2, L * 0.62, Wd); }
  if (car.kind === 'sanitka') {
    c.fillStyle = Math.floor(t * 6) % 2 ? '#3B82F6' : '#EF4444';
    c.fillRect(-L * 0.55, -4, 6, 8);
  }
  c.restore();
  if (car.wait > 240 && !car.done) {
    c.fillStyle = car.wait > 480 ? herniPaleta.cervena : herniPaleta.zluta;
    c.font = '700 14px Inter, system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(car.wait > 480 ? '!!' : '…', x, y - 18);
  }
}

function drawRoads(c: CanvasRenderingContext2D): void {
  c.fillStyle = '#3F6212';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#4D7C0F';
  for (let i = 0; i < 30; i++) c.fillRect((i * 151) % W, (i * 89) % H, 18, 18);
  c.fillStyle = '#374151';
  c.fillRect(CX - HALF, 40, ROAD, H);
  c.fillRect(0, CY - HALF, W, ROAD);
  c.strokeStyle = 'rgba(255,255,255,0.5)';
  c.setLineDash([16, 14]);
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(CX, 40); c.lineTo(CX, CY - HALF); c.moveTo(CX, CY + HALF); c.lineTo(CX, H);
  c.moveTo(0, CY); c.lineTo(CX - HALF, CY); c.moveTo(CX + HALF, CY); c.lineTo(W, CY);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = '#F8FAFC';
  c.fillRect(CX - HALF, CY - STOP - 3, HALF, 4);
  c.fillRect(CX, CY + STOP - 1, HALF, 4);
  c.fillRect(CX - STOP - 3, CY, 4, HALF);
  c.fillRect(CX + STOP - 1, CY - HALF, 4, HALF);
  // Přechody.
  c.fillStyle = 'rgba(255,255,255,0.18)';
  for (let k = -HALF + 4; k < HALF; k += 12) { c.fillRect(CX + k, CY - HALF - 10, 7, 8); c.fillRect(CX + k, CY + HALF + 2, 7, 8); c.fillRect(CX - HALF - 10, CY + k, 8, 7); c.fillRect(CX + HALF + 2, CY + k, 8, 7); }
}

const LIGHT_POS: [number, number, 0 | 1][] = [[CX - HALF - 26, CY - HALF - 44, 0], [CX + HALF + 26, CY + HALF + 44, 0], [CX - HALF - 44, CY + HALF + 26, 1], [CX + HALF + 44, CY - HALF - 26, 1]];

function drawLight(c: CanvasRenderingContext2D, x: number, y: number, state: Light): void {
  c.fillStyle = '#111827';
  c.beginPath(); c.roundRect(x - 13, y - 34, 26, 68, 7); c.fill();
  const colors: [Light, string][] = [['cervena', '#EF4444'], ['zluta', '#FACC15'], ['zelena', '#22C55E']];
  colors.forEach(([s, col], k) => {
    c.fillStyle = state === s ? col : withAlpha(col, 0.18);
    c.beginPath(); c.arc(x, y - 20 + k * 20, 8, 0, Math.PI * 2); c.fill();
    if (state === s) { c.fillStyle = withAlpha(col, 0.25); c.beginPath(); c.arc(x, y - 20 + k * 20, 14, 0, Math.PI * 2); c.fill(); }
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    const rng = ctx.rng;
    const fx = createParticles(rng.fork('fx'), 300);
    const lights: [Light, Light] = ['zelena', 'cervena'];
    const yellow: [number, number] = [0, 0];
    let cars: Car[] = [];
    let passed = 0;
    let anger = 0;
    let spawnTimer = 60;
    let crash = 0;

    const toggle = (axis: 0 | 1): void => {
      if (lights[axis] === 'zelena') { lights[axis] = 'zluta'; yellow[axis] = 60; }
      else if (lights[axis] === 'cervena') lights[axis] = 'zelena';
      ctx.audio.play('click');
    };
    const spawn = (): void => {
      const dir = rng.int(0, 4);
      const roll = rng.next();
      const kind: Car['kind'] = roll < 0.12 ? 'nakladak' : roll < 0.24 ? 'motorka' : roll < 0.28 ? 'sanitka' : 'auto';
      const len = kind === 'nakladak' ? 64 : kind === 'motorka' ? 18 : 38;
      const max = (kind === 'nakladak' ? 1.4 : kind === 'motorka' ? 2.6 : kind === 'sanitka' ? 2.8 : 2) + rng.range(0, 0.4);
      const start = -(dir < 2 ? H : W) / 2 - 20;
      // Fronta až k okraji = nemá kam přijet.
      const last = cars.filter((c) => c.dir === dir).reduce((m, c) => Math.min(m, c.pos - c.len), Infinity);
      if (last < start + len + 10) { anger += 8; return; }
      const color = kind === 'sanitka' ? '#F8FAFC' : rng.pick([herniPaleta.cervena, herniPaleta.modra, herniPaleta.zluta, herniPaleta.fialova, herniPaleta.oranzova, herniPaleta.tyrkys, '#E5E7EB']);
      cars.push({ dir, pos: start, speed: max, max, len, color, wait: 0, done: false, kind });
    };

    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        if (crash > 0) { if (--crash === 0) api.finish({ win: false, score: passed, stats: { auta: passed } }); return; }
        const input = ctx.input;
        if (input.pressed('b')) toggle(0);
        if (input.pressed('x')) toggle(1);
        if (input.pressed('a')) { toggle(0); toggle(1); }
        const p = input.pointer;
        if (p.released) {
          const hit = LIGHT_POS.find(([x, y]) => Math.abs(p.x - x) < 30 && Math.abs(p.y - y) < 44);
          if (hit) toggle(hit[2]);
          else {
            // Klik na silnici přepne její směr.
            if (Math.abs(p.x - CX) < HALF + 10 && Math.abs(p.y - CY) > HALF) toggle(0);
            else if (Math.abs(p.y - CY) < HALF + 10 && Math.abs(p.x - CX) > HALF) toggle(1);
          }
        }
        for (const a of [0, 1] as const) if (lights[a] === 'zluta' && --yellow[a] <= 0) lights[a] = 'cervena';

        const seconds = api.ticks() / 60;
        if (--spawnTimer <= 0) { spawn(); spawnTimer = Math.max(22, 85 - seconds * 0.45) + rng.int(0, 30); }

        // Pohyb po pruzích od čela fronty.
        for (let d = 0; d < 4; d++) {
          const lane = cars.filter((c) => c.dir === d).sort((a, b) => b.pos - a.pos);
          let limit = Infinity;
          for (const car of lane) {
            const light = lights[DIR[d]!.axis];
            let target = car.max;
            // Stopčára: před ní zastav, když není zelená (žlutou projede, kdo už nestihne zabrzdit).
            const toLine = -car.pos;
            if (toLine > -2 && (light === 'cervena' || (light === 'zluta' && toLine > 26)) && toLine < 90) target = Math.min(target, Math.max(0, (toLine - 2) * 0.09));
            const gap = limit - car.pos - 10;
            target = Math.min(target, Math.max(0, gap * 0.12));
            car.speed += Math.max(-0.35, Math.min(0.06, target - car.speed));
            car.pos += car.speed;
            if (car.speed < 0.2) car.wait++; else car.wait = Math.max(0, car.wait - 2);
            if (car.kind === 'sanitka' && car.wait > 60) car.wait += 2;
            limit = car.pos - car.len;
            if (!car.done && car.pos - car.len > STOP + HALF) {
              car.done = true;
              passed++;
              api.score(passed);
              if (passed % 25 === 0) { ctx.audio.play('levelUp'); api.juice.float(W / 2, 80, `${passed} aut!`, herniPaleta.zluta, 24); }
            }
          }
        }
        const far = Math.max(W, H) / 2 + 120;
        cars = cars.filter((c) => c.pos < far);
        // Nervozita: čekající auta ji zvyšují, plynulý provoz ji snižuje.
        const waiting = cars.filter((c) => c.wait > 120).length;
        anger = Math.max(0, anger + waiting * 0.012 - 0.05);
        for (const car of cars) if (car.wait > 600) anger += 0.2;
        if (anger >= 100) { ctx.audio.play('lose'); api.finish({ win: false, score: passed, stats: { auta: passed } }); return; }
        // Bouračky jen napříč osami v křižovatce.
        const inside = cars.filter((c) => inBox(box(c)));
        for (const a of inside) for (const b of inside) {
          if (DIR[a.dir]!.axis === 0 && DIR[b.dir]!.axis === 1 && overlap(box(a), box(b))) {
            const pa = carXY(a);
            fx.emit({ x: pa.x, y: pa.y, count: 40, color: herniPaleta.oranzova, speed: 3.5, life: 40 });
            api.juice.shake(12, 0.5);
            api.juice.flash('#FCA5A5', 0.25);
            ctx.audio.play('hit');
            a.max = b.max = a.speed = b.speed = 0;
            crash = 70;
            return;
          }
        }
        if (api.ticks() % 120 === 0 && cars.some((c) => c.wait > 300)) ctx.audio.play('error', 1.4);
      },
      draw(c, t) {
        drawRoads(c);
        for (const car of cars) drawCar(c, car, t);
        LIGHT_POS.forEach(([x, y, axis]) => drawLight(c, x, y, lights[axis]));
        fx.render(c);
        drawHeader(c, W, `Projelo ${passed}`, 'Nervozita', ctx.theme);
        c.fillStyle = 'rgba(255,255,255,0.15)';
        c.fillRect(W - 230, 14, 120, 12);
        c.fillStyle = anger > 70 ? herniPaleta.cervena : anger > 40 ? herniPaleta.zluta : herniPaleta.zelena;
        c.fillRect(W - 230, 14, 120 * Math.min(1, anger / 100), 12);
      },
    };
  });
}

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  c.save();
  c.scale(canvas.width / W, canvas.height / H);
  drawRoads(c);
  const phase = Math.floor(t / 3) % 2;
  for (let k = 0; k < 4; k++) {
    const dir = k;
    const moving = DIR[dir]!.axis === phase;
    const pos = moving ? ((t * 120 + k * 90) % 520) - 260 : -20 - (k % 2) * 50;
    drawCar(c, { dir, pos, speed: 0, max: 0, len: 38, color: [herniPaleta.cervena, herniPaleta.modra, herniPaleta.zluta, herniPaleta.fialova][k]!, wait: 0, done: false, kind: 'auto' }, t);
  }
  LIGHT_POS.forEach(([x, y, axis]) => drawLight(c, x, y, axis === phase ? 'zelena' : 'cervena'));
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
