/** Kreslení světa Průchodů — sdílí ho hra i editor. */

import { herniPaleta, withAlpha } from '@vevit-games/engine';
import { TILE, BALL_R, type PruchodyGame, type Portal, type Side } from '@vevit-games/rules/pruchody';

export const PORTAL_COLORS = [herniPaleta.oranzova, herniPaleta.modra] as const;

/** Ústí průchodu jako oblouk na hraně dlaždice. */
function drawPortal(ctx: CanvasRenderingContext2D, portal: Portal, color: string, phase: number): void {
  const cx = portal.tx * TILE + TILE / 2;
  const cy = portal.ty * TILE + TILE / 2;
  const angle: Record<Side, number> = { up: -Math.PI / 2, down: Math.PI / 2, left: Math.PI, right: 0 };
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle[portal.side]);

  const pulse = 1 + Math.sin(phase * 0.08) * 0.06;
  ctx.strokeStyle = color;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(TILE / 2, 0, 5, (TILE / 2 - 3) * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = withAlpha(color, 0.3);
  ctx.beginPath();
  ctx.ellipse(TILE / 2, 0, 4, (TILE / 2 - 4) * pulse, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawWorld(ctx: CanvasRenderingContext2D, game: PruchodyGame, phase: number, accent: string): void {
  const s = game.state;
  for (let ty = 0; ty < s.height; ty++) {
    for (let tx = 0; tx < s.width; tx++) {
      const char = game.charAt(tx, ty);
      const x = tx * TILE;
      const y = ty * TILE;
      if (char === '#') {
        ctx.fillStyle = herniPaleta.kamen;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.fillStyle = withAlpha('#ffffff', 0.06);
        ctx.fillRect(x, y, TILE, 2);
      } else if (char === 'x') {
        // Kov: šrafování, aby bylo poznat, že na něj průchod nejde.
        ctx.fillStyle = herniPaleta.kamenTmavy;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = withAlpha('#ffffff', 0.12);
        ctx.lineWidth = 2;
        for (let i = -TILE; i < TILE; i += 8) {
          ctx.beginPath();
          ctx.moveTo(x + i, y + TILE);
          ctx.lineTo(x + i + TILE, y);
          ctx.stroke();
        }
      } else if (char === '^') {
        ctx.fillStyle = herniPaleta.cervena;
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(x + i * (TILE / 4), y + TILE);
          ctx.lineTo(x + (i + 0.5) * (TILE / 4), y + TILE * 0.45);
          ctx.lineTo(x + (i + 1) * (TILE / 4), y + TILE);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
  }

  // Cíl je prstenec, který dýchá.
  const ring = TILE * 0.34 + Math.sin(phase * 0.06) * 2;
  ctx.strokeStyle = herniPaleta.zelena;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(s.goal.x, s.goal.y, ring, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = withAlpha(herniPaleta.zelena, 0.2);
  ctx.fill();

  s.portals.forEach((portal, i) => {
    if (portal) drawPortal(ctx, portal, PORTAL_COLORS[i]!, phase);
  });

  // Kulička; dokud stojí, má kolem sebe naznačený start.
  if (!s.released) {
    ctx.strokeStyle = withAlpha(accent, 0.4);
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(s.start.x, s.start.y, BALL_R + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.arc(s.ball.x, s.ball.y, BALL_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = withAlpha('#ffffff', 0.35);
  ctx.beginPath();
  ctx.arc(s.ball.x - 2.5, s.ball.y - 2.5, BALL_R * 0.4, 0, Math.PI * 2);
  ctx.fill();
}


/**
 * Položení prstem. Zeď má na telefonu kolem dvaceti pixelů, takže těsně
 * vedlejší ťuknutí se přichytí k nejbližšímu místu, kam průchod jde.
 */
export function placeByFinger(game: PruchodyGame, index: 0 | 1, x: number, y: number): boolean {
  if (game.place(index, x, y)) return true;
  for (const r of [10, 20]) {
    for (const [dx, dy] of [[0, r], [0, -r], [r, 0], [-r, 0]] as const) {
      if (game.place(index, x + dx, y + dy)) return true;
    }
  }
  return false;
}
