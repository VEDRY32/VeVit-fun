/**
 * Buchtárna — klikej na buchtu, kupuj pomocníky. Postup se ukládá do
 * prohlížeče každých pár sekund a při odchodu ze hry.
 */

import {
  mountCanvasGame, drawHeader, createParticles, herniPaleta, hitRect, withAlpha,
  type GameContext, type GameInstance, type GameModule, type Keymap,
} from '@vevit-games/engine';
import { manifest } from './manifest.js';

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

interface Building { id: string; name: string; desc: string; base: number; rate: number; icon: string }
const BUILDINGS: Building[] = [
  { id: 'babicka', name: 'Babička', desc: 'peče pomalu, ale s láskou', base: 15, rate: 0.3, icon: '👵' },
  { id: 'trouba', name: 'Trouba', desc: 'plech za plechem', base: 120, rate: 2, icon: '🔥' },
  { id: 'pekarna', name: 'Pekárna', desc: 'celá ulice voní', base: 1100, rate: 12, icon: '🏠' },
  { id: 'mlyn', name: 'Mlýn', desc: 'vlastní mouka', base: 12000, rate: 60, icon: '🌾' },
  { id: 'tovarna', name: 'Továrna', desc: 'pás plný buchet', base: 130000, rate: 350, icon: '🏭' },
  { id: 'raketa', name: 'Raketa', desc: 'buchty z oběžné dráhy', base: 1400000, rate: 2000, icon: '🚀' },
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

function drawBun(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath(); c.ellipse(x + 6, y + r * 0.75, r * 0.95, r * 0.25, 0, 0, Math.PI * 2); c.fill();
  const g = c.createRadialGradient(x - r * 0.3, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, '#FCD9A0');
  g.addColorStop(0.6, '#E2A35A');
  g.addColorStop(1, '#A8642A');
  c.fillStyle = g;
  c.beginPath(); c.ellipse(x, y, r, r * 0.78, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)';
  for (let k = 0; k < 14; k++) { const a = k * 2.4, d = (k % 4) * r * 0.16 + r * 0.1; c.beginPath(); c.ellipse(x + Math.cos(a) * d, y - r * 0.15 + Math.sin(a) * d * 0.6, 4, 2, a, 0, Math.PI * 2); c.fill(); }
  c.strokeStyle = 'rgba(120,53,15,0.5)';
  c.lineWidth = 2;
  c.beginPath(); c.moveTo(x - r * 0.5, y + r * 0.05); c.quadraticCurveTo(x, y + r * 0.2, x + r * 0.5, y + r * 0.05); c.stroke();
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  const loaded = ctx.storage.loadGame<Save>();
  const save: Save = loaded && typeof loaded.buns === 'number' ? { ...{ buns: 0, total: 0, clickLevel: 0, owned: {}, ticks: 0 }, ...loaded } : { buns: 0, total: 0, clickLevel: 0, owned: {}, ticks: 0 };
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    const rng = ctx.rng;
    const fx = createParticles(rng.fork('fx'), 300);
    let squish = 0;
    let golden: { x: number; y: number; life: number } | null = null;
    let frenzy = 0;
    let goldenTimer = rng.int(60 * 40, 60 * 90);
    const rate = (): number => BUILDINGS.reduce((s, b) => s + b.rate * (save.owned[b.id] ?? 0), 0) * (frenzy > 0 ? 7 : 1);
    const earn = (n: number): void => { save.buns += n; save.total += n; };
    const persist = (): void => { ctx.storage.saveGame(save); };
    const rows = (): { b: Building; y: number }[] => BUILDINGS.map((b, k) => ({ b, y: 110 + k * 66 }));
    const RX = 400, RW = 340;
    const bake = (): void => {
      const n = perClick(save.clickLevel) * (frenzy > 0 ? 7 : 1);
      earn(n);
      squish = 8;
      ctx.audio.play('pickup', 0.9 + rng.next() * 0.3);
      api.juice.float(BUN_X + rng.range(-40, 40), BUN_Y - 90, `+${formatBuns(n)}`, '#FDE68A', 18);
      fx.emit({ x: BUN_X, y: BUN_Y - 20, count: 5, color: '#FCD9A0', speed: 3, life: 30, gravity: 0.15 });
    };

    return {
      update() {
        const input = ctx.input;
        fx.update();
        save.ticks++;
        earn(rate() / 60);
        if (squish > 0) squish--;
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
          if (save.buns >= cost) { save.buns -= cost; save.clickLevel++; ctx.audio.play('clear'); persist(); } else ctx.audio.play('error');
          return;
        }
        for (const { b, y } of rows()) {
          if (!hitRect(p, RX, y, RW, 58)) continue;
          const cost = costOf(b, save.owned[b.id] ?? 0);
          if (save.buns >= cost) { save.buns -= cost; save.owned[b.id] = (save.owned[b.id] ?? 0) + 1; ctx.audio.play('clear'); persist(); }
          else ctx.audio.play('error');
        }
      },
      draw(c, t) {
        const bg = c.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#451A03');
        bg.addColorStop(1, '#1C0A02');
        c.fillStyle = bg;
        c.fillRect(0, 0, W, H);
        if (frenzy > 0) { c.fillStyle = `rgba(253,224,71,${0.08 + Math.sin(t * 8) * 0.04})`; c.fillRect(0, 0, W, H); }
        c.fillStyle = '#FDE68A';
        c.font = '800 34px Inter, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(formatBuns(save.buns), BUN_X, 104);
        c.font = '500 14px Inter, system-ui, sans-serif';
        c.fillStyle = '#FED7AA';
        c.fillText(`buchet · ${formatBuns(rate())} za sekundu`, BUN_X, 128);
        const s = 1 - squish * 0.012 + Math.sin(t * 2) * 0.01;
        drawBun(c, BUN_X, BUN_Y, 110 * s);
        // Pomocníci kolem buchty.
        const owned = BUILDINGS.reduce((n, b) => n + Math.min(8, save.owned[b.id] ?? 0), 0);
        for (let k = 0; k < Math.min(24, owned); k++) {
          const a = (k / Math.min(24, owned)) * Math.PI * 2 + t * 0.3;
          c.font = '18px system-ui';
          c.fillText('🥐', BUN_X + Math.cos(a) * 150, BUN_Y + Math.sin(a) * 118 + 6);
        }
        if (golden) {
          c.save();
          c.globalAlpha = Math.min(1, golden.life / 60);
          c.shadowColor = '#FDE047';
          c.shadowBlur = 20;
          drawBun(c, golden.x, golden.y + Math.sin(t * 4) * 4, 24);
          c.restore();
        }
        fx.render(c);
        // Obchod.
        const cc = clickCost(save.clickLevel);
        const canClick = save.buns >= cc;
        c.fillStyle = canClick ? 'rgba(253,230,138,0.16)' : 'rgba(255,255,255,0.05)';
        c.beginPath(); c.roundRect(RX, 50, RW, 52, 10); c.fill();
        c.textAlign = 'left';
        c.fillStyle = canClick ? '#FEF3C7' : '#A8A29E';
        c.font = '700 15px Inter, system-ui, sans-serif';
        c.fillText(`Váleček ${save.clickLevel + 1}: ×2 za klik`, RX + 14, 72);
        c.font = '500 13px Inter, system-ui, sans-serif';
        c.fillText(`teď ${formatBuns(perClick(save.clickLevel))} za klik · cena ${formatBuns(cc)}`, RX + 14, 92);
        for (const { b, y } of rows()) {
          const n = save.owned[b.id] ?? 0;
          const cost = costOf(b, n);
          const can = save.buns >= cost;
          const visible = save.total >= b.base * 0.4 || n > 0;
          c.fillStyle = can ? 'rgba(253,230,138,0.16)' : 'rgba(255,255,255,0.05)';
          c.beginPath(); c.roundRect(RX, y, RW, 58, 10); c.fill();
          c.font = '26px system-ui';
          c.fillStyle = '#FFF';
          c.fillText(visible ? b.icon : '❔', RX + 12, y + 39);
          c.fillStyle = can ? '#FEF3C7' : '#A8A29E';
          c.font = '700 15px Inter, system-ui, sans-serif';
          c.fillText(visible ? b.name : '???', RX + 54, y + 24);
          c.font = '500 12px Inter, system-ui, sans-serif';
          c.fillStyle = withAlpha(can ? '#FEF3C7' : '#A8A29E', 0.8);
          c.fillText(visible ? `${b.desc} · +${formatBuns(b.rate)}/s` : 'zatím tajné', RX + 54, y + 44);
          c.textAlign = 'right';
          c.font = '800 20px Inter, system-ui, sans-serif';
          c.fillStyle = '#FDE68A';
          c.fillText(String(n), RX + RW - 14, y + 26);
          c.font = '600 12px Inter, system-ui, sans-serif';
          c.fillStyle = can ? '#BBF7D0' : '#A8A29E';
          c.fillText(formatBuns(cost), RX + RW - 14, y + 46);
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
  c.fillStyle = '#451A03';
  c.fillRect(0, 0, W, H);
  drawBun(c, W / 2, H / 2 + 20, 150 + Math.sin(t * 3) * 6);
  c.fillStyle = '#FDE68A';
  c.font = '800 40px Inter, system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(formatBuns(Math.floor(t * 137) % 1e6), W / 2, 110);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchHints };
