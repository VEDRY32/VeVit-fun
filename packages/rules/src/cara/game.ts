/**
 * Čára — nakresli čáry (pevné, omezený inkoust), pak pusť kuličku.
 * Kulička musí skončit v košíku. Ostny ji zničí, odrazníky ji vymrští.
 *
 * Fyzika: jedna kružnice proti úsečkám se zaobleným koncem, pevný krok
 * 1/60 s rozdělený na podkroky. Deterministická — žádná náhoda.
 */

export const CARA_RULES_VERSION = 1;
export const W = 720;
export const H = 520;
export const BALL_R = 12;
export const INK_R = 3;
const GRAVITY = 0.3;
const SUB = 4;

export type Seg = [number, number, number, number];
export interface Level {
  name: string;
  ball: [number, number];
  /** Košík: levý okraj, dno, šířka. Stěny jsou 44 px vysoké. */
  goal: [number, number, number];
  walls: Seg[];
  spikes?: Seg[];
  bumpers?: Seg[];
  /** Zóny, kam se nesmí kreslit: x, y, w, h. */
  noDraw?: [number, number, number, number][];
  ink: number;
  par: number;
}

export const LEVELS: Level[] = [
  { name: 'Kam to padá', ball: [120, 70], goal: [430, 480, 100], walls: [], ink: 600, par: 220 },
  { name: 'Přes propast', ball: [70, 150], goal: [540, 360, 110], walls: [[30, 180, 230, 220]], ink: 500, par: 400 },
  { name: 'Ostny', ball: [90, 60], goal: [560, 480, 100], walls: [], spikes: [[30, 330, 470, 330]], ink: 600, par: 440 },
  { name: 'Zarážka', ball: [60, 60], goal: [300, 480, 90], walls: [[30, 100, 330, 260]], ink: 500, par: 60 },
  { name: 'Odrazník', ball: [600, 60], goal: [80, 300, 100], walls: [], bumpers: [[520, 470, 690, 470]], noDraw: [[440, 330, 280, 190]], ink: 500, par: 150 },
  { name: 'Přes zeď', ball: [80, 60], goal: [540, 480, 120], walls: [[380, 230, 380, 520]], spikes: [[30, 505, 370, 505]], ink: 600, par: 380 },
  { name: 'Málo inkoustu', ball: [80, 60], goal: [580, 480, 100], walls: [[40, 120, 300, 200], [360, 250, 560, 330]], spikes: [[300, 500, 560, 500]], ink: 240, par: 50 },
  { name: 'Nahoru', ball: [80, 60], goal: [520, 200, 120], walls: [[40, 110, 260, 400]], bumpers: [[300, 470, 470, 470]], spikes: [[30, 510, 290, 510]], noDraw: [[260, 130, 460, 220]], ink: 500, par: 70 },
];

export interface CaraState {
  level: number;
  lines: Seg[][];
  ink: number;
  /** `rot` je natočení, `spin` rychlost otáčení. */
  ball: { x: number; y: number; vx: number; vy: number; rot: number; spin: number };
  running: boolean;
  tick: number;
  inGoal: number;
  result: null | 'vyhra' | 'prohra';
  reason: string;
}

interface Collider { s: Seg; r: number; kind: 'zed' | 'osten' | 'odraz' }

export function goalSegments(goal: [number, number, number]): Seg[] {
  const [x, y, w] = goal;
  return [[x, y - 44, x, y], [x, y, x + w, y], [x + w, y, x + w, y - 44]];
}

const segLen = (s: Seg): number => Math.hypot(s[2] - s[0], s[3] - s[1]);

export function strokeLength(stroke: Seg[]): number {
  return stroke.reduce((n, s) => n + segLen(s), 0);
}

function closest(s: Seg, x: number, y: number): [number, number] {
  const dx = s[2] - s[0], dy = s[3] - s[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((x - s[0]) * dx + (y - s[1]) * dy) / l2)) : 0;
  return [s[0] + dx * t, s[1] + dy * t];
}

export function canDrawAt(level: Level, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x > W || y > H) return false;
  return !(level.noDraw ?? []).some(([zx, zy, zw, zh]) => x >= zx && x <= zx + zw && y >= zy && y <= zy + zh);
}

