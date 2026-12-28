/**
 * Kuličkodráha ve 3D — vlastní vykreslení přes WebGL2 renderer enginu.
 *
 * Řádek dráhy `i` leží v hloubce z = −i, sloupec `j` na x = columnCenterX(j).
 * Kamera letí za kuličkou a mlha schovává konec vygenerované dráhy. Dlaždice
 * jsou leštěné: zrcadlí kuličku, jiskry a neonové brány, kulička vrhá stín.
 */

import {
  axisRotation, between, box, globe, glowDisc, disc, compose, mat4, merge, multiply, shade,
  withAttractRenderer, createRng, herniPaleta,
  type Mat4, type Renderer3D, type Mesh, type Rng, type Vec3,
} from '@vevit-games/engine';
import {
  createKulickodraha, columnCenterX, columnAtX, CAMERA_LOOKAHEAD, TRACK_COLS, ROWS_AHEAD,
  type KulickodrahaGame,
} from '@vevit-games/rules/kulickodraha';

export const VIEW_WIDTH = 640;
export const VIEW_HEIGHT = 400;
const BALL_R = 0.32;

/** Obloha; barva obzoru je zároveň barva mlhy, takže dráha mizí do dálky beze švu. */
const HORIZON = '#24163F';
const SKY = { zenith: '#05060B', horizon: HORIZON, ground: '#0A0814' };

export interface TrackMeshes {
  tile: Mesh; rim: Mesh; ball: Mesh; shadow: Mesh; glow: Mesh; star: Mesh; spark: Mesh; gate: Mesh;
}

export function createTrackMeshes(r: Renderer3D): TrackMeshes {
  const white: Vec3 = [0.96, 0.96, 0.98];
  const stripe: Vec3 = [0.976, 0.451, 0.086];
  const dark: Vec3 = [0.1, 0.1, 0.14];
  const edge = 0.455;
  return {
    tile: r.createMesh(box(0.94, 0.35, 0.94)),
    // Svítící obruba dlaždice ze čtyř lišt.
    rim: r.createMesh(merge([
      { geometry: box(0.94, 0.03, 0.03), offset: [0, 0, edge] },
      { geometry: box(0.94, 0.03, 0.03), offset: [0, 0, -edge] },
      { geometry: box(0.03, 0.03, 0.88), offset: [edge, 0, 0] },
      { geometry: box(0.03, 0.03, 0.88), offset: [-edge, 0, 0] },
    ])),
    // Díly míče jsou střídavě barevné, ať je vidět valení.
    ball: r.createMesh(globe(BALL_R, 32, 18, (i, j) => (j === 8 || j === 9 ? dark : Math.floor(i / 4) % 2 === 0 ? white : stripe))),
    shadow: r.createMesh(disc(BALL_R, 14)),
    glow: r.createMesh(glowDisc(1, 24)),
    star: r.createMesh(box(0.08, 0.08, 0.08)),
    spark: r.createMesh(box(1, 1, 1)),
    gate: r.createMesh(merge([
      { geometry: box(0.12, 6.4, 0.12), offset: [-4.6, 1.8, 0] },
      { geometry: box(0.12, 6.4, 0.12), offset: [4.6, 1.8, 0] },
      { geometry: box(9.32, 0.12, 0.12), offset: [0, 5, 0] },
    ])),
  };
}

export function prepareRenderer(r: Renderer3D): void {
  r.setBackground(HORIZON);
  r.setSky(SKY);
  r.setLight([0.75, -1, -0.3], 1.15);
  r.setFog(16, 43);
}

const BANDS = [herniPaleta.oranzova, herniPaleta.zluta, herniPaleta.ruzova, herniPaleta.fialova, herniPaleta.tyrkys];
/** Tělo dlaždice je tmavé, barvu nese obruba a odraz. */
const BODIES = BANDS.map((c) => shade(c, -0.66));
const GATE_EVERY = 24;

interface Spark { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; color: string }

/**
 * Obrazová stránka kuličky: valení, zploštění při dopadu a jiskry.
 * Pravidla o ní nevědí; `tick` se volá po každém kroku logiky.
 */
export interface BallView {
  tick(game: KulickodrahaGame): { impact: number };
  frame(game: KulickodrahaGame, alpha: number): BallPose;
}
interface BallPose { x: number; y: number; z: number; rotation: Mat4; squash: number; sparks: Spark[]; alpha: number }

