/**
 * Kuličkodráha ve 3D — vlastní vykreslení přes WebGL2 renderer enginu.
 *
 * Řádek dráhy `i` leží v hloubce z = −i, sloupec `j` na x = columnCenterX(j).
 * Kamera letí za kuličkou a mlha schovává konec vygenerované dráhy.
 */

import {
  box, sphere, disc, compose, mat4, withAttractRenderer, herniPaleta, paleta,
  type Renderer3D, type Mesh, type Vec3,
} from '@vevit-games/engine';
import {
  createKulickodraha, columnCenterX, CAMERA_LOOKAHEAD, TRACK_COLS, ROWS_AHEAD,
  type KulickodrahaGame,
} from '@vevit-games/rules/kulickodraha';

export const VIEW_WIDTH = 640;
export const VIEW_HEIGHT = 400;
const BALL_R = 0.32;

export interface TrackMeshes { tile: Mesh; ball: Mesh; shadow: Mesh; star: Mesh }

export function createTrackMeshes(r: Renderer3D): TrackMeshes {
  return {
    tile: r.createMesh(box(0.94, 0.35, 0.94)),
    ball: r.createMesh(sphere(BALL_R, 2)),
    shadow: r.createMesh(disc(BALL_R, 14)),
    star: r.createMesh(box(0.08, 0.08, 0.08)),
  };
}

const BANDS = [herniPaleta.oranzova, herniPaleta.zluta, herniPaleta.ruzova, herniPaleta.fialova, herniPaleta.tyrkys];

export function cameraFor(game: KulickodrahaGame): { eye: Vec3; target: Vec3; fov: number; far: number } {
  const s = game.state;
  const bz = -(s.z + CAMERA_LOOKAHEAD);
  return { eye: [s.x * 0.5, 3.2 + s.y * 0.3, bz + 5.2], target: [s.x * 0.7, 0 + s.y * 0.4, bz - 6], fov: 58, far: 60 };
}

export function drawTrack(r: Renderer3D, m: TrackMeshes, game: KulickodrahaGame, time: number): void {
  const s = game.state;
  const first = Math.max(0, Math.floor(s.z) - 2);
  const last = Math.min(s.rows.length - 1, Math.floor(s.z) + ROWS_AHEAD);
  const local = mat4();
  // Pruhy barev po osmi řádcích — rychlost je pak vidět i na rovince.
  const bands = new Map<number, number[]>();
  for (let i = first; i <= last; i++) {
    const row = s.rows[i]!;
    const band = Math.floor(i / 8) % BANDS.length;
    let list = bands.get(band);
    if (!list) { list = []; bands.set(band, list); }
    for (let j = 0; j < TRACK_COLS; j++) {
      if (!row[j]) continue;
      compose(local, [columnCenterX(j), -0.175, -i]);
      list.push(...local);
    }
  }
  for (const [band, list] of bands) r.drawInstanced(m.tile, new Float32Array(list), { color: BANDS[band] });

  // Hvězdy daleko po stranách.
  const stars: number[] = [];
  for (let k = 0; k < 40; k++) {
    const z = -(Math.floor(s.z / 40) * 40) - ((k * 37) % 80);
    const x = ((k * 53) % 2 === 0 ? -1 : 1) * (8 + ((k * 29) % 12));
    const y = -3 + ((k * 17) % 14);
    compose(local, [x, y, z], [time, time, 0], 1 + (k % 3));
    stars.push(...local);
  }
  r.drawInstanced(m.star, new Float32Array(stars), { color: '#ffffff', emissive: true });

  const bz = -(s.z + CAMERA_LOOKAHEAD);
  if (s.y > -0.5) {
    compose(local, [s.x, 0.01, bz], [0, 0, 0], Math.max(0.3, 1 - s.y * 0.25));
    r.draw(m.shadow, local, { color: '#000000', alpha: 0.4 });
  }
  compose(local, [s.x, BALL_R + s.y, bz], [-s.z / BALL_R, 0, -s.x / BALL_R]);
  r.draw(m.ball, local, { color: '#F4F4F5' });
}

let attractGame: KulickodrahaGame | null = null;
let attractMeshes: TrackMeshes | null = null;
let attractR: Renderer3D | null = null;
let attractT = 0;

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  withAttractRenderer(canvas, (r, aspect) => {
    if (attractR !== r) { attractR = r; attractMeshes = createTrackMeshes(r); }
    if (!attractGame || t < attractT) attractGame = createKulickodraha('ukazka');
    attractT = t;
    const g = attractGame;
    g.state.z = 40 + t * 12;
    g.step(0);
    g.state.over = false;
    g.state.y = 0;
    // Kulička drží střed nejbližší dlaždice.
    const row = g.state.rows[Math.floor(g.state.z) + CAMERA_LOOKAHEAD] ?? [];
    const target = row.findIndex(Boolean);
    if (target >= 0) g.state.x += (columnCenterX(target) - g.state.x) * 0.2;
    r.setBackground(paleta.noc);
    r.setLight([-0.3, -1, -0.4], 1);
    r.setFog(18, 45);
    r.begin(cameraFor(g), aspect);
    drawTrack(r, attractMeshes!, g, t);
  });
}
