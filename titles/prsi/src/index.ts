/** Prší — klik na kartu ji zahraje, klik na balíček = líznout / stát. */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, drawCardFace, drawCardBack, drawSuit, hitRect,
  herniPaleta, paleta, withAlpha, MARIAS_SUIT_NAMES,
  type CanvasButton, type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { canPlay, createPrsi, legalActions, SVRSEK, type Difficulty, type PrsiGame } from '@vevit-games/rules/prsi';
import { manifest } from './manifest.js';

export { manifest };

const VW = 720;
const VH = 540;
const CW = 76;
const CH = 108;
const PILE_X = VW / 2 + 20;
const DISCARD_X = VW / 2 - CW - 20;
const PILE_Y = 190;
const HAND_Y = VH - CH - 24;

export const controlHints = [
  { action: 'pointer', label: 'Zahrát kartu', keys: 'klik na kartu' },
  { action: 'pointer', label: 'Líznout / stát', keys: 'klik na balíček' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na kartu = zahrát, na balíček = líznout' },
];

function handLayout(n: number): { x: number; step: number } {
  const step = Math.min(CW + 8, (VW - 60 - CW) / Math.max(1, n - 1));
  const total = step * (n - 1) + CW;
  return { x: (VW - total) / 2, step };
}

function drawTable(c: CanvasRenderingContext2D, g: PrsiGame, accent: string, playable: boolean, hover = -1): void {
  const s = g.state;
  // Soupeři nahoře.
  for (let p = 1; p < s.players; p++) {
    const n = s.hands[p]!.length;
    const slotW = VW / (s.players - 1);
    const cx = slotW * (p - 0.5);
    const step = Math.min(18, 140 / Math.max(1, n));
    const x0 = cx - (step * (n - 1) + CW * 0.6) / 2;
    for (let k = 0; k < n; k++) drawCardBack(c, x0 + k * step, 56, CW * 0.6, CH * 0.6, accent);
    c.fillStyle = s.current === p && s.winner < 0 ? accent : '#9CA3AF';
    c.font = '600 13px Inter, system-ui, sans-serif';
    c.textAlign = 'center';
    c.fillText(`Soupeř ${p} · ${n}`, cx, 140);
  }
  // Odhazovací a dobírací balíček.
  const top = s.discard[s.discard.length - 1]!;
  drawCardFace(c, { deck: 'marias', ...top }, DISCARD_X, PILE_Y, CW, CH);
  if (top.rank === SVRSEK || top.suit !== s.suit) {
    c.fillStyle = withAlpha(paleta.noc, 0.85);
    c.beginPath();
    c.arc(DISCARD_X - 26, PILE_Y + CH / 2, 22, 0, Math.PI * 2);
    c.fill();
    drawSuit(c, 'marias', s.suit, DISCARD_X - 26, PILE_Y + CH / 2, 26);
  }
  const pileCount = Math.min(5, Math.ceil(s.drawPile.length / 4));
  for (let k = 0; k < Math.max(1, pileCount); k++) drawCardBack(c, PILE_X + k * 1.5, PILE_Y - k * 1.5, CW, CH, accent);
  c.fillStyle = '#9CA3AF';
  c.font = '600 13px Inter, system-ui, sans-serif';
  c.textAlign = 'center';
  const pileText = s.penalty > 0 ? `Ber ${s.penalty}` : s.ace ? 'Stát' : 'Líznout';
  c.fillText(playable && s.current === 0 ? pileText : `${s.drawPile.length} karet`, PILE_X + CW / 2, PILE_Y + CH + 18);
  if (s.penalty > 0 || s.ace) {
    c.fillStyle = herniPaleta.oranzova;
    c.font = '700 15px Inter, system-ui, sans-serif';
    c.fillText(s.penalty > 0 ? `Sedmy: bere se ${s.penalty}` : 'Eso: stojí se', VW / 2, PILE_Y - 18);
  }
  // Moje ruka.
  const hand = s.hands[0]!;
  const { x, step } = handLayout(hand.length);
  hand.forEach((card, k) => {
    const ok = playable && s.current === 0 && canPlay(s, card);
    const lift = k === hover && ok ? 14 : ok ? 6 : 0;
    drawCardFace(c, { deck: 'marias', ...card }, x + k * step, HAND_Y - lift, CW, CH, { highlighted: ok ? accent : null, dimmed: playable && s.current === 0 && !ok });
  });
  // Výpis posledních tahů.
  c.textAlign = 'left';
  c.font = '500 13px Inter, system-ui, sans-serif';
  s.log.forEach((line, k) => {
    c.fillStyle = withAlpha('#E5E7EB', 0.35 + (k / s.log.length) * 0.6);
    c.fillText(line, 16, PILE_Y + 20 + k * 18);
  });
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const players = ctx.mode === 'ctyri' ? 4 : 2;
    const difficulty: Difficulty = ctx.mode === 'lehka' ? 'lehka' : ctx.mode === 'tezka' ? 'tezka' : 'stredni';
    const game = createPrsi(ctx.seed, players);
    const s = game.state;
    let wait = 30;
    let choosing = -1;
    let hover = -1;
    const suitButtons = (): CanvasButton[] => MARIAS_SUIT_NAMES.map((name, k) => ({ id: String(k), label: name, x: VW / 2 - 230 + k * 118, y: HAND_Y - 70, w: 108, h: 44 }));
    const cardAt = (px: number, py: number): number => {
      const hand = s.hands[0]!;
      const { x, step } = handLayout(hand.length);
      for (let k = hand.length - 1; k >= 0; k--) if (hitRect({ x: px, y: py }, x + k * step, HAND_Y - 14, k === hand.length - 1 ? CW : step, CH + 14)) return k;
      return -1;
    };
    const after = (): void => {
      if (s.winner >= 0) {
        const left = s.hands.reduce((n, h, i) => n + (i === s.winner ? 0 : h.length), 0);
        const score = s.winner === 0 ? 100 + left * 5 : 0;
        if (s.winner === 0) api.juice.flash(herniPaleta.zelena, 0.2);
        api.finish({ win: s.winner === 0, score, stats: { tahy: s.turns } });
      }
      wait = 40;
    };
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        hover = cardAt(p.x, p.y);
        if (s.current !== 0) {
          if (--wait > 0) return;
          game.apply(game.aiAction(difficulty));
          ctx.audio.play('move');
          after();
          return;
        }
        if (choosing >= 0) {
          const b = clickedButton(p, suitButtons());
          if (b) {
            game.apply({ type: 'play', index: choosing, suit: Number(b.id) });
            choosing = -1;
            ctx.audio.play('click');
            after();
          }
          return;
        }
        if (!p.released) return;
        if (hitRect(p, PILE_X, PILE_Y - 8, CW + 8, CH + 30)) {
          const pass = legalActions(s).find((a) => a.type !== 'play')!;
          game.apply(pass);
          ctx.audio.play('tick');
          after();
          return;
        }
        const k = cardAt(p.x, p.y);
        if (k < 0) return;
        const card = s.hands[0]![k]!;
        if (!canPlay(s, card)) { ctx.audio.play('error'); return; }
        if (card.rank === SVRSEK && s.penalty === 0 && !s.ace) { choosing = k; return; }
        game.apply({ type: 'play', index: k });
        ctx.audio.play('move');
        after();
      },
      draw(c) {
        const status = s.winner >= 0 ? (s.winner === 0 ? 'Vyhrál jsi!' : `Vyhrál soupeř ${s.winner}`) : s.current === 0 ? 'Jsi na tahu' : `Hraje soupeř ${s.current}…`;
        drawHeader(c, VW, 'Prší', status, ctx.theme);
        drawTable(c, game, ctx.theme.accent, true, hover);
        if (choosing >= 0) {
          c.fillStyle = withAlpha(paleta.noc, 0.7);
          c.fillRect(0, HAND_Y - 100, VW, 90);
          c.fillStyle = ctx.theme.text;
          c.font = '600 14px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Svršek — na jakou barvu měníš?', VW / 2, HAND_Y - 84);
          for (const b of suitButtons()) drawButton(c, b, ctx.theme);
        }
        if (api.isFinished()) {
          c.fillStyle = s.winner === 0 ? herniPaleta.zelena : herniPaleta.cervena;
          c.font = '800 32px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(s.winner === 0 ? 'Prší! Vyhráls.' : 'Tentokrát ne.', VW / 2, PILE_Y + CH + 56);
        }
      },
    };
  });
}

let attract: PrsiGame | null = null;
let attractTick = 0;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.state.winner >= 0) attract = createPrsi(`ukazka${Math.floor(t)}`, 2);
  if (Math.floor(t * 1.2) !== attractTick) { attractTick = Math.floor(t * 1.2); attract.apply(attract.aiAction('stredni')); }
  c.fillStyle = '#0F3B2E';
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width / VW, canvas.height / VH);
  c.save();
  c.translate((canvas.width - VW * scale) / 2, (canvas.height - VH * scale) / 2);
  c.scale(scale, scale);
  drawTable(c, attract, '#F97316', false);
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
