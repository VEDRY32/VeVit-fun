/** Oko bere — sázka, líznout / stát, bankéř dohraje. */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, drawCardFace, drawCardBack, herniPaleta,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import { createOkoBere, handValue, ROUNDS, type Card, type OkoGame } from '@vevit-games/rules/oko-bere';
import { manifest } from './manifest.js';

export { manifest };

const VW = 640;
const VH = 500;
const CW = 70;
const CH = 100;

export const keymap: Partial<Keymap> = { a: ['Space', 'KeyL'], b: ['Enter', 'KeyS'] };
export const controlHints = [
  { action: 'a', label: 'Líznout', keys: 'mezerník / L' },
  { action: 'b', label: 'Stačí / další kolo', keys: 'Enter / S' },
];

export const touchControls: TouchControls = {
  left: [
    { action: 'b', label: 'Stačí / dál', icon: '✋' },
  ],
  right: [
    { action: 'a', label: 'Líznout', icon: '🂠', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na sázku a hraj' },
];

const OUTCOME: Record<string, [string, string]> = {
  oko: ['Oko! Dvě esa berou dvojnásob.', herniPaleta.zluta],
  vyhra: ['Vyhráváš kolo.', herniPaleta.zelena],
  bankerPretah: ['Bankéř přetáhl — bereš.', herniPaleta.zelena],
  prohra: ['Bankéř bere.', herniPaleta.cervena],
  pretah: ['Přetáhl jsi.', herniPaleta.cervena],
};

function drawHand(c: CanvasRenderingContext2D, cards: Card[], y: number, hidden: boolean, accent: string): void {
  const step = Math.min(CW + 10, 420 / Math.max(1, cards.length));
  const x0 = VW / 2 - (step * (cards.length - 1) + CW) / 2;
  cards.forEach((card, k) => {
    if (hidden && k > 0) drawCardBack(c, x0 + k * step, y, CW, CH, accent);
    else drawCardFace(c, { deck: 'marias', ...card }, x0 + k * step, y, CW, CH);
  });
}

function drawTable(c: CanvasRenderingContext2D, g: OkoGame, accent: string): void {
  const s = g.state;
  c.fillStyle = '#0F3B2E';
  c.beginPath();
  c.roundRect(12, 50, VW - 24, VH - 120, 18);
  c.fill();
  c.fillStyle = '#A7F3D0';
  c.font = '600 14px Inter, system-ui, sans-serif';
  c.textAlign = 'center';
  c.fillText(`Bankéř${s.bank.length ? ` · ${handValue(s.bank)}` : ''}`, VW / 2, 74);
  drawHand(c, s.bank, 84, false, accent);
  c.fillText(`Ty${s.player.length ? ` · ${handValue(s.player)}` : ''}`, VW / 2, 222);
  drawHand(c, s.player, 232, false, accent);
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const game = createOkoBere(ctx.seed);
    const s = game.state;
    let wait = 0;
    let announced = false;
    const buttons = (): CanvasButton[] => {
      if (s.phase === 'sazka') {
        return [5, 10, 25, 50].filter((v) => v <= s.chips).map((v, k) => ({ id: `s${v}`, label: `Vsadit ${v}`, x: 60 + k * 132, y: VH - 58, w: 120, h: 42 }));
      }
      if (s.phase === 'hrac') return [{ id: 'liz', label: 'Líznout', x: VW / 2 - 170, y: VH - 58, w: 160, h: 42, active: true }, { id: 'stop', label: 'Stačí', x: VW / 2 + 10, y: VH - 58, w: 160, h: 42 }];
      if (s.phase === 'vysledek') return [{ id: 'dalsi', label: 'Další kolo', x: VW / 2 - 90, y: VH - 58, w: 180, h: 42, active: true }];
      return [];
    };
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        const b = clickedButton(p, buttons());
        if (s.phase === 'banker') {
          if (--wait <= 0) {
            game.bankStep();
            ctx.audio.play('move');
            wait = 40;
          }
        } else if (b?.id.startsWith('s')) {
          game.placeBet(Number(b.id.slice(1)));
          ctx.audio.play('click');
        } else if ((b?.id === 'liz' || ctx.input.pressed('a')) && s.phase === 'hrac') {
          game.hit();
          ctx.audio.play('move');
        } else if ((b?.id === 'stop' || ctx.input.pressed('b')) && s.phase === 'hrac') {
          game.stand();
          wait = 30;
        } else if ((b?.id === 'dalsi' || ctx.input.pressed('b')) && s.phase === 'vysledek') {
          game.nextRound();
          ctx.audio.play('click');
        }
        if (s.outcome && !announced) {
          announced = true;
          ctx.audio.play(s.outcome === 'oko' || s.outcome === 'vyhra' || s.outcome === 'bankerPretah' ? 'pickup' : 'hit');
          api.score(s.chips);
        }
        if (!s.outcome) announced = false;
        if (s.phase === 'konec') api.finish({ win: s.chips > 100, score: Math.max(0, s.chips), stats: { kola: s.round } });
      },
      draw(c) {
        drawHeader(c, VW, `Kolo ${s.round}/${ROUNDS} · žetony ${s.chips}`, s.bet ? `sázka ${s.bet}` : '', ctx.theme);
        drawTable(c, game, ctx.theme.accent);
        if (s.outcome) {
          const [text, color] = OUTCOME[s.outcome]!;
          c.fillStyle = color;
          c.font = '800 22px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(text, VW / 2, 366);
        } else if (s.phase === 'sazka') {
          c.fillStyle = ctx.theme.textMuted;
          c.font = '500 15px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Kolik vsadíš?', VW / 2, 366);
        }
        if (s.phase === 'konec') {
          c.fillStyle = ctx.theme.text;
          c.font = '700 18px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(`Konec hry — ${Math.max(0, s.chips)} žetonů`, VW / 2, VH - 32);
        }
        for (const b of buttons()) drawButton(c, b, ctx.theme);
      },
    };
  });
}

let attract: OkoGame | null = null;
let attractTick = 0;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.state.phase === 'konec') attract = createOkoBere(`ukazka${Math.floor(t)}`);
  const g = attract;
  if (Math.floor(t * 1.3) !== attractTick) {
    attractTick = Math.floor(t * 1.3);
    const s = g.state;
    if (s.phase === 'sazka') g.placeBet(10);
    else if (s.phase === 'hrac') { if (handValue(s.player) < 15) g.hit(); else g.stand(); }
    else if (s.phase === 'banker') g.bankStep();
    else if (s.phase === 'vysledek') g.nextRound();
  }
  c.fillStyle = '#0B0C10';
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / VW, canvas.height / (VH - 140));
  c.save();
  c.translate((canvas.width - VW * scale) / 2, (canvas.height - (VH - 140) * scale) / 2 - 40 * scale);
  c.scale(scale, scale);
  drawTable(c, g, '#F97316');
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
