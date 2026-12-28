/**
 * Obrana věže — vyber věž dole a ťukni na volné pole. Ťuknutím na věž ji
 * vybereš: vylepšit / prodat. „Vlna!" pustí další vlnu, ×2 zrychlí čas.
 */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, createParticles, herniPaleta, withAlpha, shade,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createObrana, ENEMIES, GH, GW, MAPS, pathCells, pointAt, sellValue, START_LIVES, TOWERS, towerStats, upgradeCost, WAVES,
  type ObranaGame, type Tower, type TowerKind,
} from '@vevit-games/rules/obrana-veze';
import { manifest } from './manifest.js';

export { manifest };

const W = 720;
const H = 540;
const T = 44;
const OX = 8;
const OY = 44;

export const keymap: Partial<Keymap> = { a: ['Space'], b: ['KeyZ'] };
export const controlHints = [
  { action: 'pointer', label: 'Stavět / vybrat věž', keys: 'klik' },
  { action: 'a', label: 'Další vlna', keys: 'mezerník' },
  { action: 'b', label: 'Rychlost ×2', keys: 'Z' },
];

export const touchControls: TouchControls = {
  left: [
    { action: 'b', label: 'Rychlost ×2', icon: '»' },
  ],
  right: [
    { action: 'a', label: 'Další vlna', icon: '▶', primary: true },
  ],
};

export const touchHints = [
  { action: 'pointer', keys: 'ťukni', label: 'na trávu = postavit věž' },
];

const KINDS: TowerKind[] = ['sip', 'kanon', 'mraz', 'blesk'];
const TOWER_COLOR: Record<TowerKind, string> = { sip: '#A16207', kanon: '#475569', mraz: '#0EA5E9', blesk: '#A855F7' };
const ENEMY_COLOR = { slizak: '#65A30D', bezec: '#F59E0B', stit: '#64748B', obr: '#B91C1C', kral: '#7C3AED' } as const;

function drawMap(c: CanvasRenderingContext2D, g: ObranaGame, t: number): void {
  c.fillStyle = '#4D7C0F';
  c.fillRect(OX, OY, GW * T, GH * T);
  const cells = pathCells(g.map.path);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const px = OX + x * T, py = OY + y * T;
    if (cells.has(y * GW + x)) { c.fillStyle = (x + y) % 2 ? '#D6B77A' : '#CFAE6E'; c.fillRect(px, py, T, T); }
    else if ((x * 7 + y * 13) % 9 === 0) { c.fillStyle = '#3F6212'; c.beginPath(); c.arc(px + T / 2, py + T / 2, 5, 0, Math.PI * 2); c.fill(); }
  }
  // Hrad na konci cesty.
  const end = g.map.path[g.map.path.length - 1]!;
  const [ex, ey] = [Math.max(0, Math.min(GW - 1, end[0])), Math.max(0, Math.min(GH - 1, end[1]))];
  const hx = OX + ex * T, hy = OY + ey * T;
  c.fillStyle = '#E7E5E4'; c.fillRect(hx + 6, hy + 12, T - 12, T - 14);
  c.fillStyle = '#B91C1C'; c.beginPath(); c.moveTo(hx + 4, hy + 14); c.lineTo(hx + T / 2, hy + 2); c.lineTo(hx + T - 4, hy + 14); c.fill();
  c.fillStyle = herniPaleta.zluta; c.fillRect(hx + T / 2 - 1, hy - 6 + Math.sin(t * 3), 2, 8);
}

