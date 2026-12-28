/** Skladník — šipkami chodíš, do bedny se tlačí. Z = zpět, R = znovu. */

import {
  createSwipe, mountCanvasGame, drawHeader, drawButton, clickedButton, starsFor, herniPaleta, paleta, withAlpha,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createSkladnik, LEVELS, type SkladnikGame } from '@vevit-games/rules/skladnik';
import { manifest } from './manifest.js';

export { manifest };

const VW = 560;
const VH = 560;
const TOP = 50;

export const keymap: Partial<Keymap> = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], up: ['ArrowUp', 'KeyW'], down: ['ArrowDown', 'KeyS'],
  b: ['KeyZ', 'Backspace'], x: ['KeyR'],
};

export const controlHints = [
  { action: 'left', label: 'Chůze a tlačení', keys: '← ↑ → ↓ / ťuknutí' },
  { action: 'b', label: 'Krok zpět', keys: 'Z' },
  { action: 'x', label: 'Znovu od začátku', keys: 'R' },
];

export const touchControls: TouchControls = {
  left: { dirs: ['left', 'right', 'up', 'down'] },
  right: [
    { action: 'b', label: 'Zpět', icon: '↶' },
    { action: 'x', label: 'Znovu', icon: '⟲' },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni nebo švihni', label: 'krok tím směrem' },
];

function geometry(g: SkladnikGame): { cell: number; ox: number; oy: number } {
  const { width, height } = g.state.map;
  const cell = Math.floor(Math.min((VW - 30) / width, (VH - TOP - 70) / height));
  return { cell, ox: Math.floor((VW - cell * width) / 2), oy: TOP + Math.floor((VH - TOP - 60 - cell * height) / 2) };
}

function drawLevel(c: CanvasRenderingContext2D, g: SkladnikGame, accent: string): void {
  const { map, boxes, player, facing } = g.state;
  const { cell, ox, oy } = geometry(g);
  for (let i = 0; i < map.walls.length; i++) {
    const x = ox + (i % map.width) * cell, y = oy + Math.floor(i / map.width) * cell;
    if (map.walls[i]) {
      c.fillStyle = '#4B3A2E';
      c.fillRect(x, y, cell, cell);
      c.strokeStyle = '#2E241C';
      c.lineWidth = 1;
      c.strokeRect(x + 0.5, y + 0.5, cell / 2, cell / 2);
      c.strokeRect(x + cell / 2 + 0.5, y + cell / 2 + 0.5, cell / 2 - 1, cell / 2 - 1);
    } else {
      c.fillStyle = (i + Math.floor(i / map.width)) % 2 ? '#2A2D34' : '#25282E';
      c.fillRect(x, y, cell, cell);
    }
    if (g.isGoal(i)) {
      c.strokeStyle = withAlpha(herniPaleta.zluta, 0.8);
      c.lineWidth = 3;
      c.beginPath();
      c.arc(x + cell / 2, y + cell / 2, cell * 0.22, 0, Math.PI * 2);
      c.stroke();
    }
  }
  for (const b of boxes) {
    const x = ox + (b % map.width) * cell, y = oy + Math.floor(b / map.width) * cell;
    const ok = g.isGoal(b);
    c.fillStyle = ok ? herniPaleta.zelena : herniPaleta.hneda;
    c.beginPath();
    c.roundRect(x + cell * 0.1, y + cell * 0.1, cell * 0.8, cell * 0.8, cell * 0.1);
    c.fill();
    c.strokeStyle = ok ? '#0F5132' : '#5E4127';
    c.lineWidth = Math.max(2, cell * 0.06);
    c.beginPath();
    c.moveTo(x + cell * 0.2, y + cell * 0.2); c.lineTo(x + cell * 0.8, y + cell * 0.8);
    c.moveTo(x + cell * 0.8, y + cell * 0.2); c.lineTo(x + cell * 0.2, y + cell * 0.8);
    c.stroke();
  }
  const px = ox + (player % map.width + 0.5) * cell, py = oy + (Math.floor(player / map.width) + 0.5) * cell;
  c.fillStyle = accent;
  c.beginPath();
  c.arc(px, py, cell * 0.32, 0, Math.PI * 2);
  c.fill();
  // Kšilt ukazuje, kam se kouká.
  const ang = [0, Math.PI / 2, Math.PI, -Math.PI / 2][facing]!;
  c.fillStyle = '#0B0C10';
  c.beginPath();
  c.arc(px + Math.cos(ang) * cell * 0.14, py + Math.sin(ang) * cell * 0.14, cell * 0.08, 0, Math.PI * 2);
  c.fill();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const level = (ctx.startLevel ?? 0) % LEVELS.length;
    const game = createSkladnik(level);
    const { input } = ctx;
    const swipe = createSwipe(el, (dir) => {
      input.setVirtual(dir, true);
      input.setVirtual(dir, false);
    });
    const buttons: CanvasButton[] = [
      { id: 'zpet', label: '↶ Zpět', x: VW / 2 - 130, y: VH - 50, w: 120, h: 36 },
      { id: 'znovu', label: '⟲ Znovu', x: VW / 2 + 10, y: VH - 50, w: 120, h: 36 },
    ];
    const step = (dx: number, dy: number): void => {
      const r = game.move(dx, dy);
      if (r === 'push') ctx.audio.play('move', 0.8);
      else if (r === 'move') ctx.audio.play('tick', 1.6);
      api.score(game.state.moves);
      if (r === 'push' && game.solved()) {
        const par = LEVELS[level]!.par;
        ctx.emit({ type: 'level', index: level, stars: starsFor(game.state.pushes, par, Math.ceil(par * 1.5)) });
        api.juice.flash(herniPaleta.zelena, 0.2);
        api.finish({ win: true, score: game.state.moves, stats: { posuny: game.state.pushes } });
      }
    };
    return {
      destroy: () => swipe.destroy(),
      update() {
        if (api.isFinished()) return;
        if (input.repeated('left')) step(-1, 0);
        else if (input.repeated('right')) step(1, 0);
        else if (input.repeated('up')) step(0, -1);
        else if (input.repeated('down')) step(0, 1);
        if (input.pressed('b') && game.undo()) ctx.audio.play('click');
        if (input.pressed('x')) { game.restart(); ctx.audio.play('click'); }
        const p = input.pointer;
        const b = clickedButton(p, buttons);
        if (b?.id === 'zpet' && game.undo()) ctx.audio.play('click');
        else if (b?.id === 'znovu') { game.restart(); ctx.audio.play('click'); }
        else if (p.released && p.y < VH - 60 && !swipe.swiped()) {
          // Ťuknutí vedle skladníka = krok tím směrem.
          const { cell, ox, oy } = geometry(game);
          const { map, player } = game.state;
          const dx = p.x - (ox + (player % map.width + 0.5) * cell);
          const dy = p.y - (oy + (Math.floor(player / map.width) + 0.5) * cell);
          if (Math.hypot(dx, dy) > cell * 0.4) {
            if (Math.abs(dx) > Math.abs(dy)) step(Math.sign(dx), 0);
            else step(0, Math.sign(dy));
          }
        }
      },
      draw(c) {
        const s = game.state;
        drawHeader(c, VW, `${level + 1}. ${LEVELS[level]!.name}`, `tahy ${s.moves} · posuny ${s.pushes} (par ${LEVELS[level]!.par})`, ctx.theme);
        drawLevel(c, game, ctx.theme.accent);
        if (api.isFinished()) {
          c.fillStyle = herniPaleta.zelena;
          c.font = '800 24px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('Naskladněno!', VW / 2, VH - 32);
        } else {
          for (const b of buttons) drawButton(c, b, ctx.theme);
        }
      },
    };
  });
}

let attract: SkladnikGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  const idx = Math.floor(t / 4) % 6;
  if (!attract || attract.state.level !== idx) attract = createSkladnik(idx);
  const g = attract;
  // Skladník se jen tak prochází — směr podle času.
  if (Math.floor(t * 3) !== Math.floor((t - 1 / 60) * 3)) {
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
    const [dx, dy] = dirs[Math.floor(t * 3 + Math.sin(t) * 2) & 3]!;
    g.move(dx, dy);
  }
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / VW, canvas.height / (VH - 110)) * 1.1;
  c.save();
  c.translate((canvas.width - VW * scale) / 2, (canvas.height - (VH - 60) * scale) / 2 - TOP * scale * 0.4);
  c.scale(scale, scale);
  drawLevel(c, g, '#818CF8');
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
