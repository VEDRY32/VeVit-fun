/**
 * Obrana věže — vyber věž dole a ťukni na volné pole. Ťuknutím na věž ji
 * vybereš: vylepšit / prodat. „Vlna!" pustí další vlnu, ×2 zrychlí čas.
 */

import {
  mountCanvasGame, drawHeader, drawButton, clickedButton, createParticles, createMotion, herniPaleta, withAlpha,
  type CanvasButton, type GameContext, type GameInstance, type GameModule, type Keymap, type TouchControls,
} from '@vevit-games/engine';
import {
  createObrana, ENEMIES, GH, GW, MAPS, pointAt, sellValue, START_LIVES, TOWERS, towerStats, upgradeCost, WAVES,
  type ObranaGame, type TargetMode, type Tower, type TowerKind,
} from '@vevit-games/rules/obrana-veze';
import { manifest } from './manifest.js';
import { drawBolt, drawEnemy, drawMap, drawShot, drawTower, drawTowerFor, ENEMY_COLOR, OX, OY, T } from './render.js';

export { manifest };

const W = 720;
const H = 540;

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
const MODE_LABEL: Record<TargetMode, string> = { prvni: 'První', posledni: 'Poslední', nejsilnejsi: 'Nejsilnější', nejblizsi: 'Nejbližší' };

