/**
 * Žolíky — lízni (balíček / odhoz), označ karty a vylož je, přilož
 * jednu kartu klikem na kombinaci na stole, nakonec jednu odhoď.
 */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, drawCardFace, drawCardBack, herniPaleta, paleta, hitRect,
  type CanvasButton, type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { analyzeMeld, createZoliky, handPoints, isJoker, OPENING, type Card, type ZolikyGame } from '@vevit-games/rules/zoliky';
import { manifest } from './manifest.js';

export { manifest };

const VW = 800;
const VH = 580;
const CW = 52;
const CH = 74;
const SW = 34;
const SH = 48;

export const controlHints = [
  { action: 'pointer', label: 'Lízni z balíčku nebo vezmi odhoz', keys: 'klik' },
  { action: 'pointer', label: 'Označ karty a vylož / přilož / odhoď', keys: 'klik' },
];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na balíček, pak označ karty' },
];

function drawCard(c: CanvasRenderingContext2D, card: Card, x: number, y: number, w: number, h: number, highlighted = false): void {
  if (!isJoker(card)) {
    drawCardFace(c, { deck: 'francouzske', suit: card.suit, rank: card.rank }, x, y, w, h, { highlighted: highlighted ? herniPaleta.zluta : null });
    return;
  }
  c.fillStyle = '#FFFBEB';
  c.strokeStyle = highlighted ? herniPaleta.zluta : '#A8A29E';
  c.lineWidth = highlighted ? 3 : 1;
  c.beginPath();
  c.roundRect(x, y, w, h, w * 0.1);
  c.fill();
  c.stroke();
  c.fillStyle = card.suit ? '#C2333F' : '#14161A';
  c.font = `800 ${Math.round(w * 0.26)}px Inter, system-ui, sans-serif`;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('★', x + w / 2, y + h * 0.42);
  c.font = `700 ${Math.round(w * 0.16)}px Inter, system-ui, sans-serif`;
  c.fillText('ŽOLÍK', x + w / 2, y + h * 0.72);
  c.textBaseline = 'alphabetic';
}

const handRect = (n: number, i: number): { x: number; y: number; w: number; h: number } => {
  const span = Math.min(CW + 4, (VW - 40 - CW) / Math.max(1, n - 1));
  const total = span * (n - 1) + CW;
  return { x: (VW - total) / 2 + i * span, y: VH - CH - 70, w: i === n - 1 ? CW : span, h: CH };
};