export function createBallView(rng: Rng, options: { sparks: boolean }): BallView {
  let from = { x: 0, y: 0, z: 0, vy: 0 };
  let to = from;
  let rotation = mat4();
  let turn = 0;
  let axis: Vec3 = [1, 0, 0];
  let squash = 0;
  let started = false;
  const sparks: Spark[] = [];
  const turned = (angle: number): Mat4 => {
    const out = mat4();
    return multiply(out, axisRotation(mat4(), axis, angle), rotation);
  };

  return {
    tick(game) {
      const s = game.state;
      const now = { x: s.x, y: s.y, z: s.z, vy: s.vy };
      if (!started) { started = true; to = now; }
      rotation = turned(turn);
      from = to;
      to = now;
      // Valení bez prokluzu: úhel = ujetá dráha / poloměr, osa kolmo na směr.
      const dx = to.x - from.x;
      const dz = -(to.z - from.z);
      const distance = Math.hypot(dx, dz);
      turn = distance < 5 ? distance / BALL_R : 0;
      if (distance > 1e-6) axis = [dz / distance, 0, -dx / distance];

      const impact = s.onGround && from.vy < -0.05 ? -from.vy : 0;
      squash = Math.max(squash * 0.8, Math.min(0.3, impact * 1.6));
      if (options.sparks && impact > 0) {
        const color = BANDS[Math.floor((Math.floor(s.z) + CAMERA_LOOKAHEAD) / 8) % BANDS.length]!;
        for (let k = 0; k < 14 && sparks.length < 80; k++) {
          const a = rng.range(0, Math.PI * 2);
          const v = rng.range(0.02, 0.07);
          sparks.push({ x: s.x, y: 0.06, z: -(s.z + CAMERA_LOOKAHEAD), vx: Math.cos(a) * v, vy: rng.range(0.03, 0.08), vz: Math.sin(a) * v - s.speed * 0.7, life: 1, color });
        }
      }
      for (const p of sparks) { p.x += p.vx; p.y += p.vy; p.z += p.vz; p.vy -= 0.005; p.life -= 0.035; }
      for (let k = sparks.length - 1; k >= 0; k--) if (sparks[k]!.life <= 0) sparks.splice(k, 1);
      return { impact };
    },
    frame(game, alpha) {
      if (!started) to = from = { x: game.state.x, y: game.state.y, z: game.state.z, vy: 0 };
      return {
        x: between(from.x, to.x, alpha, 2),
        y: between(from.y, to.y, alpha, 2),
        z: between(from.z, to.z, alpha, 2),
        rotation: turned(turn * alpha),
        squash, sparks, alpha,
      };
    },
  };
}

export interface TrackOptions {
  /** Vržené stíny a zrcadlení; bez nich zůstane jen tmavý kotouč pod kuličkou. */
  effects: boolean;
  /** Rychlost lehce rozšíří záběr; při omezeném pohybu ne. */
  speedZoom: boolean;
}

