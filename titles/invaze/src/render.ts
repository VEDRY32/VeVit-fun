/** Kresba Invaze: hvězdné pole, svítící nepřátelé poskládaní z tvarů, loď s motorem. */

import { herniPaleta, withAlpha, shade, glow, stars, cached, roundRect, backdrop } from '@vevit-games/engine';
import { FIELD_W, FIELD_H, PLAYER_Y, PLAYER_W, PLAYER_H, SHIELD_CELL, SHIELD_COLS, SHIELD_ROWS, SHIELD_Y, type EnemyKind, type Shield } from '@vevit-games/rules/invaze';

type C2D = CanvasRenderingContext2D;

export const ENEMY_COLORS: Record<EnemyKind, string> = {
  zakladni: herniPaleta.indigo, dvojstrelec: herniPaleta.zluta, stitovy: herniPaleta.ruzova,
};

export function drawSpace(c: C2D, time: number, width = FIELD_W, height = FIELD_H): void {
  backdrop(c, width, height, { top: '#0B1030', bottom: '#120A22', light: '#6D7BFF', vignette: 0.35 });
  glow(c, width * 0.82, height * 0.3, 210, '#7C3AED', 0.22);
  glow(c, width * 0.12, height * 0.62, 180, '#0EA5E9', 0.16);
  stars(c, width, height, 0, -time * 14, time, 110);
  // Obzor planety pod lodí.
  cached(c, 'planeta', 0, height - 60, width, 60, (g) => {
    const f = g.createRadialGradient(width / 2, 620, 560, width / 2, 620, 612);
    f.addColorStop(0, '#16233F'); f.addColorStop(0.9, '#1F3B63'); f.addColorStop(0.97, '#5BB6E8'); f.addColorStop(1, 'rgba(91,182,232,0)');
    g.fillStyle = f; g.fillRect(0, 0, width, 60);
  });
}

/** Nepřítel jako geometrický tvar; každý typ má jinou siluetu, ne jen barvu. */
export function drawEnemy(c: C2D, kind: EnemyKind, x: number, y: number, w: number, h: number, phase: number, options: { damaged?: boolean; flash?: number; tilt?: number } = {}): void {
  const color = ENEMY_COLORS[kind];
  const step = phase % 2 === 0;
  c.save();
  c.translate(x + w / 2, y + h / 2);
  c.rotate(options.tilt ?? 0);
  glow(c, 0, 0, w * 0.95, color, 0.32);
  const flash = (options.flash ?? 0) > 0.05;
  cached(c, `nepritel:${kind}:${step}:${options.damaged ?? false}:${flash}`, -w / 2, -h / 2, w, h, (g) => {
    const body = g.createLinearGradient(0, 0, w * 0.4, h);
    const base = flash ? '#ffffff' : color;
    body.addColorStop(0, shade(base, 0.45)); body.addColorStop(0.5, base); body.addColorStop(1, shade(base, -0.4));
    g.fillStyle = body;
    g.strokeStyle = shade(color, -0.55); g.lineWidth = 1;
    const eye = (ex: number, ey: number, r = 2.2): void => {
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(ex, ey, r, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#0B1030'; g.beginPath(); g.arc(ex, ey + 0.6, r * 0.5, 0, Math.PI * 2); g.fill();
    };
    if (kind === 'zakladni') {
      // Medúza: kopule a kráčející chapadla.
      g.beginPath(); g.moveTo(3, h * 0.62); g.quadraticCurveTo(3, 0, w / 2, 0); g.quadraticCurveTo(w - 3, 0, w - 3, h * 0.62); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = base; g.lineWidth = 2.6; g.lineCap = 'round';
      for (let i = 0; i < 4; i++) {
        const lx = 5 + i * (w - 10) / 3; const s = (i % 2 === 0) === step ? 2.4 : -2.4;
        g.beginPath(); g.moveTo(lx, h * 0.6); g.quadraticCurveTo(lx + s, h * 0.8, lx - s * 0.4, h - 1); g.stroke();
      }
      eye(w * 0.36, h * 0.36); eye(w * 0.64, h * 0.36);
    } else if (kind === 'dvojstrelec') {
      // Stíhač: trojúhelník se dvěma hlavněmi.
      g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w - 1, 2); g.lineTo(w / 2, 5); g.lineTo(1, 2); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = shade(color, -0.45);
      g.fillRect(w * 0.18, h * 0.3 + (step ? 1 : 0), 4, h * 0.62); g.fillRect(w * 0.82 - 4, h * 0.3 + (step ? 1 : 0), 4, h * 0.62);
      eye(w / 2, h * 0.42, 3);
    } else {
      // Štítonoš: jádro v pancéřovém rámu, po zásahu rám zmizí.
      g.beginPath(); g.arc(w / 2, h / 2, h / 2 - 2.5, 0, Math.PI * 2); g.fill(); g.stroke();
      if (!options.damaged) {
        g.strokeStyle = shade(color, 0.5); g.lineWidth = 2.4;
        g.beginPath(); g.roundRect(1.5, 1.5, w - 3, h - 3, 5); g.stroke();
      } else {
        g.strokeStyle = shade(color, -0.6); g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(w * 0.36, 4); g.lineTo(w * 0.48, h * 0.45); g.lineTo(w * 0.4, h - 4); g.stroke();
      }
      eye(w / 2 + (step ? -1.2 : 1.2), h / 2, 3);
    }
  }, 1);
  c.restore();
}

