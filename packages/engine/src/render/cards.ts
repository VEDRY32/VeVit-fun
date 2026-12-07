/**
 * Sdílený balíček karet — francouzské (♠♥♦♣) i mariášové (srdce, kule,
 * žaludy, listy). Kreslí se procedurálně, žádné obrázky; mariášové barvy
 * jsou vlastní jednoduché tvary, ne kopie konkrétního tisku.
 */

import { paleta } from './palette.js';
import { withAlpha } from './draw.js';

export type CardDeck = 'francouzske' | 'marias';

export interface CardFace {
  deck: CardDeck;
  /** Francouzské: 0 ♠, 1 ♥, 2 ♦, 3 ♣. Mariášové: 0 srdce, 1 kule, 2 žaludy, 3 listy. */
  suit: number;
  /** Francouzské 1–13 (1 = eso). Mariášové 7–14 (11 spodek, 12 svršek, 13 král, 14 eso). */
  rank: number;
}

export const FRENCH_SUITS = ['♠', '♥', '♦', '♣'];
export const MARIAS_SUIT_NAMES = ['srdce', 'kule', 'žaludy', 'listy'];
const FRENCH_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const MARIAS_LABELS: Record<number, string> = { 7: '7', 8: '8', 9: '9', 10: '10', 11: 'Sp', 12: 'Sv', 13: 'K', 14: 'E' };

const INK_RED = '#C2333F';
const INK_BLACK = '#14161A';
const MARIAS_INK = ['#C2333F', '#D97706', '#7C4A1E', '#15803D'];

export function cardLabel(card: CardFace): string {
  return card.deck === 'marias' ? MARIAS_LABELS[card.rank] ?? '?' : FRENCH_LABELS[card.rank] ?? '?';
}

export function cardInk(card: CardFace): string {
  if (card.deck === 'marias') return MARIAS_INK[card.suit]!;
  return card.suit === 1 || card.suit === 2 ? INK_RED : INK_BLACK;
}

/** Symbol barvy na pozici (x, y) o velikosti `s`. */
export function drawSuit(c: CanvasRenderingContext2D, deck: CardDeck, suit: number, x: number, y: number, s: number): void {
  c.save();
  if (deck === 'francouzske') {
    c.fillStyle = suit === 1 || suit === 2 ? INK_RED : INK_BLACK;
    c.font = `${Math.round(s)}px system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(FRENCH_SUITS[suit]!, x, y);
    c.restore();
    return;
  }
  const r = s / 2;
  c.fillStyle = MARIAS_INK[suit]!;
  c.beginPath();
  switch (suit) {
    case 0: // srdce
      c.moveTo(x, y + r * 0.85);
      c.bezierCurveTo(x - r * 1.3, y - r * 0.1, x - r * 0.6, y - r * 1.1, x, y - r * 0.4);
      c.bezierCurveTo(x + r * 0.6, y - r * 1.1, x + r * 1.3, y - r * 0.1, x, y + r * 0.85);
      c.fill();
      break;
    case 1: // kule — rolnička s páskem
      c.arc(x, y, r * 0.8, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#FDE68A';
      c.fillRect(x - r * 0.8, y - r * 0.12, r * 1.6, r * 0.24);
      c.fillStyle = '#7C2D12';
      c.beginPath();
      c.arc(x, y + r * 0.42, r * 0.14, 0, Math.PI * 2);
      c.fill();
      break;
    case 2: // žalud — oříšek s čepičkou
      c.ellipse(x, y + r * 0.2, r * 0.5, r * 0.68, 0, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#3F2A14';
      c.beginPath();
      c.ellipse(x, y - r * 0.35, r * 0.62, r * 0.32, 0, Math.PI, Math.PI * 2);
      c.fill();
      c.fillRect(x - r * 0.05, y - r * 0.95, r * 0.1, r * 0.3);
      break;
    default: // list
      c.moveTo(x, y - r * 0.95);
      c.quadraticCurveTo(x + r * 1.05, y - r * 0.1, x, y + r * 0.7);
      c.quadraticCurveTo(x - r * 1.05, y - r * 0.1, x, y - r * 0.95);
      c.fill();
      c.strokeStyle = withAlpha('#FFFFFF', 0.5);
      c.lineWidth = Math.max(1, r * 0.08);
      c.beginPath();
      c.moveTo(x, y - r * 0.7);
      c.lineTo(x, y + r * 0.95);
      c.stroke();
      break;
  }
  c.restore();
}

export interface CardDrawOptions {
  highlighted?: string | null;
  dimmed?: boolean;
  colorblind?: boolean;
}

/** Líc karty. Rohový index je velký, aby byl čitelný i v rozložené ruce. */
export function drawCardFace(c: CanvasRenderingContext2D, card: CardFace, x: number, y: number, w: number, h: number, opts: CardDrawOptions = {}): void {
  const r = Math.max(4, w * 0.1);
  c.save();
  c.fillStyle = paleta.text;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
  c.strokeStyle = opts.highlighted ?? 'rgba(0,0,0,0.2)';
  c.lineWidth = opts.highlighted ? 3 : 1;
  c.stroke();
  const ink = cardInk(card);
  const label = cardLabel(card);
  c.fillStyle = ink;
  c.font = `800 ${Math.round(w * 0.3)}px Inter, system-ui, sans-serif`;
  c.textAlign = 'left';
  c.textBaseline = 'top';
  c.fillText(label, x + w * 0.09, y + h * 0.05);
  drawSuit(c, card.deck, card.suit, x + w * 0.2, y + h * 0.33, w * 0.24);
  // Figury mají písmeno velké, ostatní velký symbol barvy.
  const figure = card.deck === 'marias' ? card.rank >= 11 && card.rank <= 13 : card.rank >= 11;
  if (figure) {
    c.fillStyle = withAlpha(ink, 0.15);
    c.beginPath();
    c.roundRect(x + w * 0.38, y + h * 0.4, w * 0.52, h * 0.52, r * 0.6);
    c.fill();
    c.fillStyle = ink;
    c.font = `800 ${Math.round(w * 0.34)}px Inter, system-ui, sans-serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, x + w * 0.64, y + h * 0.66);
  } else {
    drawSuit(c, card.deck, card.suit, x + w * 0.64, y + h * 0.66, w * 0.5);
  }
  if (opts.colorblind) {
    c.fillStyle = ink;
    c.font = `700 ${Math.round(w * 0.14)}px Inter, system-ui, sans-serif`;
    c.textAlign = 'right';
    c.textBaseline = 'top';
    const tag = card.deck === 'marias' ? ['S', 'K', 'Ž', 'L'][card.suit]! : card.suit === 1 || card.suit === 2 ? 'Č' : 'K';
    c.fillText(tag, x + w * 0.92, y + h * 0.05);
  }
  if (opts.dimmed) {
    c.fillStyle = 'rgba(11,12,16,0.45)';
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  c.restore();
}

/** Rub karty. */
export function drawCardBack(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent: string): void {
  const r = Math.max(4, w * 0.1);
  c.save();
  c.fillStyle = paleta.linka;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
  c.strokeStyle = withAlpha('#FFFFFF', 0.12);
  c.lineWidth = 1;
  c.stroke();
  c.fillStyle = withAlpha(accent, 0.5);
  const s = w * 0.12;
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    c.beginPath();
    c.roundRect(x + w / 2 + dx * s * 1.2 - s / 2, y + h / 2 + dy * s * 1.2 - s / 2, s, s, s * 0.25);
    c.fill();
  }
  c.restore();
}
