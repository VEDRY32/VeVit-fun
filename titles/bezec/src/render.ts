/**
 * Vykreslení Běžce.
 *
 * Sdílí ho stránka hry i offline stránka portálu, proto je oddělené od
 * `mount` a nepotřebuje herní kontext — jen stav a barvy.
 */

import { paleta, herniPaleta, withAlpha, shade, ridge, stars, glow, groundShadow, grain, block } from '@vevit-games/engine';
import { GROUND_Y, WORLD_W, WORLD_H, type BezecGame, type ObstacleKind } from '@vevit-games/rules/bezec';

type C2D = CanvasRenderingContext2D;

/** Lineární přechod dvou barev — plynulý cyklus dne a noci. */
function mix(a: string, b: string, t: number): string {
  const parse = (hex: string): number[] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const x = parse(a);
  const y = parse(b);
  return `#${x.map((v, i) => Math.round(v + (y[i]! - v) * t).toString(16).padStart(2, '0')).join('')}`;
}

/** Barvy krajiny v podvečer a v noci. */
interface Scenery { skyTop: string; skyLow: string; far: string; mid: string; near: string; soil: string; grass: string }
const DUSK: Scenery = {
  skyTop: '#2B2A63', skyLow: '#F08A5D', far: '#8A5A83', mid: '#5B3E6B', near: '#33294F', soil: '#3A2A2E', grass: '#4F8A4C',
};
const NIGHT: Scenery = {
  skyTop: '#070A1C', skyLow: '#24305E', far: '#27315C', mid: '#1B2347', near: '#111732', soil: '#171522', grass: '#24523F',
};

function sceneryFor(night: number): Scenery {
  // Krok po dvacetinách: barvy se mění plynule, ale vrstvy se nemusí míchat každý snímek.
  const t = Math.round(night * 20) / 20;
  const out = {} as Scenery;
  for (const key of Object.keys(DUSK) as (keyof Scenery)[]) out[key] = mix(DUSK[key], NIGHT[key], t);
  return out;
}

export interface FoxPose { running: boolean; phase: number; velocity: number; squash: number; ducking: boolean }

