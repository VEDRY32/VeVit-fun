/**
 * Buchtárna — klikej na buchtu, kupuj pomocníky. Postup se ukládá do
 * prohlížeče každých pár sekund a při odchodu ze hry.
 */

import {
  mountCanvasGame, drawHeader, createParticles, createMotion, herniPaleta, hitRect, withAlpha, block, well, glow,
  type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { manifest } from './manifest.js';
import { drawBun, drawHelper, drawKitchen, drawPlate, drawSteam } from './render.js';

export { manifest };

const W = 760;
const H = 540;
const BUN_X = 200;
const BUN_Y = 290;

export const keymap: Partial<Keymap> = { a: ['Space', 'Enter'] };
export const controlHints = [
  { action: 'pointer', label: 'Péct / koupit', keys: 'klik' },
  { action: 'a', label: 'Péct', keys: 'mezerník' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukej', label: 'na buchtu a na pomocníky' },
];

interface Building { id: string; name: string; desc: string; base: number; rate: number }
const BUILDINGS: Building[] = [
  { id: 'babicka', name: 'Babička', desc: 'peče pomalu, ale s láskou', base: 15, rate: 0.3 },
  { id: 'trouba', name: 'Trouba', desc: 'plech za plechem', base: 120, rate: 2 },
  { id: 'pekarna', name: 'Pekárna', desc: 'celá ulice voní', base: 1100, rate: 12 },
  { id: 'mlyn', name: 'Mlýn', desc: 'vlastní mouka', base: 12000, rate: 60 },
  { id: 'tovarna', name: 'Továrna', desc: 'pás plný buchet', base: 130000, rate: 350 },
  { id: 'raketa', name: 'Raketa', desc: 'buchty z oběžné dráhy', base: 1400000, rate: 2000 },
];
const CLICK_BASE = 25;

interface Save { buns: number; total: number; clickLevel: number; owned: Record<string, number>; ticks: number }

export function formatBuns(n: number): string {
  if (n < 1000) return Math.floor(n).toString();
  const units: [number, string][] = [[1e12, 'bil.'], [1e9, 'mld.'], [1e6, 'mil.'], [1e3, 'tis.']];
  for (const [v, u] of units) if (n >= v) return `${(n / v).toFixed(n / v < 10 ? 2 : 1).replace('.', ',')} ${u}`;
  return String(Math.floor(n));
}

const costOf = (b: Building, owned: number): number => Math.ceil(b.base * 1.15 ** owned);
const clickCost = (level: number): number => Math.ceil(CLICK_BASE * 3.2 ** level);
const perClick = (level: number): number => 2 ** level;

/** Milníky: 10, 25, 50 a 100 kusů jednoho pomocníka vždy zdvojnásobí jeho výkon. */
const MILESTONES = [10, 25, 50, 100];
export const boost = (owned: number): number => 2 ** MILESTONES.filter((m) => owned >= m).length;
const nextMilestone = (owned: number): number | null => MILESTONES.find((m) => owned < m) ?? null;

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const loaded = ctx.storage.loadGame<Save>();
  const save: Save = loaded && typeof loaded.buns === 'number' ? { ...{ buns: 0, total: 0, clickLevel: 0, owned: {}, ticks: 0 }, ...loaded } : { buns: 0, total: 0, clickLevel: 0, owned: {}, ticks: 0 };
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    const rng = ctx.rng;
    const fx = createParticles(rng.fork('fx'), 300);
    let squish = 0;
    /** Rozpálená trouba: rychlé klikání ji hřeje až na trojnásobek. */
    let heat = 0;
    const heatFactor = (): number => 1 + Math.floor(heat * 2.01);
    const motion = createMotion(ctx.theme.reducedMotion);
    const rain: { x: number; y: number; v: number; r: number; spin: number }[] = [];
    let golden: { x: number; y: number; life: number } | null = null;
    let frenzy = 0;
    let goldenTimer = rng.int(60 * 40, 60 * 90);
    const rate = (): number => BUILDINGS.reduce((s, b) => s + b.rate * (save.owned[b.id] ?? 0) * boost(save.owned[b.id] ?? 0), 0) * (frenzy > 0 ? 7 : 1);
    const earn = (n: number): void => { save.buns += n; save.total += n; };
    const persist = (): void => { ctx.storage.saveGame(save); };
    const rows = (): { b: Building; y: number }[] => BUILDINGS.map((b, k) => ({ b, y: 110 + k * 66 }));
    const RX = 400, RW = 340;
    const bake = (): void => {
      const n = perClick(save.clickLevel) * (frenzy > 0 ? 7 : 1) * heatFactor();
      heat = Math.min(1, heat + 0.045);
      earn(n);
      if (rain.length < 26) rain.push({ x: rng.range(20, 380), y: -20, v: rng.range(1.5, 3), r: rng.range(7, 13), spin: rng.range(-0.04, 0.04) });
      squish = 8;
      ctx.audio.play('pickup', 0.9 + rng.next() * 0.3);
      api.juice.float(BUN_X + rng.range(-40, 40), BUN_Y - 90, `+${formatBuns(n)}`, '#FDE68A', 18);
      fx.emit({ x: BUN_X, y: BUN_Y - 20, count: 5, color: '#FCD9A0', speed: 3.4, life: 34, size: 6, gravity: 0.15, shape: 'ulomek' });
    };

    return {
      update() {
        const input = ctx.input;
        fx.update();
        save.ticks++;
        earn(rate() / 60);
        if (squish > 0) squish--;
        heat = Math.max(0, heat - 0.0035);
        for (const q of rain) { q.v += 0.03; q.y += q.v; }
        for (let k = rain.length - 1; k >= 0; k--) if (rain[k]!.y > H + 20) rain.splice(k, 1);
        if (frenzy > 0) frenzy--;
        if (--goldenTimer <= 0) { golden = { x: rng.range(60, 340), y: rng.range(110, 470), life: 60 * 8 }; goldenTimer = rng.int(60 * 60, 60 * 150); }
        if (golden && --golden.life <= 0) golden = null;
        if (save.ticks % 300 === 0) persist();
        api.score(Math.floor(save.total));
        if (input.pressed('a')) bake();
        const p = input.pointer;
        if (p.pressed && golden && Math.hypot(p.x - golden.x, p.y - golden.y) < 30) {
          golden = null;
          frenzy = 60 * 12;
          ctx.audio.play('levelUp');
          api.juice.flash('#FDE68A', 0.3);
          api.juice.float(BUN_X, 140, 'Zlatá buchta! ×7', herniPaleta.zluta, 28);
          return;
        }
        if (p.pressed && Math.hypot(p.x - BUN_X, (p.y - BUN_Y) / 0.78) < 120) bake();
        if (!p.released) return;
        if (hitRect(p, RX, 50, RW, 52)) {
          const cost = clickCost(save.clickLevel);
          if (save.buns >= cost) { save.buns -= cost; save.clickLevel++; motion.play('valecek', 0.4); ctx.audio.play('coin'); persist(); } else ctx.audio.play('error');
          return;
        }
        for (const { b, y } of rows()) {
          if (!hitRect(p, RX, y, RW, 58)) continue;
          const cost = costOf(b, save.owned[b.id] ?? 0);
          if (save.buns >= cost) { save.buns -= cost; 
            const n = (save.owned[b.id] ?? 0) + 1;
            save.owned[b.id] = n;
            motion.play(b.id, 0.4);
            fx.emit({ x: RX + 34, y: y + 28, count: 14, color: herniPaleta.zluta, speed: 2.6, life: 26, size: 4, gravity: 0.05, shape: 'jiskra', glow: true });
            if (MILESTONES.includes(n)) { ctx.audio.play('levelUp'); api.juice.float(RX + RW / 2, y + 20, `${b.name} ${n}×: výkon dvojnásobný`, herniPaleta.zelena, 18); } else ctx.audio.play('coin');
            persist();
          }
          else ctx.audio.play('error');
        }
      },
      draw(c, t, { dt }) {
        motion.tick(dt);
        const time = ctx.theme.reducedMotion ? 0 : t;
        drawKitchen(c, W, H, time, heat);
        // Drobné buchty padají za scénou.
        c.save();
        c.globalAlpha = 0.55;
        for (const q of rain) { c.save(); c.translate(q.x, q.y); c.rotate(q.y * q.spin); drawBun(c, 0, 0, q.r); c.restore(); }
        c.restore();
        if (frenzy > 0) { c.fillStyle = withAlpha('#FDE047', 0.09 + Math.sin(time * 8) * 0.04); c.fillRect(0, 0, W, H); }
        c.textAlign = 'center';
        c.fillStyle = 'rgba(40,14,2,0.55)';
        c.beginPath(); c.roundRect(BUN_X - 150, 58, 300, 82, 16); c.fill();
        c.fillStyle = '#FDE68A';
        c.font = '800 38px Inter, system-ui, sans-serif';
        c.fillText(formatBuns(save.buns), BUN_X, 100);
        c.font = '600 14px Inter, system-ui, sans-serif';
        c.fillStyle = '#FED7AA';
        c.fillText(`buchet · ${formatBuns(rate())} za sekundu${frenzy > 0 ? ' · ×7' : ''}`, BUN_X, 126);
        // Pomocníci stojí za buchtou v oblouku a pohupují se.
        const kinds = BUILDINGS.filter((b) => (save.owned[b.id] ?? 0) > 0);
        kinds.forEach((b, k) => {
          const a = Math.PI * (1.08 + (kinds.length > 1 ? k / (kinds.length - 1) : 0.5) * 0.84);
          drawHelper(c, b.id, BUN_X + Math.cos(a) * 158, BUN_Y + 20 + Math.sin(a) * 104 + Math.sin(time * 2 + k) * 3, 42, time + k);
        });
        const s = squish / 8;
        drawPlate(c, BUN_X, BUN_Y + 74, 118);
        if (heat > 0.05) glow(c, BUN_X, BUN_Y, 170, '#FB923C', heat * 0.7);
        drawBun(c, BUN_X, BUN_Y + 8 + Math.sin(time * 2), 112, s * Math.cos((1 - s) * 5));
        drawSteam(c, BUN_X, BUN_Y - 78, time);
        // Teploměr trouby.
        well(c, BUN_X - 110, H - 52, 220, 14, '#2A1208', 7);
        c.fillStyle = heat > 0.98 ? herniPaleta.cervena : heat >= 0.5 ? herniPaleta.oranzova : herniPaleta.zluta;
        c.beginPath(); c.roundRect(BUN_X - 108, H - 50, Math.max(10, 216 * heat), 10, 5); c.fill();
        c.fillStyle = '#FED7AA';
        c.font = '600 12px Inter, system-ui, sans-serif';
        c.fillText(heatFactor() > 1 ? `Rozpálená trouba: klik ×${heatFactor()}` : 'Klikej rychle a rozpal troubu', BUN_X, H - 20);
        if (golden) {
          const gy = golden.y + Math.sin(time * 4) * 5;
          c.save();
          c.globalAlpha = Math.min(1, golden.life / 60);
          glow(c, golden.x, gy, 62 + Math.sin(time * 6) * 6, '#FDE047', 1);
          drawBun(c, golden.x, gy, 26, 0, true);
          c.restore();
        }
        fx.render(c);
        // Obchod.
        const card = (key: string, y: number, h: number, can: boolean): void => {
          const pop = motion.running(key) ? Math.sin(Math.PI * motion.t(key)) * 4 : 0;
          block(c, RX - pop, y - pop / 2, RW + pop * 2, h - 4, can ? '#8A5428' : '#3B2013', { radius: 11, depth: 4, gloss: can ? 0.16 : 0.05 });
        };
        const cc = clickCost(save.clickLevel);
        const canClick = save.buns >= cc;
        card('valecek', 50, 52, canClick);
        c.save(); c.translate(RX + 32, 74); c.rotate(-0.6 + (motion.running('valecek') ? motion.t('valecek') * Math.PI * 2 : 0));
        block(c, -13, -5, 26, 10, '#D9A066', { radius: 4, shadow: false }); block(c, -20, -2.5, 7, 5, '#A5662F', { radius: 2, shadow: false }); block(c, 13, -2.5, 7, 5, '#A5662F', { radius: 2, shadow: false });
        c.restore();
        c.textAlign = 'left';
        c.fillStyle = canClick ? '#FEF3C7' : '#C4B5A5';
        c.font = '700 15px Inter, system-ui, sans-serif';
        c.fillText(`Váleček ${save.clickLevel + 1}: ×2 za klik`, RX + 62, 71);
        c.font = '500 13px Inter, system-ui, sans-serif';
        c.fillText(`teď ${formatBuns(perClick(save.clickLevel))} za klik · cena ${formatBuns(cc)}`, RX + 62, 90);
        for (const { b, y } of rows()) {
          const n = save.owned[b.id] ?? 0;
          const cost = costOf(b, n);
          const can = save.buns >= cost;
          const visible = save.total >= b.base * 0.4 || n > 0;
          card(b.id, y, 58, can);
          well(c, RX + 8, y + 5, 46, 44, '#24110A', 9);
          if (visible) drawHelper(c, b.id, RX + 31, y + 27, 38, n > 0 ? time : 0);
          else { c.fillStyle = 'rgba(255,255,255,0.35)'; c.font = '800 24px Inter, system-ui, sans-serif'; c.textAlign = 'center'; c.fillText('?', RX + 31, y + 36); c.textAlign = 'left'; }
          c.fillStyle = can ? '#FEF3C7' : '#C4B5A5';
          c.font = '700 15px Inter, system-ui, sans-serif';
          c.fillText(visible ? `${b.name}${boost(n) > 1 ? ` ×${boost(n)}` : ''}` : '???', RX + 64, y + 21);
          c.font = '500 12px Inter, system-ui, sans-serif';
          c.fillStyle = withAlpha(can ? '#FEF3C7' : '#C4B5A5', 0.85);
          c.fillText(visible ? `${b.desc} · +${b.rate < 1 ? String(b.rate * boost(n)).replace('.', ',') : formatBuns(b.rate * boost(n))}/s` : 'zatím tajné', RX + 64, y + 38);
          // Postup k dalšímu zdvojnásobení.
          const goal = nextMilestone(n);
          if (visible && goal) {
            const from = MILESTONES.filter((m) => m <= n).pop() ?? 0;
            c.fillStyle = 'rgba(0,0,0,0.35)'; c.beginPath(); c.roundRect(RX + 64, y + 44, 150, 4, 2); c.fill();
            c.fillStyle = herniPaleta.zelena; c.beginPath(); c.roundRect(RX + 64, y + 44, Math.max(3, 150 * ((n - from) / (goal - from))), 4, 2); c.fill();
          }
          c.textAlign = 'right';
          c.font = '800 20px Inter, system-ui, sans-serif';
          c.fillStyle = '#FDE68A';
          c.fillText(String(n), RX + RW - 14, y + 24);
          c.font = '600 12px Inter, system-ui, sans-serif';
          c.fillStyle = can ? '#BBF7D0' : '#C4B5A5';
          c.fillText(formatBuns(cost), RX + RW - 14, y + 43);
          c.textAlign = 'left';
        }
        drawHeader(c, W, 'Buchtárna', `Celkem upečeno ${formatBuns(save.total)}`, ctx.theme);
      },
      destroy() { persist(); },
    };
  });
}

