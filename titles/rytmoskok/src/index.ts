/**
 * Rytmoskok — mezerník / šipka nahoru / ťuknutí = skok. Skákej na dobu
 * (svítící značky na zemi), překážka je vždy v půlce mezi nimi.
 * Hudbu si hra pouští sama, aby seděla na doby i po pauze. Při každém
 * spuštění přijde na řadu další skladba.
 */

import {
  mountCanvasGame, drawHeader, createParticles, herniPaleta, withAlpha, getSong, renderSong,
  type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createRytmoskok, JUMP_H, LIVES, TICKS_PER_BEAT, type Judge } from '@vevit-games/rules/rytmoskok';
import { SKLADBY, beatsToSeconds, needsSync } from './hudba.js';
import { manifest } from './manifest.js';
import { drawScene, drawTiming, GROUND, H, PLAYER_X, PX, W, type Look } from './render.js';

export { manifest };

export const keymap: Partial<Keymap> = { a: ['Space', 'ArrowUp', 'KeyW'], left: ['ArrowLeft'], right: ['ArrowRight'] };
export const controlHints = [
  { action: 'a', label: 'Skok (na dobu!)', keys: 'mezerník / ťuk' },
  { action: 'left', label: 'Zpoždění zvuku', keys: '← →' },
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

/** O kolik kroků nejvýš jde posunout hodnocení (jeden krok je 1/60 s). */
const MAX_DELAY = 15;
const heightAt = (b: number, start: number): number => { const u = b - start; return u >= 0 && u < 1 ? 4 * JUMP_H * u * (1 - u) : 0; };

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const track = SKLADBY[ctx.storage.get('skladba', 0) % SKLADBY.length]!;
  ctx.storage.set('skladba', (SKLADBY.indexOf(track) + 1) % SKLADBY.length);
  // Bez sítě se nahrávka nestáhne; pak zahraje skladba, kterou si hra složí sama.
  let fallback = false;
  void ctx.audio.loadTrack(track.url).then((ok) => { if (!ok) { renderSong(getSong('rytmus')); fallback = true; } });
  const inner = mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    const g = createRytmoskok(ctx.seed, Math.max(-MAX_DELAY, Math.min(MAX_DELAY, ctx.storage.get('zpozdeni', 0))));
    const look: Look = { trail: [], spin: 0, combo: 0, calm: ctx.theme.reducedMotion };
    let offs: number[] = [];
    let grounded = true;
    let shown = 0;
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
        // Kdo hraje přes bezdrátová sluchátka, slyší dobu později; hodnocení si posune šipkami.
        const nudge = (input.pressed('right') ? 1 : 0) - (input.pressed('left') ? 1 : 0);
        if (nudge) {
          g.state.delay = Math.max(-MAX_DELAY, Math.min(MAX_DELAY, g.state.delay + nudge));
          ctx.storage.set('zpozdeni', g.state.delay);
          ctx.audio.play('tick');
          shown = 150;
        }
        if (shown > 0) shown--;
        const jump = input.pressed('a') || input.pointer.pressed;
        for (const ev of g.step(jump)) {
          if (ev.type === 'doba') {
            pulse = 1;
            // Zvuk naskočí, až ho prohlížeč povolí a nahrávka je stažená, a vždycky na místě,
            // které odpovídá době ve hře. Když se počítač zasekne, hudba se s hrou srovná.
            if (fallback) { if (ev.beat % 4 === 0 && ctx.audio.unlocked && ctx.audio.musicPosition() === null) ctx.audio.playMusic(getSong('rytmus'), true); }
            else if (needsSync(ctx.audio.musicPosition(), g.beatNow())) ctx.audio.playTrack(track.url, { offset: beatsToSeconds(g.beatNow()), loopSeconds: beatsToSeconds(track.bars * 4) });
            if (ev.beat >= 4 && ev.beat < 8) api.juice.float(W / 2, 120, ev.beat === 7 ? 'Teď!' : String(7 - ev.beat), '#F0ABFC', 40);
          }
          if (ev.type === 'skok') {
            const [text, color] = JUDGE_TEXT[ev.judge];
            api.juice.float(PLAYER_X + 40, GROUND - 130, text, color, ev.judge === 'perfektne' ? 22 : 16);
            ctx.audio.play('jump', ev.judge === 'perfektne' ? 1.4 : 1);
            offs = [...offs, ev.off].slice(-8);
            fx.emit({ x: PLAYER_X, y: GROUND, count: ev.judge === 'perfektne' ? 22 : 8, color: ev.judge === 'perfektne' ? '#F0ABFC' : '#93C5FD', speed: ev.judge === 'perfektne' ? 3.6 : 2, life: 26, size: 5, gravity: 0.12, angle: -Math.PI / 2, spread: 2.6, shape: 'jiskra', glow: true });
          }
          if (ev.type === 'nota') { ctx.audio.play('coin'); fx.emit({ x: PLAYER_X, y: GROUND - 88, count: 14, color: herniPaleta.zluta, speed: 2.8, life: 26, size: 5, shape: 'jiskra', glow: true }); api.juice.float(PLAYER_X, GROUND - 120, '+50', herniPaleta.zluta, 16); }
          if (ev.type === 'naraz') { ctx.audio.play('hit'); api.juice.shake(8, 0.3); api.juice.flash('#F472B6', 0.2); fx.emit({ x: PLAYER_X, y: GROUND - 14, count: 24, color: '#22D3EE', speed: 3, life: 30 }); }
          if (ev.type === 'konec') { ctx.audio.stopMusic(300); ctx.audio.play('lose'); ended = 60; }
        }
        const s = g.state;
        const air = s.height > 0;
        if (!air && !grounded) fx.emit({ x: PLAYER_X, y: GROUND, count: 7, color: '#C4B5FD', speed: 1.5, life: 18, size: 6, gravity: 0, shape: 'kruh' });
        grounded = !air;
        look.spin = air ? (g.beatNow() - s.jumpStart) * Math.PI / 2 : 0;
        look.combo = s.combo;
        look.trail = [...look.trail, { x: g.beatNow() * PX, y: s.height }].slice(ctx.theme.lowQuality ? -5 : -14);
        api.score(s.score);
      },
      draw(c, t, { alpha }) {
        const b = Math.max(0, g.beatNow() + (api.isFinished() || ended > 0 ? 0 : (alpha - 1) / TICKS_PER_BEAT));
        drawScene(c, g, b, g.state.over ? g.state.height : heightAt(b, g.state.jumpStart), t, pulse, look);
        fx.render(c, alpha);
        if (offs.length) drawTiming(c, offs);
        const s = g.state;
        drawHeader(c, W, `${s.score}  ·  kombo ${s.combo}`, '❤'.repeat(Math.max(0, s.lives)) + '♡'.repeat(LIVES - Math.max(0, s.lives)), ctx.theme);
        if (s.combo >= 8) {
          c.fillStyle = withAlpha('#F0ABFC', 0.8);
          c.font = '800 16px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(`×${1 + Math.floor(s.combo / 8)}`, W / 2, 34);
        }
        if (shown > 0) {
          c.fillStyle = '#F5D0FE';
          c.font = '700 16px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(`Zpoždění zvuku ${Math.round((s.delay * 1000) / 60)} ms`, W / 2, 74);
        }
        if (g.beatNow() < 4) {
          c.fillStyle = '#E9D5FF';
          c.font = '600 15px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Skákej na svítící značky — přesně do rytmu.', W / 2, H - 34);
        } else if (g.beatNow() < 12 && !fallback) {
          c.fillStyle = withAlpha('#E9D5FF', 0.8);
          c.font = '600 13px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(`♪ ${track.name} · ${track.author}`, W / 2, H - 38);
        }
      },
    };
  });
  return {
    ...inner,
    pause() { inner.pause(); ctx.audio.stopMusic(150); },
    resume() { inner.resume(); },
    destroy() { ctx.audio.stopMusic(0); inner.destroy(); },
  };
}

let attract: { g: Game; trail: Look['trail'] } | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.g.state.over || attract.g.state.tick > 3000) attract = { g: createRytmoskok('ukazka'), trail: [] };
  const g = attract.g;
  const soon = g.state.obstacles.some((o) => o.kind !== 3 && Math.round((o.beat - 0.5) * TICKS_PER_BEAT) === g.state.tick + 1);
  g.step(soon);
  c.save();
  const scale = Math.max(canvas.width / W, canvas.height / H);
  c.scale(scale, scale);
  c.translate(0, canvas.height / scale - H);
  attract.trail = [...attract.trail, { x: g.beatNow() * PX, y: g.state.height }].slice(-14);
  drawScene(c, g, g.beatNow(), g.state.height, t, Math.max(0, 1 - (g.beatNow() % 1) * 4), { trail: attract.trail, spin: g.state.height ? (g.beatNow() - g.state.jumpStart) * Math.PI / 2 : 0, combo: 0, calm: false });
  c.restore();
}

export const hintAnchor = 'vpravo-nahore' as const;

/** Portál čte přímo exporty modulu; bez tohohle by přes hru pustil skladbu kategorie. */
export const music = false;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, music, touchControls, touchHints, hintAnchor };