/** Liška: běží se střídáním nohou, ve skoku se natáhne a při dopadu přikrčí. */
function drawFox(c: C2D, x: number, y: number, w: number, h: number, pose: FoxPose): void {
  const fur = '#F08A34';
  const dark = '#8E3F16';
  const cream = '#FFE9CF';
  const run = pose.phase * 0.42;
  const bob = pose.running ? Math.abs(Math.sin(run)) * 2.2 : 0;
  c.save();
  c.translate(x + w / 2, y + h);
  c.rotate(pose.running ? 0 : Math.max(-0.32, Math.min(0.35, pose.velocity * 0.035)));
  c.scale(1 + pose.squash * 0.22, 1 - pose.squash * 0.24);
  c.translate(0, -bob);
  const body = pose.ducking ? 14 : 21;
  const sway = Math.sin(run * 0.5) * 3;

  // Ocas vlaje podle rychlosti běhu i pádu.
  const tail = -6 - pose.velocity * 1.1 + sway;
  c.fillStyle = shade(fur, -0.12);
  c.beginPath();
  c.moveTo(-13, -body + 3);
  c.bezierCurveTo(-24, -body - 8 + tail, -36, -body + 2 + tail, -40, -body - 3 + tail);
  c.bezierCurveTo(-36, -body + 11 + tail, -22, -body + 10, -12, -body + 9);
  c.fill();
  c.fillStyle = cream;
  c.beginPath(); c.ellipse(-36, -body + 0.5 + tail, 5, 3.6, 0.35, 0, Math.PI * 2); c.fill();

  // Nohy: vzdálený pár je tmavší.
  c.lineCap = 'round';
  for (const [hip, shift, near] of [[-9, 0.6, 0], [10, 3.5, 0], [-6, 3.14, 1], [13, 0.2, 1]] as const) {
    const s = pose.running ? Math.sin(run + shift) : hip < 0 ? -1 : 0.9;
    const lift = pose.running ? Math.max(0, Math.cos(run + shift)) * 5 : 3;
    const kneeX = hip + s * 4;
    const footX = hip + s * 9;
    c.strokeStyle = near ? dark : shade(dark, -0.3);
    c.lineWidth = 4;
    c.beginPath(); c.moveTo(hip, -body + 8); c.quadraticCurveTo(kneeX, -7, footX, -1.8 - lift + bob); c.stroke();
  }

  const coat = c.createLinearGradient(0, -body - 9, 0, -body + 11);
  coat.addColorStop(0, shade(fur, 0.25)); coat.addColorStop(0.6, fur); coat.addColorStop(1, shade(fur, -0.3));
  c.fillStyle = coat;
  c.beginPath(); c.ellipse(1, -body + 1, 18, pose.ducking ? 7.5 : 9.5, -0.05, 0, Math.PI * 2); c.fill();
  c.fillStyle = cream;
  c.beginPath(); c.ellipse(11, -body + 5, 7, 4.6, -0.5, 0, Math.PI * 2); c.fill();

  // Hlava
  const hx = 19;
  const hy = -body - (pose.ducking ? 1 : 8);
  for (const ear of [-4.5, 2.5]) {
    c.fillStyle = shade(fur, ear < 0 ? -0.25 : 0);
    c.beginPath(); c.moveTo(hx + ear - 3.5, hy - 5); c.lineTo(hx + ear - 3, hy - 15 + sway * 0.3); c.lineTo(hx + ear + 4.5, hy - 6); c.fill();
    c.fillStyle = dark;
    c.beginPath(); c.moveTo(hx + ear - 3, hy - 11); c.lineTo(hx + ear - 3, hy - 15 + sway * 0.3); c.lineTo(hx + ear + 0.5, hy - 10.5); c.fill();
  }
  c.fillStyle = coat;
  c.beginPath(); c.arc(hx, hy, 8.6, 0, Math.PI * 2); c.fill();
  c.fillStyle = cream;
  c.beginPath(); c.moveTo(hx - 1, hy + 7.5); c.quadraticCurveTo(hx + 3, hy, hx + 14, hy + 2.6); c.quadraticCurveTo(hx + 9, hy + 7, hx - 1, hy + 8); c.fill();
  c.fillStyle = '#1C1210';
  c.beginPath(); c.arc(hx + 14, hy + 2.6, 1.9, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.ellipse(hx + 4, hy - 1.6, 1.6, 2.1, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffffff';
  c.fillRect(hx + 4, hy - 3, 1.1, 1.1);
  c.restore();
}

function drawObstacle(c: C2D, kind: ObstacleKind, x: number, y: number, w: number, h: number, night: number, time: number): void {
  const dim = -0.28 * night;
  if (kind.startsWith('pták')) {
    const flap = Math.sin(time * 14);
    const feather = shade('#4C5C8A', dim);
    c.save();
    c.translate(x + w / 2, y + h / 2 + flap * 1.5);
    c.fillStyle = shade(feather, -0.3);
    c.beginPath(); c.moveTo(-2, -2); c.quadraticCurveTo(4, -15 * flap - 4, 15, -17 * flap); c.lineTo(8, 2); c.fill();
    c.fillStyle = feather;
    c.beginPath(); c.ellipse(1, 1, 13, 6, 0.05, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.arc(-11, -2, 5.6, 0, Math.PI * 2); c.fill();
    c.fillStyle = shade(feather, 0.25);
    c.beginPath(); c.moveTo(-4, -2); c.quadraticCurveTo(2, -19 * flap - 3, 12, -21 * flap); c.lineTo(9, 3); c.fill();
    c.fillStyle = herniPaleta.oranzova;
    c.beginPath(); c.moveTo(-16, -3.5); c.lineTo(-22, -0.5); c.lineTo(-15.5, 1); c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.arc(-12.5, -3.4, 1.8, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#000000';
    c.beginPath(); c.arc(-13, -3.4, 0.9, 0, Math.PI * 2); c.fill();
    c.restore();
    return;
  }
  if (kind === 'kamen') {
    const rock = c.createLinearGradient(x, y, x + w * 0.5, y + h);
    rock.addColorStop(0, shade('#B4B8C5', dim)); rock.addColorStop(1, shade('#565C6E', dim));
    c.fillStyle = rock;
    c.beginPath();
    c.moveTo(x, y + h); c.lineTo(x + w * 0.1, y + h * 0.35); c.lineTo(x + w * 0.34, y);
    c.lineTo(x + w * 0.62, y + h * 0.08); c.lineTo(x + w * 0.88, y + h * 0.42); c.lineTo(x + w, y + h); c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(x + w * 0.34, y); c.lineTo(x + w * 0.44, y + h * 0.55); c.lineTo(x + w * 0.36, y + h); c.stroke();
    c.fillStyle = shade('#6FA55A', dim);
    c.beginPath(); c.ellipse(x + w * 0.42, y + 1.4, w * 0.17, 2.4, 0.05, 0, Math.PI * 2); c.fill();
    return;
  }
  if (kind === 'plot') {
    const wood = shade('#B98250', dim);
    block(c, x - w * 0.6, y + h * 0.2, w * 2.2, h * 0.13, wood, { radius: 1.5, gloss: 0.12 });
    block(c, x - w * 0.6, y + h * 0.54, w * 2.2, h * 0.13, wood, { radius: 1.5, gloss: 0.12 });
    block(c, x + w * 0.14, y, w * 0.72, h, shade(wood, -0.1), { radius: 3, gloss: 0.14 });
    return;
  }
  const leaf = shade('#4FA765', dim);
  if (kind === 'vetev') {
    c.strokeStyle = shade('#6B4630', dim); c.lineCap = 'round';
    c.lineWidth = 7;
    c.beginPath(); c.moveTo(x + w * 1.1, -8); c.quadraticCurveTo(x + w, y - 12, x + w * 0.72, y + 6); c.lineTo(x + 5, y + 8); c.stroke();
    for (let i = 0; i < 8; i++) {
      const lx = x + 3 + (i / 7) * (w - 6);
      const sway = Math.sin(time * 2 + i) * 1.6;
      c.fillStyle = shade(leaf, (i % 3) * 0.14 - 0.18);
      c.beginPath(); c.ellipse(lx + sway, y + h * 0.58, 5.4, h * (0.3 + 0.1 * grain(i, 1)), sway * 0.05, 0, Math.PI * 2); c.fill();
    }
    return;
  }
  // Kaktusy: pichlavý obrys je čitelnější než keř a drží stejný obdélník.
  const stems = kind === 'ker-trojity' ? 3 : kind === 'ker-velky' ? 1 : 1;
  const step = w / stems;
  for (let i = 0; i < stems; i++) {
    const sh = h * (stems === 1 || i === 1 ? 1 : 0.78);
    const cx = x + step * (i + 0.5);
    const thick = Math.min(12, step * 0.46);
    const top = y + h - sh;
    const skin = c.createLinearGradient(cx - thick / 2, 0, cx + thick / 2, 0);
    skin.addColorStop(0, shade(leaf, 0.28)); skin.addColorStop(0.5, leaf); skin.addColorStop(1, shade(leaf, -0.4));
    c.strokeStyle = skin; c.lineCap = 'round'; c.lineJoin = 'round';
    c.lineWidth = thick;
    c.beginPath(); c.moveTo(cx, y + h); c.lineTo(cx, top + thick / 2); c.stroke();
    c.lineWidth = thick * 0.6;
    const arm = step * 0.5 - thick * 0.3;
    c.beginPath();
    c.moveTo(cx, y + h - sh * 0.3); c.lineTo(cx - arm, y + h - sh * 0.36); c.lineTo(cx - arm, y + h - sh * 0.62);
    c.moveTo(cx, y + h - sh * 0.45); c.lineTo(cx + arm, y + h - sh * 0.5); c.lineTo(cx + arm, y + h - sh * 0.74);
    c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.9;
    c.beginPath();
    for (let k = 0; k < sh / 8; k++) { const sy = top + 5 + k * 8; c.moveTo(cx - thick * 0.15, sy); c.lineTo(cx - thick * 0.15 - 2, sy - 2); }
    c.stroke();
    if (i === 0) { c.fillStyle = herniPaleta.ruzova; c.beginPath(); c.arc(cx, top + 1, 2.6, 0, Math.PI * 2); c.fill(); }
  }
}

function drawWorld(c: C2D, night: number, travelled: number, time: number): void {
  const s = sceneryFor(night);
  const sky = c.createLinearGradient(0, 0, 0, GROUND_Y);
  sky.addColorStop(0, s.skyTop); sky.addColorStop(1, s.skyLow);
  c.fillStyle = sky;
  c.fillRect(0, 0, WORLD_W, WORLD_H);

  if (night > 0.3) {
    c.save();
    c.globalAlpha = (night - 0.3) * 1.4;
    stars(c, WORLD_W, GROUND_Y - 50, travelled * 0.02, 0, time, 70);
    c.restore();
  }
  // Slunce zapadá, měsíc vychází.
  const sunY = 70 + night * 150;
  glow(c, 470, sunY, 110, '#FFC27A', 0.8 * (1 - night));
  c.fillStyle = '#FFE3B0';
  c.beginPath(); c.arc(470, sunY, 22, 0, Math.PI * 2); c.fill();
  const moonY = 210 - night * 160;
  glow(c, 150, moonY, 70, '#BFD4FF', night * 0.5);
  c.fillStyle = '#E8EEFF';
  c.beginPath(); c.arc(150, moonY, 15, 0, Math.PI * 2); c.fill();
  c.fillStyle = withAlpha('#9FB0DA', 0.55);
  c.beginPath(); c.arc(145, moonY - 3, 3, 0, Math.PI * 2); c.arc(155, moonY + 5, 2, 0, Math.PI * 2); c.fill();

  // Mraky
  for (let i = 0; i < 5; i++) {
    const cx = (((grain(i, 1) * 800 - travelled * (0.05 + 0.03 * i)) % 800) + 800) % 800 - 80;
    const cy = 26 + grain(i, 2) * 60;
    c.fillStyle = withAlpha(mix('#FFE3D0', '#5A6AA0', night), 0.28);
    c.beginPath();
    c.ellipse(cx, cy, 38, 8, 0, 0, Math.PI * 2); c.ellipse(cx - 12, cy - 6, 17, 9, 0, 0, Math.PI * 2); c.ellipse(cx + 11, cy - 4, 14, 7, 0, 0, Math.PI * 2);
    c.fill();
  }
  ridge(c, WORLD_W, GROUND_Y, 100, travelled * 0.08, s.far, 'hory', 1);
  ridge(c, WORLD_W, GROUND_Y, 62, travelled * 0.2, s.mid, 'kopce', 2);
  ridge(c, WORLD_W, GROUND_Y, 44, travelled * 0.42, s.near, 'stromy', 3);
  // Opar nad zemí odděluje krajinu od dráhy.
  const haze = c.createLinearGradient(0, GROUND_Y - 50, 0, GROUND_Y);
  haze.addColorStop(0, withAlpha(s.skyLow, 0)); haze.addColorStop(1, withAlpha(s.skyLow, 0.34));
  c.fillStyle = haze;
  c.fillRect(0, GROUND_Y - 50, WORLD_W, 50);

  const soil = c.createLinearGradient(0, GROUND_Y, 0, WORLD_H);
  soil.addColorStop(0, s.soil); soil.addColorStop(1, shade(s.soil, -0.55));
  c.fillStyle = soil;
  c.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  c.fillStyle = s.grass;
  c.fillRect(0, GROUND_Y, WORLD_W, 5);
  c.fillStyle = shade(s.grass, 0.3);
  c.fillRect(0, GROUND_Y, WORLD_W, 1.4);
  const first = Math.floor(travelled / 16);
  c.fillStyle = s.grass;
  c.beginPath();
  for (let i = first; i < first + 43; i++) {
    const gx = i * 16 - travelled + grain(i, 1) * 10;
    const gh = 3 + grain(i, 2) * 5;
    c.moveTo(gx, GROUND_Y + 1); c.lineTo(gx + 2, GROUND_Y - gh); c.lineTo(gx + 4, GROUND_Y + 1);
  }
  c.fill();
  for (let i = first; i < first + 43; i++) {
    c.fillStyle = withAlpha(grain(i, 5) > 0.5 ? '#ffffff' : '#000000', 0.12);
    c.fillRect(i * 16 - travelled + grain(i, 6) * 12, GROUND_Y + 11 + grain(i, 7) * 22, 3 + grain(i, 8) * 8, 2);
  }
}

export interface DrawOptions {
  showHint: boolean;
  bestScore?: number | null;
  /** Text nad plochou — offline stránka tudy hlásí stav připojení. */
  banner?: string;
  /** Zbytek kroku 0..1: o kolik je obraz za logikou. */
  alpha?: number;
  time?: number;
  /** Stlačení při dopadu 0..1. */
  squash?: number;
  /** Kresba mezi zemí a liškou — prach a jiskry. */
  effects?: (c: C2D) => void;
}

export function drawBezec(c: C2D, game: BezecGame, options: DrawOptions): void {
  const { state } = game;
  const time = options.time ?? state.tick / 60;
  const moving = state.started && !state.over;
  // Svět se mezi kroky logiky posouvá rovnoměrně, stačí ho o zbytek kroku vrátit.
  const back = moving ? (1 - (options.alpha ?? 1)) * (state.speed / 65536) : 0;
  const travelled = state.distance / 65536 - back;
  drawWorld(c, state.night, travelled, time);

  const fox = game.foxRect();
  if (options.bestScore != null && options.bestScore > 0) {
    const markX = fox.x + options.bestScore * 10 - travelled;
    if (markX > -30 && markX < WORLD_W + 30) {
      c.fillStyle = '#C9CDD8';
      c.fillRect(markX - 1.5, GROUND_Y - 72, 3, 72);
      const wave = Math.sin(time * 6) * 2;
      c.fillStyle = herniPaleta.zluta;
      c.beginPath(); c.moveTo(markX, GROUND_Y - 72); c.quadraticCurveTo(markX + 12, GROUND_Y - 74 + wave, markX + 24, GROUND_Y - 64 + wave);
      c.quadraticCurveTo(markX + 12, GROUND_Y - 60 - wave, markX, GROUND_Y - 56); c.fill();
      c.font = '700 10px Inter, system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'bottom';
      c.fillText('REKORD', markX, GROUND_Y - 76);
    }
  }

  for (const r of game.obstacleRects()) {
    const flying = r.kind.startsWith('pták') || r.kind === 'vetev';
    groundShadow(c, r.x + back + r.w / 2 + 5, GROUND_Y + 3, r.w * 0.7, 4, flying ? 0.6 : 0);
    drawObstacle(c, r.kind, r.x + back, r.y, r.w, r.h, state.night, time);
  }

  const lift = state.onGround ? 0 : (state.velocity / 65536) * (1 - (options.alpha ?? 1));
  const height = Math.max(0, GROUND_Y - (fox.y + fox.h - lift));
  groundShadow(c, fox.x + fox.w / 2, GROUND_Y + 3, 24, 5, Math.min(1.1, height / 80), 0.55);
  options.effects?.(c);
  drawFox(c, fox.x, fox.y - lift, fox.w, fox.h, {
    running: state.onGround && moving, phase: state.tick + (options.alpha ?? 0), velocity: state.onGround ? 0 : state.velocity / 65536,
    squash: options.squash ?? 0, ducking: state.ducking && state.onGround,
  });

  c.textBaseline = 'top';
  c.textAlign = 'right';
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.font = '800 20px Inter, system-ui, sans-serif';
  const score = String(state.score).padStart(5, '0');
  c.fillText(score, WORLD_W - 13, 13);
  c.fillStyle = paleta.text;
  c.fillText(score, WORLD_W - 14, 12);
  if (options.bestScore != null && options.bestScore > 0) {
    c.font = '600 12px Inter, system-ui, sans-serif';
    c.fillStyle = withAlpha(paleta.text, 0.7);
    c.fillText(`Rekord ${options.bestScore}`, WORLD_W - 14, 36);
  }
  if (options.banner) {
    c.textAlign = 'left';
    c.font = '500 14px Inter, system-ui, sans-serif';
    c.fillStyle = withAlpha(paleta.text, 0.85);
    c.fillText(options.banner, 14, 14);
  }
  c.textAlign = 'center';
  if (options.showHint && !state.started) {
    c.font = '700 16px Inter, system-ui, sans-serif';
    c.fillStyle = paleta.text;
    c.fillText('Skoč mezerníkem nebo ťuknutím', WORLD_W / 2, 66);
  }
  if (state.over) {
    c.fillStyle = 'rgba(4,6,16,0.45)';
    c.fillRect(0, 0, WORLD_W, WORLD_H);
    c.font = '800 26px Inter, system-ui, sans-serif';
    c.fillStyle = paleta.text;
    c.fillText('Konec běhu', WORLD_W / 2, 74);
    c.font = '500 14px Inter, system-ui, sans-serif';
    c.fillText('Skok spustí nový', WORLD_W / 2, 108);
  }
}

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const { width, height } = canvas;
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, width, height);
  // Scéna se ořízne na poměr dlaždice, aby nezůstaly pruhy.
  const scale = Math.max(width / WORLD_W, height / WORLD_H);
  c.save();
  c.scale(scale, scale);
  c.translate(0, height / scale - WORLD_H);
  const night = (Math.sin(t * 0.3) + 1) / 2;
  drawWorld(c, night, t * 260, t);
  // Kaktus dojede k lišce přesně ve vrcholu skoku.
  const period = 2.6;
  const k = (t % period) / period;
  const x = 90 + (0.5 - k) * 260 * period;
  drawObstacle(c, 'ker-velky', x, GROUND_Y - 44, 28, 44, night, t);
  const j = (k - 0.36) / 0.3;
  const air = j > 0 && j < 1;
  const lift = air ? 4 * j * (1 - j) * 84 : 0;
  groundShadow(c, 109, GROUND_Y + 3, 24, 5, lift / 80, 0.55);
  drawFox(c, 90, GROUND_Y - 40 - lift, 38, 40, { running: !air, phase: t * 60, velocity: air ? (j - 0.5) * 18 : 0, squash: 0, ducking: false });
  c.restore();
}