export function drawTrack(
  r: Renderer3D, m: TrackMeshes, game: KulickodrahaGame, ball: BallPose, time: number, aspect: number, options: TrackOptions,
): void {
  const s = game.state;
  const first = Math.max(0, Math.floor(ball.z) - 2);
  const last = Math.min(s.rows.length - 1, Math.floor(ball.z) + ROWS_AHEAD);
  const local = mat4();
  const bz = -(ball.z + CAMERA_LOOKAHEAD);

  // Matice se spočítají jednou, kreslí se z nich stín, odraz i obraz.
  // Pruhy barev po osmi řádcích — rychlost je pak vidět i na rovince.
  const tiles: number[][] = BANDS.map(() => []);
  const rims: number[][] = BANDS.map(() => []);
  for (let i = first; i <= last; i++) {
    const band = Math.floor(i / 8) % BANDS.length;
    for (let j = 0; j < TRACK_COLS; j++) {
      if (!s.rows[i]![j]) continue;
      tiles[band]!.push(...compose(local, [columnCenterX(j), -0.175, -i]));
      rims[band]!.push(...compose(local, [columnCenterX(j), 0, -i]));
    }
  }
  const tileData = tiles.map((list) => new Float32Array(list));
  const rimData = rims.map((list) => new Float32Array(list));

  const gates: Array<{ model: Mat4; color: string }> = [];
  for (let i = Math.ceil(first / GATE_EVERY) * GATE_EVERY; i <= last; i += GATE_EVERY) {
    if (i > 0) gates.push({ model: compose(mat4(), [0, 0, -i]), color: BANDS[(i / GATE_EVERY) % BANDS.length]! });
  }

  // Hvězdy daleko po stranách.
  const stars: number[] = [];
  for (let k = 0; k < 60; k++) {
    const z = -(Math.floor(ball.z / 40) * 40) - ((k * 37) % 80);
    const x = (k % 2 === 0 ? -1 : 1) * (9 + ((k * 29) % 14));
    const y = -4 + ((k * 17) % 17);
    stars.push(...compose(local, [x, y, z], [time * 0.6, time * 0.6, 0], 0.5 + (k % 3) * 0.5));
  }
  const starData = new Float32Array(stars);

  const sparkData = new Map<string, number[]>();
  for (const p of ball.sparks) {
    let list = sparkData.get(p.color);
    if (!list) { list = []; sparkData.set(p.color, list); }
    const back = 1 - ball.alpha;
    list.push(...compose(local, [p.x - p.vx * back, p.y - p.vy * back, p.z - p.vz * back], [p.life * 6, p.life * 4, 0], 0.075 * p.life));
  }

  const squashed = compose(mat4(), [ball.x, BALL_R * (1 - ball.squash) + ball.y, bz], [0, 0, 0], [1 + ball.squash * 0.4, 1 - ball.squash, 1 + ball.squash * 0.4]);
  const ballModel = multiply(mat4(), squashed, ball.rotation);

  const row = s.rows[Math.floor(ball.z) + CAMERA_LOOKAHEAD];
  const overTile = row?.[columnAtX(ball.x)] === true && ball.y > -0.05;
  const height = Math.max(0, ball.y);

  const scene = (): void => {
    BANDS.forEach((color, band) => {
      r.drawInstanced(m.tile, tileData[band]!, { color: BODIES[band]!, gloss: 0.25, shininess: 50, reflect: 0.05, mirror: options.effects ? 0.5 : 0, castShadow: false });
      r.drawInstanced(m.rim, rimData[band]!, { color, emissive: true });
    });
    r.drawInstanced(m.star, starData, { color: '#FFFFFF', emissive: true });
    for (const gate of gates) r.draw(m.gate, gate.model, { color: gate.color, emissive: true });

    r.draw(m.ball, ballModel, { gloss: 0.9, shininess: 90, reflect: 0.12 });
    if (overTile) {
      if (options.effects) {
        // Teplý odlesk kuličky na dráze; s výškou slábne a širší.
        r.draw(m.glow, compose(local, [ball.x, 0.02, bz], [0, 0, 0], 0.6 + height * 0.3), { color: '#5B2A0A', alpha: 0.8 / (1 + height * 1.5), additive: true, emissive: true });
      } else {
        r.draw(m.shadow, compose(local, [ball.x, 0.02, bz], [0, 0, 0], Math.max(0.3, 1 - height * 0.25)), { color: '#000000', alpha: 0.4 });
      }
    }
    for (const [color, list] of sparkData) r.drawInstanced(m.spark, new Float32Array(list), { color, emissive: true, additive: true });
  };

  const camera = {
    eye: [ball.x * 0.5, 3.2 + ball.y * 0.3, bz + 5.2] as Vec3,
    target: [ball.x * 0.7, ball.y * 0.4, bz - 6] as Vec3,
    fov: 58 + (options.speedZoom ? (s.speed - 0.2) * 22 : 0),
    far: 70,
  };
  if (options.effects) {
    r.renderScene(camera, aspect, { shadows: { center: [ball.x, 0, bz], radius: 5 }, mirrorY: 0 }, scene);
  } else {
    r.begin(camera, aspect);
    scene();
  }
}

let attractGame: KulickodrahaGame | null = null;
let attractView: BallView | null = null;
let attractMeshes: TrackMeshes | null = null;
let attractR: Renderer3D | null = null;
let attractT = 0;

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (attractR !== r) { attractR = r; attractMeshes = createTrackMeshes(r); }
    if (!attractGame || !attractView || t < attractT) {
      attractGame = createKulickodraha('ukazka');
      attractView = createBallView(createRng('ukazka:jiskry'), { sparks: false });
    }
    attractT = t;
    const g = attractGame;
    g.state.z = 40 + t * 12;
    g.step(0);
    g.state.over = false;
    g.state.falling = false;
    g.state.y = 0;
    g.state.vy = 0;
    g.state.onGround = true;
    // Kulička drží střed nejbližší dlaždice.
    const row = g.state.rows[Math.floor(g.state.z) + CAMERA_LOOKAHEAD] ?? [];
    const target = row.findIndex(Boolean);
    if (target >= 0) g.state.x += (columnCenterX(target) - g.state.x) * 0.2;
    attractView.tick(g);
    prepareRenderer(r);
    drawTrack(r, attractMeshes!, g, attractView.frame(g, 1), t, aspect, { effects: true, speedZoom: false });
  });
}