export function createCara(levelIndex: number): {
  state: CaraState;
  level: Level;
  addStroke(points: [number, number][]): boolean;
  undo(): void;
  launch(): void;
  resetBall(): void;
  step(): ('naraz' | 'odraz' | 'vyhra' | 'prohra')[];
} {
  const level = LEVELS[levelIndex]!;
  const state: CaraState = {
    level: levelIndex, lines: [], ink: level.ink,
    ball: { x: level.ball[0], y: level.ball[1], vx: 0, vy: 0, rot: 0, spin: 0 },
    running: false, tick: 0, inGoal: 0, result: null, reason: '',
  };
  let cached: { key: string; list: Collider[] } | null = null;
  const build = (): Collider[] => [
    ...level.walls.map((s) => ({ s, r: 4, kind: 'zed' as const })),
    ...goalSegments(level.goal).map((s) => ({ s, r: 4, kind: 'zed' as const })),
    ...(level.spikes ?? []).map((s) => ({ s, r: 4, kind: 'osten' as const })),
    ...(level.bumpers ?? []).map((s) => ({ s, r: 5, kind: 'odraz' as const })),
    ...state.lines.flat().map((s) => ({ s, r: INK_R, kind: 'zed' as const })),
  ];

  /** Tělesa se skládají znovu, jen když se změní čáry. */
  const colliders = (): Collider[] => {
    const key = `${state.lines.length}:${state.ink}`;
    if (cached?.key !== key) cached = { key, list: build() };
    return cached.list;
  };

  return {
    state,
    level,
    addStroke(points) {
      if (state.running || points.length < 2) return false;
      const stroke: Seg[] = [];
      for (let i = 1; i < points.length; i++) {
        const [x0, y0] = points[i - 1]!, [x1, y1] = points[i]!;
        if (!canDrawAt(level, x0, y0) || !canDrawAt(level, x1, y1)) continue;
        stroke.push([x0, y0, x1, y1]);
      }
      const len = strokeLength(stroke);
      if (!stroke.length || len > state.ink + 0.01) return false;
      // Čára přes kuličku by ji zazdila.
      const b = state.ball;
      if (stroke.some((s) => { const [cx, cy] = closest(s, b.x, b.y); return Math.hypot(cx - b.x, cy - b.y) < BALL_R + INK_R; })) return false;
      state.lines.push(stroke);
      state.ink -= len;
      return true;
    },
    undo() {
      if (state.running) return;
      const s = state.lines.pop();
      if (s) state.ink += strokeLength(s);
    },
    launch() { if (!state.result) state.running = true; },
    resetBall() {
      state.ball = { x: level.ball[0], y: level.ball[1], vx: 0, vy: 0, rot: 0, spin: 0 };
      state.running = false; state.tick = 0; state.inGoal = 0; state.result = null; state.reason = '';
    },
    step() {
      const ev: ('naraz' | 'odraz' | 'vyhra' | 'prohra')[] = [];
      if (!state.running || state.result) return ev;
      state.tick++;
      const b = state.ball;
      const cols = colliders();
      let hit = 0;
      for (let k = 0; k < SUB; k++) {
        b.vy += GRAVITY / SUB;
        b.x += b.vx / SUB;
        b.y += b.vy / SUB;
        for (const c of cols) {
          const far = BALL_R + c.r;
          if (Math.max(c.s[0], c.s[2]) < b.x - far || Math.min(c.s[0], c.s[2]) > b.x + far || Math.max(c.s[1], c.s[3]) < b.y - far || Math.min(c.s[1], c.s[3]) > b.y + far) continue;
          const [cx, cy] = closest(c.s, b.x, b.y);
          let nx = b.x - cx, ny = b.y - cy;
          const d = Math.hypot(nx, ny), min = BALL_R + c.r;
          if (d >= min) continue;
          if (d < 1e-6) { nx = 0; ny = -1; } else { nx /= d; ny /= d; }
          if (c.kind === 'osten') { state.result = 'prohra'; state.reason = 'Ostny!'; state.running = false; ev.push('prohra'); return ev; }
          b.x += nx * (min - d);
          b.y += ny * (min - d);
          const vn = b.vx * nx + b.vy * ny;
          if (vn < 0) {
            const e = c.kind === 'odraz' ? 1.05 : 0.25;
            if (c.kind === 'odraz') { b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny; const sp = Math.hypot(b.vx, b.vy); if (sp < 11) { b.vx *= 11 / sp; b.vy *= 11 / sp; } ev.push('odraz'); }
            else {
              b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
              if (vn < -2.5) hit = 1;
              // Valivé tření podél povrchu.
              const tx = -ny, ty = nx, vt = b.vx * tx + b.vy * ty;
              b.vx -= vt * 0.004 * tx; b.vy -= vt * 0.004 * ty;
              // Roztáčí ji tření o povrch, ve vzduchu si rotaci drží.
              b.spin += (vt / BALL_R - b.spin) * 0.3;
            }
          }
        }
      }
      b.rot += b.spin;
      if (hit) ev.push('naraz');
      const [gx, gy, gw] = level.goal;
      if (b.x > gx && b.x < gx + gw && b.y > gy - 44 && b.y < gy) {
        if (++state.inGoal >= 30) { state.result = 'vyhra'; state.running = false; ev.push('vyhra'); }
      } else state.inGoal = 0;
      if (!state.result && (b.y > H + 60 || b.x < -60 || b.x > W + 60)) { state.result = 'prohra'; state.reason = 'Kulička utekla'; state.running = false; ev.push('prohra'); }
      if (!state.result && state.tick > 60 * 20) { state.result = 'prohra'; state.reason = 'Došel čas'; state.running = false; ev.push('prohra'); }
      return ev;
    },
  };
}

/** Pomocník pro testy: přímka jako tah po 10 px. */
export function straight(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 10));
  return Array.from({ length: n + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n] as [number, number]);
}

export function simulate(levelIndex: number, strokes: [number, number][][]): { result: CaraState['result']; reason: string; inkUsed: number; drawn: number; ball: [number, number] } {
  const g = createCara(levelIndex);
  let drawn = 0;
  for (const s of strokes) if (g.addStroke(s)) drawn++;
  g.launch();
  for (let t = 0; t < 60 * 21 && !g.state.result; t++) g.step();
  return { result: g.state.result, reason: g.state.reason, inkUsed: g.level.ink - g.state.ink, drawn, ball: [Math.round(g.state.ball.x), Math.round(g.state.ball.y)] };
}
