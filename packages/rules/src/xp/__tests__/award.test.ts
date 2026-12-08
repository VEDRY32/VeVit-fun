import { describe, expect, it } from 'vitest';
import {
  BASE_XP_PER_MINUTE, DAILY_MODE_BONUS, FIRST_PLAY_BONUS, TIME_TOLERANCE_MS, computeRunXp,
  type RunXpInput, type RunXpState,
} from '../award.js';

const FRESH: RunXpState = { firstPlayDone: true, dailyModeDone: true };

/** Pětiminutový běh Sudoku s váhou 1.2 — nejčastější příklad v testech. */
const run = (patch: Partial<RunXpInput> = {}): RunXpInput => ({
  gameSlug: 'sudoku', mode: 'klasik', score: 1000, claimedMs: 300_000, elapsedMs: 300_000, overlapMs: 0, ...patch,
});

describe('XP za běh', () => {
  it('platí za čas podle váhy hry', () => {
    const result = computeRunXp(run(), FRESH);
    expect(result.qualifies).toBe(true);
    // 5 min × 10 XP × váha 1.2
    expect(result.parts.time).toBeCloseTo(5 * BASE_XP_PER_MINUTE * 1.2);
    expect(result.awarded).toBe(60);
  });

  it('neznámá hra a režim bez XP nedají nic', () => {
    expect(computeRunXp(run({ gameSlug: 'neexistuje' }), FRESH).reason).toBe('neznama-hra');
    expect(computeRunXp(run({ mode: 'editor' }), FRESH).reason).toBe('rezim-bez-xp');
  });

  it('nesmyslné vstupy se zamítnou', () => {
    for (const patch of [
      { score: Number.NaN }, { claimedMs: Number.POSITIVE_INFINITY }, { claimedMs: 0 },
      { elapsedMs: -5 }, { overlapMs: -1 }, { score: -1 },
    ]) {
      expect(computeRunXp(run(patch), FRESH).reason, JSON.stringify(patch)).toBe('neplatny-vstup');
    }
  });

  it('příliš krátký běh nic nedá a nespotřebuje jednorázové odměny', () => {
    const result = computeRunXp(run({ claimedMs: 5_000, elapsedMs: 5_000 }),
      { ...FRESH, firstPlayDone: false });
    expect(result.reason).toBe('kratky-beh');
    expect(result.awarded).toBe(0);
    expect(result.consumed.firstPlay).toBe(false);
  });

  it('hra, kde skóre znamená aktivitu, bez bodů nedá nic', () => {
    expect(computeRunXp(run({ gameSlug: 'mavnik', score: 0, claimedMs: 60_000, elapsedMs: 60_000 }), FRESH).reason)
      .toBe('bez-bodu');
    expect(computeRunXp(run({ gameSlug: 'mavnik', score: 4, claimedMs: 60_000, elapsedMs: 60_000 }), FRESH).qualifies)
      .toBe(true);
  });

  it('klient nemůže tvrdit víc času, než uplynulo', () => {
    // Tvrdí hodinu, ale od startu uběhly dvě minuty.
    const result = computeRunXp(run({ claimedMs: 3_600_000, elapsedMs: 120_000 }), FRESH);
    expect(result.creditedMs).toBe(120_000 + TIME_TOLERANCE_MS);
  });

  it('jeden běh se započítá nejvýš do stropu délky', () => {
    const hour = 3_600_000;
    const result = computeRunXp(run({ gameSlug: 'buchtarna', score: 99, claimedMs: hour, elapsedMs: hour }), FRESH);
    expect(result.creditedMs).toBe(10 * 60_000);
  });

  it('čas započítaný jiným během se nepočítá podruhé', () => {
    const half = computeRunXp(run({ overlapMs: 150_000 }), FRESH);
    expect(half.creditedMs).toBe(150_000);
    const none = computeRunXp(run({ overlapMs: 400_000 }), FRESH);
    expect(none.creditedMs).toBe(0);
    expect(none.awarded).toBe(0);
  });

  it('odměna za první hru jen jednou', () => {
    const first = computeRunXp(run(), { ...FRESH, firstPlayDone: false });
    expect(first.parts.firstPlay).toBe(FIRST_PLAY_BONUS);
    expect(first.consumed.firstPlay).toBe(true);
    expect(computeRunXp(run(), FRESH).parts.firstPlay).toBe(0);
  });

  it('odměna za denní výzvu jen v režimu `denni` a jednou za den', () => {
    const open = { ...FRESH, dailyModeDone: false };
    expect(computeRunXp(run({ mode: 'denni' }), open).parts.dailyMode).toBe(DAILY_MODE_BONUS);
    expect(computeRunXp(run({ mode: 'klasik' }), open).parts.dailyMode).toBe(0);
    expect(computeRunXp(run({ mode: 'denni' }), FRESH).parts.dailyMode).toBe(0);
  });

  it('žádný denní strop: stejný běh vyplatí stejně po sobě jdoucí běh', () => {
    // Výsledek nezávisí na tom, kolik hráč dnes už dostal.
    const first = computeRunXp(run(), FRESH);
    const hundredth = computeRunXp(run(), FRESH);
    expect(hundredth.awarded).toBe(first.awarded);
    expect(first.awarded).toBe(60);
  });

  it('výsledek je deterministický', () => {
    expect(computeRunXp(run(), FRESH)).toEqual(computeRunXp(run(), FRESH));
  });
});