export function drawSaucer(c: C2D, x: number, time: number): void {
  const y = 50 + Math.sin(time * 5) * 2;
  glow(c, x, y + 10, 52, herniPaleta.fialova, 0.6);
  c.fillStyle = withAlpha('#C4B5FD', 0.55);
  c.beginPath(); c.arc(x, y - 3, 11, Math.PI, 0); c.fill();
  const hull = c.createLinearGradient(0, y - 8, 0, y + 9);
  hull.addColorStop(0, '#E9D5FF'); hull.addColorStop(0.5, herniPaleta.fialova); hull.addColorStop(1, '#4C1D95');
  c.fillStyle = hull;
  c.beginPath(); c.ellipse(x, y + 1, 24, 7.5, 0, 0, Math.PI * 2); c.fill();
  for (let i = 0; i < 5; i++) {
    c.fillStyle = Math.floor(time * 9 + i) % 3 === 0 ? '#FDE68A' : '#6D28D9';
    c.beginPath(); c.arc(x - 16 + i * 8, y + 2 + Math.abs(i - 2) * -0.6, 1.8, 0, Math.PI * 2); c.fill();
  }
}

export function drawShip(c: C2D, x: number, time: number, tilt: number, thrust: number): void {
  const w = PLAYER_W, h = PLAYER_H + 4, y = PLAYER_Y - 4;
  c.save();
  c.translate(x, y + h);
  c.transform(1, 0, tilt * 0.22, 1, 0, 0);
  const flame = 9 + thrust * 7 + Math.sin(time * 50) * 2.5;
  glow(c, 0, 3, 22 + thrust * 8, '#38BDF8', 0.8);
  c.fillStyle = '#BAE6FD';
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 8 - 3, 0); c.lineTo(s * 8, flame); c.lineTo(s * 8 + 3, 0); c.fill(); }
  const hull = c.createLinearGradient(-w / 2, -h, w / 2, 0);
  hull.addColorStop(0, '#A7F3D0'); hull.addColorStop(0.45, '#10B981'); hull.addColorStop(1, '#064E3B');
  c.fillStyle = hull;
  c.beginPath(); c.moveTo(0, -h); c.lineTo(6, -h * 0.45); c.lineTo(w / 2, -2); c.lineTo(w / 2, 1); c.lineTo(-w / 2, 1); c.lineTo(-w / 2, -2); c.lineTo(-6, -h * 0.45); c.closePath(); c.fill();
  c.fillStyle = '#052E24'; c.fillRect(-w / 2 + 1, -8, 3, 8); c.fillRect(w / 2 - 4, -8, 3, 8);
  c.fillStyle = '#E0F2FE'; c.beginPath(); c.ellipse(0, -h * 0.45, 3, 5, 0, 0, Math.PI * 2); c.fill();
  c.restore();
}

export function drawShield(c: C2D, shield: Shield): void {
  for (let row = 0; row < SHIELD_ROWS; row++) {
    for (let col = 0; col < SHIELD_COLS; col++) {
      if (!shield.cells[row]![col]) continue;
      const x = shield.x + col * SHIELD_CELL, y = SHIELD_Y + row * SHIELD_CELL;
      const above = shield.cells[row - 1]?.[col], left = shield.cells[row]![col - 1];
      c.fillStyle = shade(herniPaleta.tyrkys, -0.12 - row * 0.07);
      c.fillRect(x, y, SHIELD_CELL + 0.4, SHIELD_CELL + 0.4);
      if (!above) { c.fillStyle = 'rgba(255,255,255,0.65)'; c.fillRect(x, y, SHIELD_CELL + 0.4, 1.4); }
      if (!left) { c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(x, y, 1.2, SHIELD_CELL); }
    }
  }
}

export function drawShot(c: C2D, x: number, y: number, mine: boolean): void {
  const color = mine ? '#7DD3FC' : herniPaleta.ruzova;
  glow(c, x, y, 13, color, 0.8);
  c.fillStyle = '#ffffff';
  roundRect(c, x - 1.6, y - 7, 3.2, 14, 1.6); c.fill();
}

export function drawHeat(c: C2D, x: number, y: number, w: number, heat: number, hot: boolean, time: number): void {
  c.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(c, x, y, w, 7, 3.5); c.fill();
  const color = hot ? herniPaleta.cervena : heat > 0.7 ? herniPaleta.oranzova : '#10B981';
  c.globalAlpha = hot ? 0.65 + 0.35 * Math.sin(time * 16) : 1;
  c.fillStyle = color;
  roundRect(c, x, y, Math.max(3, w * heat), 7, 3.5); c.fill();
  c.globalAlpha = 1;
}