export function mount(el: HTMLElement, ctx: GameContext): GameInstance {
  return mountCanvasGame(el, ctx, { width: W, height: H }, (api) => {
    let mapIndex = Math.min(MAPS.length - 1, ctx.startLevel ?? 0);
    let game = createObrana(mapIndex);
    const fx = createParticles(ctx.rng.fork('fx'), 400);
    let pick: TowerKind = 'sip';
    let selected: Tower | null = null;
    let fast = false;
    let bolts: { pts: [number, number][]; life: number; seed: number }[] = [];
    let scars: { x: number; y: number; life: number }[] = [];
    const motion = createMotion(ctx.theme.reducedMotion);
    let health = new Map<number, number>();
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
          { id: 'mode', label: `Cíl: ${MODE_LABEL[selected.mode]}`, x: 336, y, w: 164, h: 40 },
          ...right,
        ];
      }
      return [
        ...KINDS.map((k, i) => ({ id: k, label: `${TOWERS[k].name.slice(0, 6)} ${TOWERS[k].cost}`, x: 10 + i * 124, y, w: 118, h: 40, active: pick === k })),
        ...right,
      ];
    };

    const stepOnce = (): void => {
      const events = game.step();
      const s = game.state;
      for (const e of s.enemies) if ((health.get(e.id) ?? e.hp) > e.hp) motion.play(`rana${e.id}`, 0.16);
      health = new Map(s.enemies.map((e) => [e.id, e.hp]));
      for (const ev of events) {
        if (ev.type === 'strela') {
          motion.play(`raz${ev.from[0]},${ev.from[1]}`, ev.kind === 'kanon' ? 0.35 : 0.22);
          if (ev.kind === 'blesk') { const [x, y] = px(ev.from); bolts.push({ pts: [[x, y - 30], ...ev.to.map(px)], life: 1, seed: s.tick }); ctx.audio.play('clear', 1.6); }
          else ctx.audio.play(ev.kind === 'kanon' ? 'shoot' : 'whoosh', ev.kind === 'kanon' ? 0.7 : 1.5);
        }
        if (ev.type === 'dopad') {
          const [x, y] = px(ev.at);
          if (ev.kind === 'kanon') {
            fx.emit({ x, y, count: 18, color: herniPaleta.oranzova, speed: 3, life: 26, size: 8, gravity: 0.02, shape: 'kruh', glow: true });
            fx.emit({ x, y, count: 12, color: '#57534E', speed: 3, life: 36, size: 6, gravity: 0.2, shape: 'ulomek' });
            scars.push({ x, y, life: 1 }); ctx.audio.play('explode', 1.2); api.juice.shake(2.5, 0.12);
          } else fx.emit({ x, y, count: ev.kind === 'mraz' ? 9 : 4, color: ev.kind === 'mraz' ? '#BAE6FD' : '#FDE68A', speed: 1.8, life: 18, size: 4, gravity: 0.04, shape: 'jiskra' });
        }
        if (ev.type === 'zabit') {
          const [x, y] = px(ev.at);
          fx.emit({ x, y, count: ev.kind === 'kral' ? 60 : 12, color: ENEMY_COLOR[ev.kind], speed: 2.8, life: 34, size: 7, gravity: 0.16, shape: 'kruh' });
          ctx.audio.play('coin', ev.kind === 'kral' ? 0.7 : 1.2);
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
        bolts = bolts.filter((b) => (b.life -= 0.08) > 0);
        scars = scars.filter((b) => (b.life -= 0.004) > 0);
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
            else if (b.id === 'mode' && selected) { game.cycleMode(selected.x, selected.y); ctx.audio.play('click'); }
            else if ((KINDS as string[]).includes(b.id)) pick = b.id as TowerKind;
          } else if (hover) {
            const tw = game.towerAt(hover[0], hover[1]);
            if (tw) { selected = tw; ctx.audio.play('click'); }
            else if (selected) selected = null;
            else if (game.canBuild(hover[0], hover[1])) {
              if (game.build(hover[0], hover[1], pick)) { ctx.audio.play('place'); motion.play(`stavba${hover[0]},${hover[1]}`, 0.3); const [x, y] = px([hover[0] + 0.5, hover[1] + 0.5]); fx.emit({ x, y: y + 12, count: 16, color: '#D6C7A5', speed: 2.2, life: 26, size: 7, gravity: -0.01, shape: 'kruh' }); }
              else { ctx.audio.play('error'); api.juice.float(p.x, p.y, 'Málo zlata', herniPaleta.cervena, 14); }
            }
          }
        }
        stepOnce();
        if (fast) stepOnce();
      },
      draw(c, t, { alpha, dt }) {
        motion.tick(dt);
        c.fillStyle = '#1C1917';
        c.fillRect(0, 0, W, H);
        drawMap(c, game.map, mapIndex, t);
        const s = game.state;
        for (const q of scars) { c.fillStyle = `rgba(30,20,10,${q.life * 0.35})`; c.beginPath(); c.ellipse(q.x, q.y + 3, 19, 11, 0, 0, Math.PI * 2); c.fill(); }
        // Během stavění se ukáže mřížka volných polí.
        if (hover && !selected && ctx.input.pointer.x > 0) { c.fillStyle = 'rgba(255,255,255,0.07)'; for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (game.canBuild(x, y)) c.fillRect(OX + x * T + 1, OY + y * T + 1, T - 2, T - 2); }
        if (hover && !selected && game.canBuild(hover[0], hover[1])) {
          const r = TOWERS[pick].range * T;
          const [cx, cy] = px([hover[0] + 0.5, hover[1] + 0.5]);
          c.fillStyle = withAlpha('#FFFFFF', 0.12); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
          c.strokeStyle = s.gold >= TOWERS[pick].cost ? '#FFFFFF' : herniPaleta.cervena; c.lineWidth = 2;
          c.setLineDash([6, 5]); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke(); c.setLineDash([]);
          c.beginPath(); c.roundRect(OX + hover[0] * T + 2, OY + hover[1] * T + 2, T - 4, T - 4, 7); c.stroke();
          c.save(); c.globalAlpha = 0.6; drawTower(c, pick, cx, cy, 1, 0, 0, t); c.restore();
        }
        if (selected) {
          const [cx, cy] = px([selected.x + 0.5, selected.y + 0.5]);
          c.fillStyle = withAlpha(herniPaleta.zluta, 0.1); c.beginPath(); c.arc(cx, cy, towerStats(selected).range * T, 0, Math.PI * 2); c.fill();
          c.strokeStyle = withAlpha(herniPaleta.zluta, 0.8); c.lineWidth = 2;
          c.beginPath(); c.arc(cx, cy, towerStats(selected).range * T, 0, Math.PI * 2); c.stroke();
        }
        // Věže a nepřátelé společně odshora dolů, ať se správně překrývají.
        const back = s.waveActive && between === 0 ? alpha - 1 : 0;
        const cast = [
          ...s.towers.map((tw) => ({ y: (tw.y + 0.5) * T + OY, draw: () => {
            const pop = `stavba${tw.x},${tw.y}`, shot = `raz${tw.x + 0.5},${tw.y + 0.5}`;
            const [cx, cy] = px([tw.x + 0.5, tw.y + 0.5]);
            c.save();
            if (motion.running(pop)) { const k = 1 + Math.sin(motion.t(pop) * Math.PI) * 0.18; c.translate(cx, cy + 14); c.scale(2 - k, k); c.translate(-cx, -cy - 14); }
            drawTowerFor(c, tw, motion.running(shot) ? 1 - motion.t(shot) : 0, t);
            c.restore();
          } })),
          ...s.enemies.map((e) => {
            const pace = ENEMIES[e.kind].speed * (e.slow > 0 ? 0.5 : 1) * (fast ? 2 : 1);
            const at = Math.max(0, e.d + pace * back);
            const [x, y] = px(pointAt(game.map.path, at));
            const [nx] = px(pointAt(game.map.path, at + 0.1));
            return { y, draw: () => {
              const r = ENEMIES[e.kind].size * T;
              drawEnemy(c, e.kind, x, y, e.id, e.slow > 0, motion.running(`rana${e.id}`) ? 1 - motion.t(`rana${e.id}`) : 0, nx < x - 0.01 ? -1 : 1, t);
              if (e.hp >= e.maxHp) return;
              c.fillStyle = 'rgba(8,10,20,0.7)'; c.beginPath(); c.roundRect(x - r - 1, y - r * 1.5 - 9, r * 2 + 2, 6, 3); c.fill();
              c.fillStyle = e.hp / e.maxHp > 0.4 ? herniPaleta.zelena : herniPaleta.oranzova; c.beginPath(); c.roundRect(x - r, y - r * 1.5 - 8, Math.max(3, (r * 2 * e.hp) / e.maxHp), 4, 2); c.fill();
            } };
          }),
        ].sort((a, b) => a.y - b.y);
        for (const o of cast) o.draw();
        for (const sh of s.shots) drawShot(c, sh, 0);
        for (const b of bolts) drawBolt(c, b.pts, b.life, b.seed);
        fx.render(c, alpha);
        drawHeader(c, W, `${MAPS[mapIndex]!.name} · vlna ${s.wave}/${WAVES}`, `🪙 ${s.gold}   ❤ ${s.lives}`, ctx.theme);
        for (const b of buttons()) drawButton(c, b, ctx.theme);
        if (selected) {
          const st = towerStats(selected);
          c.fillStyle = 'rgba(8,10,20,0.75)'; c.beginPath(); c.roundRect(10, H - 82, 330, 24, 7); c.fill();
          c.fillStyle = '#E2E8F0';
          c.font = '500 12px Inter, system-ui, sans-serif';
          c.textAlign = 'left';
          c.fillText(`${TOWERS[selected.kind].name} ${selected.level}. úr. · poškození ${Math.round(st.damage)} · dosah ${st.range.toFixed(1)}`, 20, H - 66);
        } else if (s.wave === 0 && !s.waveActive) {
          c.fillStyle = 'rgba(8,10,20,0.6)'; c.beginPath(); c.roundRect(W / 2 - 150, OY + GH * T - 34, 300, 28, 9); c.fill();
          c.fillStyle = '#ffffff';
          c.font = '600 14px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.fillText('Postav věže u cesty, pak pusť vlnu.', W / 2, OY + GH * T - 15);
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
  attract.step();
  const scale = Math.max(canvas.width / W, canvas.height / (GH * T));
  c.save();
  c.scale(scale, scale);
  c.translate(-(W - canvas.width / scale) / 2, -OY);
  drawMap(c, attract.map, 0, t);
  const map = attract.map;
  const cast = [
    ...attract.state.towers.map((tw) => ({ y: OY + (tw.y + 0.5) * T, draw: () => drawTowerFor(c, tw, Math.max(0, 1 - (towerStats(tw).cooldown - tw.cd) / 12) * (tw.cd > 0 ? 1 : 0), t) })),
    ...attract.state.enemies.map((e) => {
      const [x, y] = pointAt(map.path, e.d);
      const [nx] = pointAt(map.path, e.d + 0.1);
      return { y: OY + y * T, draw: () => drawEnemy(c, e.kind, OX + x * T, OY + y * T, e.id, e.slow > 0, 0, nx < x - 0.001 ? -1 : 1, t) };
    }),
  ].sort((a, b) => a.y - b.y);
  for (const o of cast) o.draw();
  for (const sh of attract.state.shots) drawShot(c, sh, 0);
  c.restore();
}

export const hintAnchor = 'vpravo-nahore' as const;

export const module_: GameModule = { manifest, mount, renderAttract, keymap, controlHints, touchControls, touchHints, hintAnchor };
