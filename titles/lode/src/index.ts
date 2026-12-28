/** Lodě — vlevo tvé moře, vpravo soupeřovo; klik vpravo = výstřel. */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, herniPaleta, paleta, withAlpha,
  type CanvasButton, type GameContext, type GameInstance, type GameModule,
} from '@vevit-games/engine';
import { createRng } from '@vevit-games/engine/core';
import { aiTarget, createLode, isSunk, shipAt, SIZE, type Level, type LodeGame, type Sea } from '@vevit-games/rules/lode';
import { manifest } from './manifest.js';

export { manifest };

const VW = 720;
const VH = 460;
const CELL = 30;
const LX = 30;
const RX = VW - 30 - CELL * SIZE;
const BY = 80;

export const controlHints = [{ action: 'pointer', label: 'Výstřel do soupeřova moře', keys: 'klik / tap' }];

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'do soupeřova moře = výstřel' },
];

function drawSea(c: CanvasRenderingContext2D, sea: Sea, x0: number, showShips: boolean, title: string, active: boolean, accent: string): void {
  c.fillStyle = active ? accent : '#9CA3AF';
  c.font = '700 15px Inter, system-ui, sans-serif';
  c.textAlign = 'left';
  c.fillText(title, x0, BY - 26);
  c.fillStyle = '#0C2A43';
  c.fillRect(x0, BY, CELL * SIZE, CELL * SIZE);
  c.font = '500 10px Inter, system-ui, sans-serif';
  c.fillStyle = '#64748B';
  c.textAlign = 'center';
  for (let k = 0; k < SIZE; k++) {
    c.fillText('ABCDEFGHIJ'[k]!, x0 + (k + 0.5) * CELL, BY - 6);
    c.fillText(String(k + 1), x0 - 10, BY + (k + 0.6) * CELL);
  }
  c.strokeStyle = 'rgba(148,163,184,0.18)';
  c.lineWidth = 1;
  for (let k = 0; k <= SIZE; k++) {
    c.beginPath();
    c.moveTo(x0 + k * CELL, BY); c.lineTo(x0 + k * CELL, BY + SIZE * CELL);
    c.moveTo(x0, BY + k * CELL); c.lineTo(x0 + SIZE * CELL, BY + k * CELL);
    c.stroke();
  }
  for (let i = 0; i < SIZE * SIZE; i++) {
    const x = x0 + (i % SIZE) * CELL, y = BY + Math.floor(i / SIZE) * CELL;
    const ship = shipAt(sea, i);
    const shot = sea.shots.has(i);
    if (ship && (showShips || (shot && isSunk(sea, ship)))) {
      c.fillStyle = isSunk(sea, ship) ? '#475569' : '#94A3B8';
      c.fillRect(x + 3, y + 3, CELL - 6, CELL - 6);
    }
    if (shot && ship) {
      c.strokeStyle = herniPaleta.cervena;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x + 7, y + 7); c.lineTo(x + CELL - 7, y + CELL - 7);
      c.moveTo(x + CELL - 7, y + 7); c.lineTo(x + 7, y + CELL - 7);
      c.stroke();
    } else if (shot) {
      c.fillStyle = 'rgba(148,163,184,0.5)';
      c.beginPath();
      c.arc(x + CELL / 2, y + CELL / 2, 3, 0, Math.PI * 2);
      c.fill();
    }
  }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: VW, height: VH }, (api) => {
    const twoPlayers = ctx.mode === 'dva';
    const level = (['lehka', 'stredni', 'tezka'].includes(ctx.mode) ? ctx.mode : 'stredni') as Level;
    const game: LodeGame = createLode(ctx.seed);
    const aiRng = createRng(`lode-ai:${ctx.seed}`);
    let phase: 'rozmisteni' | 'predani' | 'boj' = 'rozmisteni';
    let placing: 0 | 1 = 0;
    /** Kam se po předání zařízení pokračuje a komu se předává. */
    let handover: { next: 'rozmisteni' | 'boj'; to: 0 | 1 } = { next: 'boj', to: 0 };
    let wait = 0;
    let shots = 0;
    let message = '';
    // Kdo právě sedí u zařízení (pro dva hráče se střídají).
    let viewer: 0 | 1 = 0;
    const buttons = (): CanvasButton[] => phase === 'rozmisteni'
      ? [{ id: 'jinak', label: 'Rozmístit jinak', x: LX, y: VH - 52, w: 170, h: 38 }, { id: 'boj', label: twoPlayers && placing === 0 ? 'Hotovo — hráč 2' : 'Do boje!', x: LX + 180, y: VH - 52, w: 170, h: 38, active: true }]
      : [];
    const after = (r: string): void => {
      message = r === 'voda' ? 'Voda.' : r === 'zasah' ? 'Zásah! Střílíš znovu.' : r === 'potopena' ? 'Potopena!' : '';
      ctx.audio.play(r === 'voda' ? 'tick' : r === 'zasah' ? 'hit' : 'clear');
      if (r === 'zasah' || r === 'potopena') api.juice.shake(r === 'potopena' ? 6 : 3);
      if (game.winner >= 0) {
        const won = twoPlayers || game.winner === 0;
        api.finish({ win: won, score: shots, stats: { vystrely: shots }, leaderboard: won });
      } else if (twoPlayers && r === 'voda') {
        phase = 'predani';
        handover = { next: 'boj', to: game.turn };
      }
      wait = 45;
    };
    return {
      update() {
        if (api.isFinished()) return;
        const p = ctx.input.pointer;
        if (phase === 'rozmisteni') {
          const b = clickedButton(p, buttons());
          if (b?.id === 'jinak') { game.rerollFleet(placing); ctx.audio.play('rotate'); }
          if (b?.id === 'boj') {
            ctx.audio.play('click');
            if (twoPlayers && placing === 0) { placing = 1; phase = 'predani'; handover = { next: 'rozmisteni', to: 1 }; }
            else if (twoPlayers) { phase = 'predani'; handover = { next: 'boj', to: 0 }; }
            else phase = 'boj';
          }
          return;
        }
        if (phase === 'predani') {
          if (p.released) { phase = handover.next; viewer = handover.to; message = ''; }
          return;
        }
        if (!twoPlayers && game.turn === 1) {
          if (--wait > 0) return;
          const r = game.fire(aiTarget(game.seas[0], level, aiRng));
          after(r);
          return;
        }
        if (!p.released) return;
        const x = Math.floor((p.x - RX) / CELL), y = Math.floor((p.y - BY) / CELL);
        if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
        const r = game.fire(y * SIZE + x);
        if (r === 'neplatny') { ctx.audio.play('error'); return; }
        if (game.turn === 0 || twoPlayers) shots++;
        api.score(shots);
        after(r);
      },
      draw(c) {
        const me = phase === 'rozmisteni' ? placing : twoPlayers ? viewer : 0;
        const enemy = me === 0 ? 1 : 0;
        const status = api.isFinished() ? (twoPlayers ? `Vyhrál hráč ${game.winner + 1}` : game.winner === 0 ? 'Vyhrál jsi!' : 'Počítač vyhrál') : phase === 'rozmisteni' ? 'Rozmísti flotilu' : twoPlayers ? `Střílí hráč ${game.turn + 1}` : game.turn === 0 ? 'Střílíš' : 'Počítač míří…';
        drawHeader(c, VW, `Výstřely ${shots}`, status, ctx.theme);
        if (phase === 'predani') {
          c.fillStyle = ctx.theme.text;
          c.font = '800 26px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(`Předej zařízení hráči ${handover.to + 1}`, VW / 2, VH / 2 - 10);
          c.font = '500 15px Inter, system-ui, sans-serif';
          c.fillStyle = ctx.theme.textMuted;
          c.fillText('Klikni, až se druhý nedívá.', VW / 2, VH / 2 + 22);
          return;
        }
        // Moje moře vlevo (s loděmi), soupeřovo vpravo (naslepo).
        drawSea(c, game.seas[me], LX, true, twoPlayers ? `Moře hráče ${me + 1}` : 'Tvoje moře', false, ctx.theme.accent);
        if (phase !== 'rozmisteni') drawSea(c, game.seas[enemy], RX, api.isFinished(), twoPlayers ? `Moře hráče ${enemy + 1}` : 'Soupeřovo moře', game.turn === me, ctx.theme.accent);
        else {
          c.fillStyle = ctx.theme.textMuted;
          c.font = '500 15px Inter, system-ui, sans-serif';
          c.textAlign = 'left';
          ['Flotila: čtyřka, dvě trojky,', 'tři dvojky a čtyři jednotky.', '', 'Lodě se nedotýkají ani rohem.', 'Zásah = střílíš znovu.'].forEach((line, k) => c.fillText(line, RX, BY + 40 + k * 24));
        }
        if (message) {
          c.fillStyle = withAlpha(ctx.theme.text, 0.9);
          c.font = '700 16px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText(message, VW / 2, VH - 22);
        }
        for (const b of buttons()) drawButton(c, b, ctx.theme);
      },
    };
  });
}

let attract: LodeGame | null = null;
let attractTick = 0;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.winner >= 0) attract = createLode(`ukazka${Math.floor(t)}`);
  if (Math.floor(t * 4) !== attractTick) { attractTick = Math.floor(t * 4); attract.turn = 0; attract.fire(aiTarget(attract.seas[1], 'tezka', createRng(`a${attractTick}`))); attract.turn = 0; }
  c.fillStyle = paleta.noc;
  c.fillRect(0, 0, canvas.width, canvas.height);
  const scale = Math.min(canvas.width, canvas.height) / (CELL * SIZE + 30);
  c.save();
  c.translate((canvas.width - CELL * SIZE * scale) / 2 - RX * scale, (canvas.height - CELL * SIZE * scale) / 2 - BY * scale);
  c.scale(scale, scale);
  drawSea(c, attract.seas[1], RX, false, '', false, '#818CF8');
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, controlHints, touchHints };