function drawTower(c: CanvasRenderingContext2D, tw: Tower, t: number): void {
  const cx = OX + (tw.x + 0.5) * T, cy = OY + (tw.y + 0.5) * T;
  const col = TOWER_COLOR[tw.kind];
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.beginPath(); c.ellipse(cx + 3, cy + 5, 16, 10, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = shade(col, -0.25);
  c.beginPath(); c.roundRect(cx - 15, cy - 13, 30, 28, 6); c.fill();
  c.fillStyle = col;
  c.beginPath(); c.roundRect(cx - 12, cy - 16, 24, 22, 5); c.fill();
  c.fillStyle = '#FFF';
  c.font = '15px system-ui';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText({ sip: '🏹', kanon: '💣', mraz: '❄', blesk: '⚡' }[tw.kind], cx, cy - 5 + (tw.cd > 0 && tw.kind === 'kanon' ? Math.sin(t * 40) : 0));
  c.textBaseline = 'alphabetic';
  for (let k = 0; k < tw.level; k++) { c.fillStyle = herniPaleta.zluta; c.beginPath(); c.arc(cx - 8 + k * 8, cy + 11, 2.5, 0, Math.PI * 2); c.fill(); }
}

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    let mapIndex = Math.min(MAPS.length - 1, ctx.startLevel ?? 0);
    let game = createObrana(mapIndex);
    const fx = createParticles(ctx.rng.fork('fx'), 400);
    let pick: TowerKind = 'sip';
    let selected: Tower | null = null;
    let fast = false;
    let shots: { kind: TowerKind; from: [number, number]; to: [number, number][]; life: number }[] = [];
    let hover: [number, number] | null = null;
    let between = 0;
    let total = 0;

    const px = (p: [number, number]): [number, number] => [OX + p[0] * T, OY + p[1] * T];
    const buttons = (): CanvasButton[] => {
      const y = H - 50;
      const s = game.state;
      const right: CanvasButton[] = [
        { id: 'fast', label: fast ? '×2' : '×1', x: W - 70, y, w: 60, h: 40, active: fast },
        { id: 'wave', label: s.waveActive ? `Vlna ${s.wave}` : `Vlna ${s.wave + 1}!`, x: W - 200, y, w: 122, h: 40, active: !s.waveActive && !s.over },
      ];
      if (selected) {
        const up = selected.level < 3 ? `Vylepšit ${upgradeCost(selected)}` : 'Max';
        return [
          { id: 'up', label: up, x: 10, y, w: 160, h: 40, active: selected.level < 3 && s.gold >= upgradeCost(selected) },
          { id: 'sell', label: `Prodat +${sellValue(selected)}`, x: 178, y, w: 150, h: 40 },
          { id: 'close', label: 'Zpět', x: 336, y, w: 80, h: 40 },
          ...right,
        ];
      }
      return [
        ...KINDS.map((k, i) => ({ id: k, label: `${TOWERS[k].name.slice(0, 6)} ${TOWERS[k].cost}`, x: 10 + i * 124, y, w: 118, h: 40, active: pick === k })),
        ...right,
      ];
    };

    const stepOnce = (): void => {
      for (const ev of game.step()) {
        if (ev.type === 'strela') {
          shots.push({ kind: ev.kind, from: px(ev.from), to: ev.to.map(px), life: 10 });
          if (ev.kind === 'kanon') { const [x, y] = px(ev.to[0]!); fx.emit({ x, y, count: 10, color: '#FDBA74', speed: 2.5, life: 18 }); ctx.audio.play('hit', 0.7); }
        }
        if (ev.type === 'zabit') {
          const [x, y] = px(ev.at);
          fx.emit({ x, y, count: ev.kind === 'kral' ? 60 : 12, color: ENEMY_COLOR[ev.kind], speed: 2.5, life: 26 });
          api.juice.float(x, y - 10, `+${ev.bounty}`, herniPaleta.zluta, 14);
          if (ev.kind === 'kral') api.juice.shake(10, 0.5);
        }
        if (ev.type === 'unik') { ctx.audio.play('error'); api.juice.flash('#FCA5A5', 0.15); }
        if (ev.type === 'vlnaKonec') { ctx.audio.play('levelUp'); api.juice.float(W / 2, H / 2, `Vlna ${ev.wave} ubráněna! +${ev.bonus}`, herniPaleta.zluta, 24); }
        if (ev.type === 'vyhra') {
          const s = game.state;
          const score = s.lives * 100 + s.gold;
          total += score;
          api.score(total);
          ctx.emit({ type: 'level', index: mapIndex, stars: s.lives >= START_LIVES ? 3 : s.lives >= 10 ? 2 : 1 });
          ctx.audio.play('win');
          between = 150;
        }
        if (ev.type === 'prohra') { ctx.audio.play('lose'); api.finish({ win: false, score: total, stats: { mapa: mapIndex + 1, vlna: game.state.wave } }); }
      }
    };

    return {
      update() {
        fx.update();
        shots = shots.filter((s) => --s.life > 0);
        if (api.isFinished()) return;
        if (between > 0) {
          if (--between === 0) {
            if (mapIndex + 1 >= MAPS.length) { api.finish({ win: true, score: total, stats: { mapy: MAPS.length } }); return; }
            mapIndex++;
            game = createObrana(mapIndex);
            selected = null;
          }
          return;
        }
        const input = ctx.input;
        if (input.pressed('a') && game.startWave()) ctx.audio.play('click');
        if (input.pressed('b')) fast = !fast;
        const p = input.pointer;
        const gx = Math.floor((p.x - OX) / T), gy = Math.floor((p.y - OY) / T);
        hover = gx >= 0 && gy >= 0 && gx < GW && gy < GH ? [gx, gy] : null;
        if (p.released) {
          const b = clickedButton(p, buttons());
          if (b) {
            if (b.id === 'fast') fast = !fast;
            else if (b.id === 'wave') { if (game.startWave()) ctx.audio.play('click'); }
            else if (b.id === 'up' && selected) ctx.audio.play(game.upgrade(selected.x, selected.y) ? 'levelUp' : 'error');
            else if (b.id === 'sell' && selected) { game.sell(selected.x, selected.y); ctx.audio.play('pickup'); selected = null; }
            else if (b.id === 'close') selected = null;
            else if ((KINDS as string[]).includes(b.id)) pick = b.id as TowerKind;
          } else if (hover) {
            const tw = game.towerAt(hover[0], hover[1]);
            if (tw) { selected = tw; ctx.audio.play('click'); }
            else if (selected) selected = null;
            else if (game.canBuild(hover[0], hover[1])) {
              if (game.build(hover[0], hover[1], pick)) { ctx.audio.play('lock'); const [x, y] = px([hover[0] + 0.5, hover[1] + 0.5]); fx.emit({ x, y, count: 12, color: '#E7E5E4', speed: 2, life: 20 }); }
              else { ctx.audio.play('error'); api.juice.float(p.x, p.y, 'Málo zlata', herniPaleta.cervena, 14); }
            }
          }
        }
        stepOnce();
        if (fast) stepOnce();
      },
      draw(c, t) {
        c.fillStyle = '#1C1917';
        c.fillRect(0, 0, W, H);
        drawMap(c, game, t);
        const s = game.state;
        if (hover && !selected && game.canBuild(hover[0], hover[1])) {
          const r = TOWERS[pick].range * T;
          const [cx, cy] = px([hover[0] + 0.5, hover[1] + 0.5]);
          c.fillStyle = withAlpha('#FFFFFF', 0.12); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
          c.strokeStyle = s.gold >= TOWERS[pick].cost ? '#FFFFFF' : herniPaleta.cervena; c.lineWidth = 2;
          c.strokeRect(OX + hover[0] * T + 2, OY + hover[1] * T + 2, T - 4, T - 4);
        }
        if (selected) {
          const [cx, cy] = px([selected.x + 0.5, selected.y + 0.5]);
          c.strokeStyle = withAlpha(herniPaleta.zluta, 0.8); c.lineWidth = 2;
          c.beginPath(); c.arc(cx, cy, towerStats(selected).range * T, 0, Math.PI * 2); c.stroke();
        }
        for (const tw of s.towers) drawTower(c, tw, t);
        for (const e of s.enemies) {
          const [x, y] = px(pointAt(game.map.path, e.d));
          const r = ENEMIES[e.kind].size * T;
          const bob = Math.sin(t * 10 + e.id) * 2;
          c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.ellipse(x, y + r * 0.8, r, r * 0.35, 0, 0, Math.PI * 2); c.fill();
          c.fillStyle = e.slow > 0 ? '#7DD3FC' : ENEMY_COLOR[e.kind];
          c.beginPath(); c.ellipse(x, y + bob * 0.5, r, r * (0.9 + bob * 0.03), 0, 0, Math.PI * 2); c.fill();
          if (e.kind === 'stit' || e.kind === 'kral') { c.strokeStyle = '#E2E8F0'; c.lineWidth = 2; c.stroke(); }
          c.fillStyle = '#FFF'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.2, r * 0.18, 0, Math.PI * 2); c.arc(x + r * 0.3, y - r * 0.2, r * 0.18, 0, Math.PI * 2); c.fill();
          c.fillStyle = '#111'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.2, r * 0.08, 0, Math.PI * 2); c.arc(x + r * 0.35, y - r * 0.2, r * 0.08, 0, Math.PI * 2); c.fill();
          if (e.hp < e.maxHp) {
            c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x - r, y - r - 8, r * 2, 4);
            c.fillStyle = herniPaleta.zelena; c.fillRect(x - r, y - r - 8, (r * 2 * e.hp) / e.maxHp, 4);
          }
        }
        for (const sh of shots) {
          c.strokeStyle = withAlpha(sh.kind === 'blesk' ? '#E9D5FF' : sh.kind === 'mraz' ? '#BAE6FD' : sh.kind === 'kanon' ? '#1F2937' : '#FDE68A', sh.life / 10);
          c.lineWidth = sh.kind === 'blesk' ? 3 : 2;
          c.beginPath();
          let [lx, ly] = sh.from;
          c.moveTo(lx, ly);
          for (const [x, y] of sh.to) {
            if (sh.kind === 'blesk') { c.lineTo((lx + x) / 2 + Math.sin(t * 50 + x) * 6, (ly + y) / 2 + Math.cos(t * 50 + y) * 6); }
            c.lineTo(x, y); lx = x; ly = y;
            if (sh.kind !== 'blesk') break;
          }
          c.stroke();
        }
        fx.render(c);
        drawHeader(c, W, `${MAPS[mapIndex]!.name} · vlna ${s.wave}/${WAVES}`, `🪙 ${s.gold}   ❤ ${s.lives}`, ctx.theme);
        for (const b of buttons()) drawButton(c, b, ctx.theme);
        if (selected) {
          const st = towerStats(selected);
          c.fillStyle = ctx.theme.textMuted ?? '#CBD5E1';
          c.font = '500 12px Inter, system-ui, sans-serif';
          c.textAlign = 'left';
          c.fillText(`${TOWERS[selected.kind].name} ${selected.level}. úr. · poškození ${Math.round(st.damage)} · dosah ${st.range.toFixed(1)}`, 10, H - 56);
        } else if (s.wave === 0 && !s.waveActive) {
          c.fillStyle = '#E7E5E4';
          c.font = '600 14px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Postav věže u cesty, pak pusť vlnu.', W / 2, OY + GH * T - 12);
        }
      },
    };
  });
}

let attract: ObranaGame | null = null;
export function renderAttract(canvas: HTMLCanvasElement, t: number): void {
  const c = canvas.getContext('2d');
  if (!c) return;
  if (!attract || attract.state.over || (!attract.state.waveActive && attract.state.wave >= 3)) {
    attract = createObrana(0);
    attract.state.gold = 600;
    for (const [x, y, k] of [[3, 4, 'sip'], [5, 6, 'kanon'], [9, 5, 'mraz'], [11, 5, 'blesk'], [5, 3, 'sip'], [8, 8, 'sip']] as const) attract.build(x, y, k);
  }
  if (!attract.state.waveActive) attract.startWave();
  attract.step();
  c.save();
  c.scale(canvas.width / W, canvas.height / H);
  c.fillStyle = '#1C1917';
  c.fillRect(0, 0, W, H);
  drawMap(c, attract, t);
  for (const tw of attract.state.towers) drawTower(c, tw, t);
  for (const e of attract.state.enemies) {
    const [x, y] = pointAt(attract.map.path, e.d);
    c.fillStyle = ENEMY_COLOR[e.kind];
    c.beginPath(); c.arc(OX + x * T, OY + y * T, ENEMIES[e.kind].size * T, 0, Math.PI * 2); c.fill();
  }
  c.restore();
}

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints };
