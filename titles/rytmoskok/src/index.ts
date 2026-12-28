/**
 * Rytmoskok — mezerník / šipka nahoru / ťuknutí = skok. Skákej na dobu
 * (svítící značky na zemi), překážka je vždy v půlce mezi nimi.
 * Hudbu si hra pouští sama, aby seděla na doby i po pauze.
 */

import {
  mountCanvasGame, drawHeader, createParticles, herniPaleta, withAlpha, getSong,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createRytmoskok, JUMP_H, LIVES, SPIKE_H, TICKS_PER_BEAT, type Judge } from '@vevit-games/rules/rytmoskok';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 405;
const PX = 160;
const PLAYER_X = 170;
const GROUND = 320;

export const keymap: Partial<Keymap> = { a: ['Space', 'ArrowUp', 'KeyW'] };
export const controlHints = [
  { action: 'a', label: 'Skok (na dobu!)', keys: 'mezerník / ťuk' },
];

export const touchControls: TouchControls = {
  right: [
    { action: 'a', label: 'Skok', icon: '⤒', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'kamkoli do hry = skok' },
];

const JUDGE_TEXT: Record<Judge, [string, string]> = { perfektne: ['Perfektně!', '#F0ABFC'], dobre: ['Dobře', '#93C5FD'], mimo: ['Mimo rytmus', '#94A3B8'] };

type Game = ReturnType<typeof createRytmoskok>;

function drawScene(c: CanvasRenderingContext2D, g: Game, t: number, pulse: number): void {
  const b = g.beatNow();
  c.fillStyle = '#12051F';
  c.fillRect(0, 0, W, H);
  // Ekvalizér v pozadí pulzuje do rytmu.
  for (let i = 0; i < 24; i++) {
    const h = (0.25 + 0.75 * Math.abs(Math.sin(i * 1.7 + Math.floor(b) * 0.9))) * (40 + pulse * 70);
    c.fillStyle = withAlpha(i % 2 ? '#7C3AED' : '#DB2777', 0.18 + pulse * 0.15);
    c.fillRect(i * 30 + 3, GROUND - 20 - h, 24, h);
  }
  // Země s dírami.
  const holes = g.state.obstacles.filter((o) => o.kind === 2).map((o) => PLAYER_X + (o.beat - b) * PX);
  c.fillStyle = '#2E1065';
  c.fillRect(0, GROUND, W, H - GROUND);
  for (const x of holes) { c.fillStyle = '#12051F'; c.fillRect(x - 0.2 * PX, GROUND, 0.4 * PX, H - GROUND); }
  c.strokeStyle = '#A855F7';
  c.lineWidth = 3;
  c.beginPath();
  let x0 = 0;
  for (const x of [...holes].sort((a, z) => a - z)) { c.moveTo(x0, GROUND); c.lineTo(x - 0.2 * PX, GROUND); x0 = x + 0.2 * PX; }
  c.moveTo(x0, GROUND); c.lineTo(W, GROUND);
  c.stroke();
  // Značky dob.
  for (let k = Math.floor(b - 2); k < b + 6; k++) {
    const x = PLAYER_X + (k - b) * PX;
    const near = Math.max(0, 1 - Math.abs(k - b) * 3);
    c.fillStyle = withAlpha('#F0ABFC', 0.25 + near * 0.6);
    c.fillRect(x - 2, GROUND + 4, 4, 14 + near * 8);
  }
  for (const o of g.state.obstacles) {
    const x = PLAYER_X + (o.beat - b) * PX;
    if (x < -40 || x > W + 40) continue;
    if (o.kind === 1) {
      c.fillStyle = '#F472B6';
      c.shadowColor = '#F472B6'; c.shadowBlur = 12;
      c.beginPath(); c.moveTo(x - 16, GROUND); c.lineTo(x, GROUND - SPIKE_H); c.lineTo(x + 16, GROUND); c.fill();
      c.shadowBlur = 0;
    } else if (o.kind === 3 && !o.done) {
      c.fillStyle = herniPaleta.zluta;
      c.font = '700 26px system-ui';
      c.textAlign = 'center';
      c.fillText('♪', x, GROUND - 82 + Math.sin(t * 6) * 3);
    }
  }
  // Hráč: kulatý skokan.
  const y = GROUND - 14 - g.state.height;
  const squash = g.state.height === 0 ? 1 + pulse * 0.12 : 1;
  const blink = g.state.invulnerable > 0 && Math.floor(t * 12) % 2 === 0;
  if (!blink) {
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.beginPath(); c.ellipse(PLAYER_X, GROUND + 2, 14 * (1 - g.state.height / (JUMP_H * 2)), 4, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#22D3EE';
    c.shadowColor = '#22D3EE'; c.shadowBlur = 14;
    c.beginPath(); c.ellipse(PLAYER_X, y + (squash - 1) * 8, 14 * squash, 14 / squash, 0, 0, Math.PI * 2); c.fill();
    c.shadowBlur = 0;
    c.fillStyle = '#0C4A6E';
    c.beginPath(); c.arc(PLAYER_X + 4, y - 3, 2.5, 0, Math.PI * 2); c.arc(PLAYER_X + 10, y - 3, 2.5, 0, Math.PI * 2); c.fill();
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  let musicPending = true;
  const inner = mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    const g = createRytmoskok(ctx.seed);
    const fx = createParticles(ctx.rng.fork('fx'), 300);
    let pulse = 0;
    let ended = 0;
    return {
      update() {
        fx.update();
        pulse *= 0.88;
        if (api.isFinished()) return;
        if (ended > 0) { if (--ended === 0) { const s = g.state; api.finish({ win: false, score: s.score, stats: { kombo: s.best, perfektne: s.perfect } }); } return; }
        const input = ctx.input;
        const jump = input.pressed('a') || input.pointer.pressed;
        for (const ev of g.step(jump)) {
          if (ev.type === 'doba') {
            pulse = 1;
            // Skladba začíná na dobu — po startu i po pauze naskočí přesně do rytmu.
            if (musicPending && ev.beat % 4 === 0) { ctx.audio.playMusic(getSong('rytmus'), true); musicPending = false; }
            if (ev.beat >= 4 && ev.beat < 8) api.juice.float(W / 2, 120, ev.beat === 7 ? 'Teď!' : String(7 - ev.beat), '#F0ABFC', 40);
          }
          if (ev.type === 'skok') {
            const [text, color] = JUDGE_TEXT[ev.judge];
            api.juice.float(PLAYER_X + 40, GROUND - 130, text, color, ev.judge === 'perfektne' ? 22 : 16);
            ctx.audio.play('move', ev.judge === 'perfektne' ? 1.5 : 1.1);
            if (ev.judge === 'perfektne') fx.emit({ x: PLAYER_X, y: GROUND, count: 10, color: '#F0ABFC', speed: 2.5, life: 20 });
          }
          if (ev.type === 'nota') { ctx.audio.play('pickup'); api.juice.float(PLAYER_X, GROUND - 120, '+50', herniPaleta.zluta, 16); }
          if (ev.type === 'naraz') { ctx.audio.play('hit'); api.juice.shake(8, 0.3); api.juice.flash('#F472B6', 0.2); fx.emit({ x: PLAYER_X, y: GROUND - 14, count: 24, color: '#22D3EE', speed: 3, life: 30 }); }
          if (ev.type === 'konec') { ctx.audio.stopMusic(300); ctx.audio.play('lose'); ended = 60; }
        }
        api.score(g.state.score);
      },
      draw(c, t) {
        drawScene(c, g, t, pulse);
        fx.render(c);
        const s = g.state;
        drawHeader(c, W, `${s.score}  ·  kombo ${s.combo}`, '❤'.repeat(Math.max(0, s.lives)) + '♡'.repeat(LIVES - Math.max(0, s.lives)), ctx.theme);
        if (s.combo >= 8) {
          c.fillStyle = withAlpha('#F0ABFC', 0.8);
          c.font = '800 16px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(`×${1 + Math.floor(s.combo / 8)}`, W / 2, 34);
        }
        if (g.beatNow() < 4) {
          c.fillStyle = '#E9D5FF';
          c.font = '600 15px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Skákej na svítící značky — přesně do rytmu.', W / 2, H - 30);
        }
      },
    };
  });
  return {
    ...inner,
    pause() { inner.pause(); ctx.audio.stopMusic(150); musicPending = true; },
    resume() { inner.resume(); },
    destroy() { ctx.audio.stopMusic(0); inner.destroy(); },
  };
}

let attract: { g: Game; next: number } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.g.state.over || attract.g.state.tick > 3000) attract = { g: createRytmoskok('ukazka'), next: 0 };
  const g = attract.g;
  const soon = g.state.obstacles.some((o) => o.kind !== 3 && Math.round((o.beat - 0.5) * TICKS_PER_BEAT) === g.state.tick + 1);
  g.step(soon);
  c.save();
  c.scale(canvas.width / W, canvas.height / H);
  drawScene(c, g, t, Math.max(0, 1 - (g.beatNow() % 1) * 4));
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, music: false, touchControls, touchHints };