export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  c.save();
  c.scale(canvas.width / W, canvas.height / H);
  c.translate(W / 2 - BUN_X, 0);
  c.save(); c.translate(BUN_X - W / 2, 0); drawKitchen(c, W, H, t, 0.5); c.restore();
  for (let k = 0; k < 9; k++) { const y = (t * (60 + k * 9) + k * 97) % (H + 60) - 30; c.save(); c.globalAlpha = 0.6; c.translate(BUN_X - W / 2 + 40 + k * 85, y); c.rotate(t + k); drawBun(c, 0, 0, 12 + (k % 3) * 4); c.restore(); }
  drawPlate(c, BUN_X, BUN_Y + 98, 150);
  const push = Math.max(0, Math.sin(t * 5));
  drawBun(c, BUN_X, BUN_Y + 10, 150, push * 0.7);
  drawSteam(c, BUN_X, BUN_Y - 100, t);
  ['babicka', 'trouba', 'mlyn', 'raketa'].forEach((id, k) => drawHelper(c, id, BUN_X + (k < 2 ? -1 : 1) * (225 + (k % 2) * 85), 340 + (k % 2) * 50, 92, t + k));
  c.fillStyle = '#FDE68A';
  c.font = '800 54px Inter, system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(formatBuns(Math.floor(t * 137) % 1e6), BUN_X, 92);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints };
