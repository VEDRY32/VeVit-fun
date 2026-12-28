/**
 * Cihlobijec — vykreslení.
 *
 * Světlo jde zleva shora: cihly mají zkosené hrany a stín na zadní stěně.
 * Míček sám svítí a osvětluje cihly kolem sebe, podlaha pod pádlem zrcadlí.
 * Cihly i stíny se předkreslují do mezipaměti, snímek je jen skládá.
 */

import {
  paleta, herniPaleta, roundRect, centerText, withAlpha, shade, glow, softShadow, between,
  type ParticleSystem, type ThemeContext,
} from '@vevit-games/engine';
import {
  FIELD_W, FIELD_H, BRICK_W, BRICK_H, BRICK_TOP, PADDLE_Y, PADDLE_H, BALL_RADIUS,
  type Ball, type CihlobijecState, type PowerupKind,
} from '@vevit-games/rules/cihlobijec';

const FONT = 'Inter, system-ui, sans-serif';

/** Barva cihly podle zbývajících vrstev; nerozbitná má vlastní odstín. */
export const LAYER_COLORS = [herniPaleta.tyrkys, herniPaleta.zelena, herniPaleta.zluta];
export const SOLID_COLOR = '#7C8594';

const POWERUP_LABELS: Record<PowerupKind, string> = {
  'siroke-padlo': 'Š', 'vic-micku': '3', laser: 'L', lepidlo: 'G', zpomaleni: 'Z', prurazny: 'P',
};
export const POWERUP_COLORS: Record<PowerupKind, string> = {
  'siroke-padlo': herniPaleta.zelena,
  'vic-micku': herniPaleta.indigo,
  laser: herniPaleta.ruzova,
  lepidlo: herniPaleta.zluta,
  zpomaleni: herniPaleta.tyrkys,
  prurazny: herniPaleta.fialova,
};

export const brickColor = (hits: number, solid: boolean): string =>
  solid ? SOLID_COLOR : LAYER_COLORS[Math.max(0, Math.min(LAYER_COLORS.length, hits) - 1)]!;

const W = BRICK_W - 4;
const H = BRICK_H - 4;
/** Kreslí se ve dvojnásobku, aby cihly zůstaly ostré i na jemném displeji. */
const RES = 3;

function offscreen(w: number, h: number, scale: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const c = canvas.getContext('2d')!;
  c.scale(scale, scale);
  paint(c);
  return canvas;
}

function paintBrick(c: CanvasRenderingContext2D, color: string, solid: boolean): void {
  const body = c.createLinearGradient(0, 0, 0, H);
  body.addColorStop(0, shade(color, 0.12));
  body.addColorStop(0.5, shade(color, -0.12));
  body.addColorStop(1, shade(color, -0.42));
  c.fillStyle = body;
  roundRect(c, 0, 0, W, H, 4);
  c.fill();
  c.save();
  c.clip();
  // Zkosené hrany: nahoře a vlevo světlo, dole a vpravo stín.
  c.lineWidth = 3;
  c.strokeStyle = withAlpha('#FFFFFF', 0.5);
  c.beginPath(); c.moveTo(0, H); c.lineTo(0, 0); c.lineTo(W, 0); c.stroke();
  c.strokeStyle = withAlpha('#000000', 0.36);
  c.beginPath(); c.moveTo(W, 0); c.lineTo(W, H); c.lineTo(0, H); c.stroke();
  if (solid) {
    // Kovová deska se čtyřmi nýty.
    c.fillStyle = withAlpha('#FFFFFF', 0.1);
    for (let x = -H; x < W; x += 9) { c.beginPath(); c.moveTo(x, H); c.lineTo(x + H, 0); c.lineTo(x + H + 3, 0); c.lineTo(x + 3, H); c.fill(); }
    for (const [x, y] of [[5, 5], [W - 5, 5], [5, H - 5], [W - 5, H - 5]] as const) {
      c.fillStyle = shade(color, -0.55); c.beginPath(); c.arc(x + 0.4, y + 0.5, 1.7, 0, Math.PI * 2); c.fill();
      c.fillStyle = shade(color, 0.5); c.beginPath(); c.arc(x, y, 1.2, 0, Math.PI * 2); c.fill();
    }
  } else {
    const shine = c.createLinearGradient(0, 0, W * 0.7, H);
    shine.addColorStop(0, withAlpha('#FFFFFF', 0.34));
    shine.addColorStop(0.45, withAlpha('#FFFFFF', 0.05));
    shine.addColorStop(0.46, withAlpha('#FFFFFF', 0));
    c.fillStyle = shine;
    c.fillRect(0, 0, W, H);
  }
  c.restore();
}

/** Praskliny vycházejí z jednoho místa; tvar závisí jen na poloze cihly. */
function paintCracks(c: CanvasRenderingContext2D, seed: number, level: number): void {
  const noise = (k: number): number => { const v = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  const cx = W * (0.3 + noise(1) * 0.4);
  const cy = H * (0.35 + noise(2) * 0.3);
  const rays = 3 + level * 2;
  for (const [offset, color] of [[0.7, withAlpha('#FFFFFF', 0.35)], [0, withAlpha('#05070B', 0.75)]] as const) {
    c.strokeStyle = color;
    c.lineWidth = 0.9;
    c.beginPath();
    for (let k = 0; k < rays; k++) {
      const angle = (k / rays) * Math.PI * 2 + noise(k + 3);
      let x = cx, y = cy;
      c.moveTo(x + offset, y + offset);
      for (let step = 1; step <= 3; step++) {
        const bend = angle + (noise(k * 7 + step) - 0.5) * 1.1;
        x += Math.cos(bend) * (4 + level * 2.4);
        y += Math.sin(bend) * (2 + level * 1.1);
        c.lineTo(Math.max(1, Math.min(W - 1, x)) + offset, Math.max(1, Math.min(H - 1, y)) + offset);
      }
    }
    c.stroke();
  }
}

/** Zadní stěna: přechod, dlažba a světlo reflektoru zleva shora. */
function paintWall(c: CanvasRenderingContext2D): void {
  const base = c.createLinearGradient(0, 0, 0, FIELD_H);
  base.addColorStop(0, '#1A2136');
  base.addColorStop(0.6, '#10141F');
  base.addColorStop(1, paleta.noc);
  c.fillStyle = base;
  c.fillRect(0, 0, FIELD_W, FIELD_H);
  const size = 40;
  for (let y = 0, row = 0; y < FIELD_H; y += size, row++) for (let x = 0, col = 0; x < FIELD_W; x += size, col++) {
    const tone = Math.abs(Math.sin(col * 12.9898 + row * 78.233) * 43758.5453) % 1;
    c.fillStyle = withAlpha('#FFFFFF', 0.008 + tone * 0.02);
    c.fillRect(x + 1, y + 1, size - 2, size - 2);
    c.fillStyle = withAlpha('#FFFFFF', 0.022);
    c.fillRect(x + 1, y + 1, size - 2, 1);
  }
  const lamp = c.createRadialGradient(90, 40, 0, 90, 40, 520);
  lamp.addColorStop(0, withAlpha('#7C93D6', 0.24));
  lamp.addColorStop(1, withAlpha('#7C93D6', 0));
  c.fillStyle = lamp;
  c.fillRect(0, 0, FIELD_W, FIELD_H);
  const vignette = c.createRadialGradient(FIELD_W / 2, FIELD_H * 0.45, 220, FIELD_W / 2, FIELD_H * 0.45, 470);
  vignette.addColorStop(0, withAlpha('#000000', 0));
  vignette.addColorStop(1, withAlpha('#000000', 0.45));
  c.fillStyle = vignette;
  c.fillRect(0, 0, FIELD_W, FIELD_H);
}

/** Horní hrana lesklé podlahy, ve které se zrcadlí pádlo a míček. */
const FLOOR_Y = PADDLE_Y + PADDLE_H + 6;

/** Poloha pohyblivých věcí v minulém kroku, aby se pohyb mohl prolnout. */
export interface Snapshot { paddleX: number; balls: Array<{ ball: Ball; x: number; y: number }>; powerups: number[] }

export const snapshot = (s: CihlobijecState): Snapshot => ({
  paddleX: s.paddleX,
  balls: s.balls.map((ball) => ({ ball, x: ball.x, y: ball.y })),
  powerups: s.powerups.map((p) => p.y),
});

export interface SceneExtras {
  previous: Snapshot;
  alpha: number;
  time: number;
  particles: ParticleSystem | null;
  /** Vrstvy cihel na začátku úrovně — podle nich se kreslí praskliny. */
  original: ReadonlyMap<number, number>;
  /** Rozsvícení cihel po zásahu, 0..1. */
  flashes: ReadonlyMap<number, number>;
  /** Stopa míčků od nejstaršího bodu. */
  trail: ReadonlyArray<{ x: number; y: number }>;
  /** Zmáčknutí pádla po odrazu, 0..1. */
  press: number;
}

export const brickKey = (col: number, row: number): number => row * 100 + col;

export interface Painter { draw(c: CanvasRenderingContext2D, s: CihlobijecState, theme: ThemeContext, x: SceneExtras): void }

export function createPainter(): Painter {
  const wall = offscreen(FIELD_W, FIELD_H, 2, paintWall);
  const bricks = new Map<string, HTMLCanvasElement>();
  const cracks = new Map<number, HTMLCanvasElement>();
  const brick = (color: string, solid: boolean): HTMLCanvasElement => {
    let image = bricks.get(color);
    if (!image) { image = offscreen(W, H, RES, (c) => paintBrick(c, color, solid)); bricks.set(color, image); }
    return image;
  };
  const crack = (key: number, level: number): HTMLCanvasElement => {
    const id = key * 10 + level;
    let image = cracks.get(id);
    if (!image) { image = offscreen(W, H, RES, (c) => paintCracks(c, key + 1, level)); cracks.set(id, image); }
    return image;
  };

  const drawPaddle = (c: CanvasRenderingContext2D, x: number, w: number, s: CihlobijecState, press: number): void => {
    const y = PADDLE_Y + press * 3;
    const metal = c.createLinearGradient(0, y, 0, y + PADDLE_H);
    metal.addColorStop(0, '#FFFFFF');
    metal.addColorStop(0.35, '#C9D2E3');
    metal.addColorStop(0.55, '#8390A8');
    metal.addColorStop(1, '#4A5469');
    c.fillStyle = metal;
    roundRect(c, x - w / 2, y, w, PADDLE_H, 6);
    c.fill();
    // Barevné konce podle právě platného vylepšení.
    const tip = s.effects.lepidlo ? POWERUP_COLORS.lepidlo : s.effects.laser ? POWERUP_COLORS.laser
      : s.effects['siroke-padlo'] ? POWERUP_COLORS['siroke-padlo'] : paleta.oranzova;
    c.save();
    c.clip();
    c.fillStyle = tip;
    c.fillRect(x - w / 2, y, 12, PADDLE_H);
    c.fillRect(x + w / 2 - 12, y, 12, PADDLE_H);
    c.fillStyle = withAlpha('#FFFFFF', 0.35);
    c.fillRect(x - w / 2, y + 1.5, w, 2);
    c.fillStyle = withAlpha('#000000', 0.25);
    c.fillRect(x - w / 2, y + PADDLE_H - 3, w, 3);
    c.restore();
    if (s.effects.lepidlo) {
      c.strokeStyle = POWERUP_COLORS.lepidlo;
      c.lineWidth = 2;
      roundRect(c, x - w / 2, y, w, PADDLE_H, 6);
      c.stroke();
    }
  };

  const drawBall = (c: CanvasRenderingContext2D, x: number, y: number, color: string): void => {
    const body = c.createRadialGradient(x - 2, y - 2.4, 0.4, x, y, BALL_RADIUS);
    body.addColorStop(0, '#FFFFFF');
    body.addColorStop(0.35, shade(color, 0.45));
    body.addColorStop(1, shade(color, -0.15));
    c.fillStyle = body;
    c.beginPath();
    c.arc(x, y, BALL_RADIUS, 0, Math.PI * 2);
    c.fill();
  };

  return {
    draw(c, s, theme, { previous, alpha, time, particles, original, flashes, trail, press }) {
      const fancy = !theme.lowQuality;
      const paddleX = between(previous.paddleX, s.paddleX, alpha, 200);
      const balls = s.balls.map((ball) => {
        const old = previous.balls.find((b) => b.ball === ball);
        return {
          x: old ? between(old.x, ball.x, alpha, 60) : ball.x,
          y: old ? between(old.y, ball.y, alpha, 60) : ball.y,
          color: ball.piercing ? POWERUP_COLORS.prurazny : theme.accent,
        };
      });

      c.drawImage(wall, 0, 0, FIELD_W, FIELD_H);

      // Stíny na zadní stěně, posunuté doprava dolů od světla.
      if (fancy) {
        for (const b of s.bricks) {
          softShadow(c, b.col * BRICK_W + 2 + 5, BRICK_TOP + b.row * BRICK_H + 2 + 8, W, H, 4, 5, 0.55);
        }
        softShadow(c, paddleX - s.paddleW / 2 + 6, PADDLE_Y + 9, s.paddleW, PADDLE_H, 6, 6, 0.6);
        for (const b of balls) softShadow(c, b.x - BALL_RADIUS + 7, b.y - BALL_RADIUS + 10, BALL_RADIUS * 2, BALL_RADIUS * 2, BALL_RADIUS, 4, 0.55);
      }

      for (const b of s.bricks) {
        const x = b.col * BRICK_W + 2;
        const y = BRICK_TOP + b.row * BRICK_H + 2;
        const key = brickKey(b.col, b.row);
        c.drawImage(brick(brickColor(b.hits, b.solid), b.solid), x, y, W, H);
        const damage = b.solid ? 0 : (original.get(key) ?? b.hits) - b.hits;
        if (damage > 0) c.drawImage(crack(key, damage), x, y, W, H);
        if (b.powerup) {
          if (fancy) glow(c, x + W / 2, y + H / 2, 20 + Math.sin(time * 3 + b.col) * 2, POWERUP_COLORS[b.powerup], 0.5);
          c.fillStyle = withAlpha(paleta.noc, 0.72);
          c.beginPath();
          c.arc(x + W / 2, y + H / 2, 7.5, 0, Math.PI * 2);
          c.fill();
          centerText(c, POWERUP_LABELS[b.powerup], x + W / 2, y + H / 2 + 0.5, `800 10px ${FONT}`, '#FFFFFF');
        }
        const flash = flashes.get(key);
        if (flash) {
          c.fillStyle = withAlpha('#FFFFFF', flash * 0.6);
          roundRect(c, x, y, W, H, 4);
          c.fill();
        }
      }

      // Míček osvětluje okolí; záře se sčítá s cihlami i stěnou.
      if (fancy) {
        for (const b of balls) glow(c, b.x, b.y, 95, b.color, 0.34);
        trail.forEach((p, i) => {
          const k = (i + 1) / trail.length;
          glow(c, p.x, p.y, 4 + 7 * k, theme.accent, 0.4 * k);
        });
      }

      particles?.render(c, alpha);

      s.powerups.forEach((p, i) => {
        const before = previous.powerups.length === s.powerups.length ? previous.powerups[i]! : p.y;
        const y = between(before, p.y, alpha, 10);
        const color = POWERUP_COLORS[p.kind];
        if (fancy) {
          softShadow(c, p.x - 14 + 5, y - 9 + 8, 28, 18, 9, 5, 0.5);
          glow(c, p.x, y, 34, color, 0.5);
        }
        const body = c.createLinearGradient(0, y - 9, 0, y + 9);
        body.addColorStop(0, shade(color, 0.45));
        body.addColorStop(0.5, color);
        body.addColorStop(1, shade(color, -0.4));
        c.fillStyle = body;
        roundRect(c, p.x - 14, y - 9, 28, 18, 9);
        c.fill();
        c.fillStyle = withAlpha('#FFFFFF', 0.4);
        roundRect(c, p.x - 10, y - 7, 20, 4, 2);
        c.fill();
        centerText(c, POWERUP_LABELS[p.kind], p.x, y + 1, `800 12px ${FONT}`, paleta.noc);
      });

      for (const laser of s.lasers) {
        const y = laser.y + 11 * (1 - alpha);
        if (fancy) glow(c, laser.x, y - 6, 22, herniPaleta.ruzova, 0.8);
        c.fillStyle = '#FFFFFF';
        roundRect(c, laser.x - 1.5, y - 14, 3, 14, 1.5);
        c.fill();
      }

      // Lesklá podlaha: pádlo a míček zrcadlené pod hranou, směrem dolů slábnou.
      if (fancy) {
        c.save();
        c.beginPath();
        c.rect(0, FLOOR_Y, FIELD_W, FIELD_H - FLOOR_Y);
        c.clip();
        c.fillStyle = '#0B0E16';
        c.fillRect(0, FLOOR_Y, FIELD_W, FIELD_H - FLOOR_Y);
        c.globalAlpha = 0.5;
        c.translate(0, FLOOR_Y * 2);
        c.scale(1, -1);
        drawPaddle(c, paddleX, s.paddleW, s, press);
        for (const b of balls) {
          if (b.y > FLOOR_Y + BALL_RADIUS) continue;
          drawBall(c, b.x, b.y, b.color);
          glow(c, b.x, FLOOR_Y - (FLOOR_Y - b.y) * 0.25, 60, b.color, Math.max(0, 0.9 - (FLOOR_Y - b.y) / 160));
        }
        c.restore();
        const fade = c.createLinearGradient(0, FLOOR_Y, 0, FIELD_H);
        fade.addColorStop(0, withAlpha('#0B0E16', 0.15));
        fade.addColorStop(1, withAlpha('#0B0E16', 1));
        c.fillStyle = fade;
        c.fillRect(0, FLOOR_Y, FIELD_W, FIELD_H - FLOOR_Y);
        c.fillStyle = withAlpha('#9FB2E8', 0.28);
        c.fillRect(0, FLOOR_Y, FIELD_W, 1);
      }

      drawPaddle(c, paddleX, s.paddleW, s, press);
      for (const b of balls) drawBall(c, b.x, b.y, b.color);

      // Hlavička: skóre, úroveň, životy.
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.font = `600 14px ${FONT}`;
      c.fillStyle = theme.textMuted;
      c.fillText(`Úroveň ${s.level + 1}`, 14, 26);
      c.textAlign = 'center';
      c.fillStyle = theme.text;
      c.font = `800 22px ${FONT}`;
      c.fillText(String(s.score), FIELD_W / 2, 26);
      for (let i = 0; i < s.lives; i++) drawBall(c, FIELD_W - 20 - i * 18, 26, theme.accent);

      // Běžící vylepšení se zbývajícím časem — je vidět, kdy účinek skončí.
      let row = 0;
      for (const [kind, ticks] of Object.entries(s.effects) as Array<[PowerupKind, number]>) {
        if (kind === 'vic-micku') continue;
        const x = 14 + row * 58;
        c.fillStyle = POWERUP_COLORS[kind];
        c.font = `800 11px ${FONT}`;
        c.textAlign = 'left';
        c.fillText(POWERUP_LABELS[kind], x, 46);
        c.fillStyle = withAlpha('#FFFFFF', 0.16);
        roundRect(c, x + 12, 44, 36, 4, 2);
        c.fill();
        c.fillStyle = POWERUP_COLORS[kind];
        roundRect(c, x + 12, 44, Math.max(1, 36 * (ticks / 720)), 4, 2);
        c.fill();
        row++;
      }

      if (s.balls.some((b) => b.stuck)) {
        centerText(c, 'Mezerník nebo klepnutí vystřelí', FIELD_W / 2, PADDLE_Y - 48, `600 14px ${FONT}`, theme.text, withAlpha(paleta.noc, 0.7));
      }
    },
  };
}