/** Rozložení kombinací na stole: řádky malých karet. */
function meldLayout(melds: Card[][]): { x: number; y: number; w: number }[] {
  const out: { x: number; y: number; w: number }[] = [];
  let x = 20, y = 186;
  for (const m of melds) {
    const w = SW + (m.length - 1) * 18;
    if (x + w > VW - 20) { x = 20; y += SH + 10; }
    out.push({ x, y, w });
    x += w + 16;
  }
  return out;
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const game: ZolikyGame = createZoliky(ctx.seed);
    const s = game.state;
    const selected = new Set<number>();
    let staged: number[][] = [];
    let message = 'Lízni si kartu z balíčku, nebo vezmi vrchní z odhozu.';
    let wait = 0;
    const me = (): Card[] => s.hands[0]!;
    const sortHand = (): void => { s.hands[0] = [...me()].sort((a, b) => (isJoker(a) ? 99 : a.suit * 20 + a.rank) - (isJoker(b) ? 99 : b.suit * 20 + b.rank)); };
    sortHand();

    const buttons = (): CanvasButton[] => {
      if (s.current !== 0 || s.phase !== 'hrat' || api.isFinished()) return [];
      const y = VH - 52, n = selected.size;
      const out: CanvasButton[] = [
        { id: 'vylozit', label: staged.length ? `Vyložit (${staged.length + (n ? 1 : 0)})` : 'Vyložit', x: 20, y, w: 130, h: 38, active: n >= 3 || staged.length > 0 },
      ];
      if (!s.opened[0]) out.push({ id: 'skupina', label: '+ Další skupina', x: 160, y, w: 150, h: 38 });
      out.push({ id: 'odhodit', label: 'Odhodit', x: VW - 150, y, w: 130, h: 38, active: n === 1 });
      out.push({ id: 'zrusit', label: 'Zrušit výběr', x: VW - 300, y, w: 140, h: 38 });
      return out;
    };

    const finishIfOver = (): void => {
      if (s.winner < 0) return;
      const won = s.winner === 0;
      const score = won ? 100 + handPoints(s.hands[1]!) : Math.max(0, 50 - handPoints(me()));
      api.finish({ win: won, score, stats: { kola: s.turns } });
    };

    return {
      update() {
        if (api.isFinished()) return;
        if (s.current === 1) {
          if (--wait > 0) return;
          const before = s.melds.length;
          game.aiTurn();
          ctx.audio.play(s.melds.length > before ? 'clear' : 'move');
          message = s.melds.length > before ? 'Počítač vyložil.' : 'Počítač odhodil kartu. Jsi na tahu.';
          finishIfOver();
          return;
        }
        const p = ctx.input.pointer;
        if (!p.released) return;
        // Lízání.
        if (s.phase === 'liznout') {
          if (hitRect(p, VW / 2 - CW - 20, 66, CW, CH)) { game.drawStock(); ctx.audio.play('pickup'); message = ''; sortHand(); }
          else if (hitRect(p, VW / 2 + 20, 66, CW, CH) && s.discard.length) { game.drawDiscard(); ctx.audio.play('pickup'); message = ''; sortHand(); }
          return;
        }
        const b = clickedButton(p, buttons());
        if (b) {
          if (b.id === 'zrusit') { selected.clear(); staged = []; ctx.audio.play('click'); }
          if (b.id === 'skupina') {
            if (selected.size < 3 || !analyzeMeld(me().filter((c) => selected.has(c.id)))) { message = 'Označ aspoň tři karty, které tvoří kombinaci.'; ctx.audio.play('error'); }
            else { staged.push([...selected]); selected.clear(); ctx.audio.play('click'); message = `Připraveno skupin: ${staged.length}. Označ další, nebo vylož.`; }
          }
          if (b.id === 'vylozit') {
            const groups = [...staged, ...(selected.size ? [[...selected]] : [])];
            const err = game.meld(groups);
            if (err) { message = err; ctx.audio.play('error'); }
            else { selected.clear(); staged = []; ctx.audio.play('clear'); api.juice.shake(2); message = 'Vyloženo! Teď jednu kartu odhoď.'; }
          }
          if (b.id === 'odhodit') {
            if (selected.size !== 1) { message = 'Na odhození označ právě jednu kartu.'; ctx.audio.play('error'); return; }
            game.discard([...selected][0]!);
            selected.clear();
            staged = [];
            ctx.audio.play('move');
            message = '';
            wait = 40;
            api.score(s.melds.length);
            finishIfOver();
          }
          return;
        }
        // Přiložení: jedna označená karta + klik na kombinaci.
        const layout = meldLayout(s.melds);
        const k = layout.findIndex((r) => hitRect(p, r.x, r.y, r.w, SH));
        if (k >= 0) {
          if (selected.size !== 1) { message = 'Na přiložení označ jednu kartu a klikni na kombinaci.'; ctx.audio.play('error'); return; }
          if (game.layOff([...selected][0]!, k)) { selected.clear(); ctx.audio.play('clear'); message = ''; }
          else { ctx.audio.play('error'); message = s.opened[0] ? 'Sem ta karta nepasuje.' : `Přikládat můžeš až po prvním vyložení (${OPENING} bodů).`; }
          return;
        }
        // Výběr karet v ruce (odzadu — horní karta vyhrává).
        const hand = me();
        const stagedIds = new Set(staged.flat());
        for (let i = hand.length - 1; i >= 0; i--) {
          const r = handRect(hand.length, i);
          const lift = selected.has(hand[i]!.id) ? 14 : 0;
          if (hitRect(p, r.x, r.y - lift, r.w, r.h)) {
            const id = hand[i]!.id;
            if (stagedIds.has(id)) return;
            if (selected.has(id)) selected.delete(id); else selected.add(id);
            ctx.audio.play('click');
            return;
          }
        }
      },
      draw(c) {
        const status = api.isFinished() ? (s.winner === 0 ? 'Vyhrál jsi!' : 'Počítač se zbavil karet') : s.current === 1 ? 'Počítač hraje…' : s.phase === 'liznout' ? 'Lízni si' : s.opened[0] ? 'Vykládej, přikládej, odhoď' : `Vylož aspoň ${OPENING} bodů, nebo odhoď`;
        drawHeader(c, VW, `Počítač: ${s.hands[1]!.length} karet`, status, ctx.theme);
        // Soupeřova ruka.
        const opp = s.hands[1]!.length;
        for (let i = 0; i < opp; i++) drawCardBack(c, 20 + i * 14, 60, SW, SH, '#818CF8');
        // Balíček a odhoz.
        drawCardBack(c, VW / 2 - CW - 20, 66, CW, CH, ctx.theme.accent);
        c.fillStyle = ctx.theme.textMuted;
        c.font = '500 12px Inter, system-ui, sans-serif';
        c.textAlign = 'center';
        c.fillText(`${s.stock.length}`, VW / 2 - CW / 2 - 20, 66 + CH + 16);
        const top = s.discard[s.discard.length - 1];
        if (top) drawCard(c, top, VW / 2 + 20, 66, CW, CH, s.phase === 'liznout' && s.current === 0);
        // Kombinace na stole.
        const layout = meldLayout(s.melds);
        s.melds.forEach((m, k) => {
          const r = layout[k]!;
          m.forEach((card, j) => drawCard(c, card, r.x + j * 18, r.y, SW, SH));
        });
        if (!s.melds.length) {
          c.fillStyle = ctx.theme.textMuted;
          c.font = '500 14px Inter, system-ui, sans-serif';
          c.fillText('Na stole zatím nic neleží.', VW / 2, 220);
        }
        // Moje ruka.
        const hand = me();
        const stagedIds = new Set(staged.flat());
        hand.forEach((card, i) => {
          const r = handRect(hand.length, i);
          const sel = selected.has(card.id);
          c.globalAlpha = stagedIds.has(card.id) ? 0.45 : 1;
          drawCard(c, card, r.x, r.y - (sel || stagedIds.has(card.id) ? 14 : 0), CW, CH, sel);
          c.globalAlpha = 1;
        });
        if (selected.size >= 3) {
          const info = analyzeMeld(hand.filter((x) => selected.has(x.id)));
          c.fillStyle = info ? herniPaleta.zelena : herniPaleta.cervena;
          c.font = '600 13px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(info ? `${info.kind} · ${info.points} b.` : 'není kombinace', VW / 2, VH - CH - 92);
        }
        if (message) {
          c.fillStyle = ctx.theme.text;
          c.font = '500 14px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(message, VW / 2, 166);
        }
        for (const b of buttons()) drawButton(c, b, ctx.theme);
      },
    };
  });
}

let attract: ZolikyGame | null = null;
let attractTick = 0;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.state.winner >= 0) attract = createZoliky(`ukazka${Math.floor(t)}`);
  if (Math.floor(t) !== attractTick) { attractTick = Math.floor(t); attract.aiTurn(); }
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = canvas.width / VW;
  c.save();
  c.scale(scale, scale);
  const layout = meldLayout(attract.state.melds);
  attract.state.melds.forEach((m, k) => m.forEach((card, j) => drawCard(c, card, layout[k]!.x + j * 18, layout[k]!.y - 120, SW, SH)));
  const hand = attract.state.hands[0]!;
  hand.forEach((card, i) => { const r = handRect(hand.length, i); drawCard(c, card, r.x, r.y - 40, CW, CH); });
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
