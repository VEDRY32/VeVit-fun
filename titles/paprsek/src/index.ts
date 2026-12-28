/** Paprsek — klik na zrcadlo ho otočí. */

import {
  createMotion, createParticles, drawHeader, ease, herniPaleta, mountCanvasGame, starsFor,
  type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createPaprsek, trace, PAPRSEK_LEVELS, type BeamSegment, type PaprsekGame } from '@vevit-games/rules/paprsek';
import { manifest } from './manifest.js';
import { drawLevel, drawRoom } from './render.js';

export { manifest };

const VW = 540;
const VH = 600;
const BOARD = 500;
const BX = 20;
const BY = 60;
const BEAM = [herniPaleta.cervena, herniPaleta.zelena, herniPaleta.modra];

export const controlHints = [{ action: 'pointer', label: 'Otočit zrcadlo / sklo', keys: 'klik / tap' }];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na zrcadlo = otočit' },
];

function banner(c: CanvasRenderingContext2D, text: string, y: number, k: number, color: string): void {
  c.save();
  c.translate(VW / 2, y);
  c.scale(k, k);
  c.font = '800 26px Inter, system-ui, sans-serif';
  const w = c.measureText(text).width + 56;
  c.fillStyle = 'rgba(10,16,26,0.82)';
  c.beginPath(); c.roundRect(-w / 2, -28, w, 56, 16); c.fill();
  c.strokeStyle = color; c.lineWidth = 2; c.stroke();
  c.fillStyle = color;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText(text, 0, 1);
  c.restore();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const index = (ctx.startLevel ?? 0) % PAPRSEK_LEVELS;
    const game = createPaprsek('kampan', index);
    const cell = BOARD / game.level.size;
    const motion = createMotion(ctx.theme.reducedMotion);
    const fx = createParticles(ctx.rng.fork('fx'), 160);
    motion.play('svetlo', 0.9);
    const cellAt = (): number => {
      const { x, y } = ctx.input.pointer;
      const gx = Math.floor((x - BX) / cell), gy = Math.floor((y - BY) / cell);
      return gx < 0 || gy < 0 || gx >= game.level.size || gy >= game.level.size ? -1 : gy * game.level.size + gx;
    };
    let look: { key: string; list: BeamSegment[] } = { key: '', list: [] };
    /** Kudy by světlo šlo po otočení zrcadla pod kurzorem. */
    const preview = (i: number): BeamSegment[] => {
      const p = game.level.cells[i];
      if (!p || (p.kind !== 'mirror' && p.kind !== 'splitter')) return [];
      const key = `${i}:${game.clicks}`;
      if (look.key !== key) { const cells = [...game.level.cells]; cells[i] = { ...p, slash: !p.slash }; look = { key, list: trace({ size: game.level.size, cells }).segments }; }
      return look.list;
    };
    const lit = (): number => { const t = trace(game.level); return game.level.cells.filter((p, i) => p.kind === 'target' && t.lit.get(i)?.has(p.color) && t.lit.get(i)!.size === 1).length; };
    const targets = game.level.cells.filter((p) => p.kind === 'target').length;
    let shining = lit();
    return {
      update() {
        fx.update();
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        if (!p.released) return;
        const i = cellAt();
        if (i < 0) return;
        if (!game.toggle(i)) { if (game.level.cells[i]!.kind !== 'empty') ctx.audio.play('tick', 0.6); return; }
        ctx.audio.play('rotate');
        motion.play(`zrc${i}`, 0.22);
        motion.play('svetlo', 0.45);
        fx.emit({ x: BX + (i % game.level.size + 0.5) * cell, y: BY + (Math.floor(i / game.level.size) + 0.5) * cell, count: 8, color: '#DCEBFF', speed: 1.8, life: 20, size: 3, shape: 'jiskra', glow: true });
        const now = lit();
        if (now > shining) ctx.audio.play('pickup');
        shining = now;
        api.score(game.clicks);
        if (game.solved()) {
          const min = game.minClicks();
          ctx.emit({ type: 'level', index, stars: starsFor(game.clicks, min, min + 3) });
          motion.play('konec', 0.4, 0.45);
          api.finish({ win: true, score: game.clicks });
        }
      },
      draw(c, time, { dt }) {
        motion.tick(dt);
        drawRoom(c, VW, VH);
        drawHeader(c, VW, `Úroveň ${index + 1}/${PAPRSEK_LEVELS}`, `cíle ${shining}/${targets} · otočení ${game.clicks} (nejméně ${game.minClicks()})`, ctx.theme);
        const hover = api.isFinished() ? -1 : cellAt();
        const piece = game.level.cells[hover];
        const turns = piece?.kind === 'mirror' || piece?.kind === 'splitter';
        drawLevel(c, game, { bx: BX, by: BY, board: BOARD, beam: BEAM, time: ctx.theme.reducedMotion ? 0 : time, motion, hover: turns ? hover : -1, letters: ctx.theme.colorblind, preview: turns ? preview(hover) : [] });
        fx.render(c);
        if (api.isFinished()) banner(c, 'Všechny cíle svítí!', VH / 2, ease.back(motion.t('konec')), '#FFE27A');
      },
    };
  });
}

const show = createMotion(false);
let shown = 0;
let attract: PaprsekGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  attract ??= createPaprsek('kampan', 8);
  const g = attract;
  const k = Math.floor(t * 0.8);
  // Každou chvíli se jedno zrcadlo pootočí a zase vrátí.
  g.level.cells.forEach((p, i) => { if (p.kind !== 'mirror') return; const slash = (i * 7 + k) % 5 === 0 ? !g.level.solution[i] : g.level.solution[i]!; if (slash !== p.slash) { p.slash = slash; show.play(`zrc${i}`, 0.25); } });
  show.tick(Math.max(0, Math.min(0.05, t - shown)));
  shown = t;
  drawRoom(c, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (BOARD + 16);
  c.save();
  c.translate((canvas.width - BOARD * scale) / 2 - BX * scale, (canvas.height - BOARD * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawLevel(c, g, { bx: BX, by: BY, board: BOARD, beam: BEAM, time: t, motion: show, hover: -1, letters: false, preview: [] });
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
