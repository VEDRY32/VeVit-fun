import { describe, expect, it } from 'vitest';
import { composeSong, getSong, SONG_SPECS, CATEGORY_SONG, type SongName } from '../audio/songs.js';
import { renderSong } from '../audio/sequencer.js';
import { createLevelProgress } from '../progress.js';
import { createMemoryStorage } from '../storage.js';

describe('skladby', () => {
  it('stejný předpis dá stejnou skladbu', () => {
    const a = composeSong(SONG_SPECS.arkada);
    const b = composeSong(SONG_SPECS.arkada);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it('všechny stopy skladby mají stejnou délku (smyčka nesmí ujíždět)', () => {
    for (const name of Object.keys(SONG_SPECS) as SongName[]) {
      const song = getSong(name);
      const lengths = song.tracks.map((t) => t.notes.reduce((s, [, d]) => s + d, 0));
      expect(new Set(lengths).size, name).toBe(1);
    }
  });

  it('render dá konečné vzorky v rozsahu −1..1', () => {
    const samples = renderSong(getSong('klid'));
    expect(samples.length).toBeGreaterThan(1000);
    let max = 0;
    for (let i = 0; i < samples.length; i += 97) {
      expect(Number.isFinite(samples[i])).toBe(true);
      max = Math.max(max, Math.abs(samples[i]!));
    }
    expect(max).toBeLessThanOrEqual(1);
    expect(max).toBeGreaterThan(0.01);
  });

  it('každá kategorie má skladbu', () => {
    for (const cat of ['logika', 'arkady', 'akce', 'spolu', 'karty']) {
      expect(SONG_SPECS[CATEGORY_SONG[cat]!]).toBeDefined();
    }
  });
});

describe('postup v úrovních', () => {
  it('dokončení odemkne další úroveň a hvězdičky se nezhorší', () => {
    const p = createLevelProgress(createMemoryStorage(), 5);
    expect(p.isUnlocked(0)).toBe(true);
    expect(p.isUnlocked(1)).toBe(false);
    p.complete(0, 3);
    expect(p.isUnlocked(1)).toBe(true);
    p.complete(0, 1);
    expect(p.get().stars[0]).toBe(3);
    expect(p.get().last).toBe(1);
  });

  it('poslední úroveň nepřeteče', () => {
    const p = createLevelProgress(createMemoryStorage(), 2);
    p.complete(1, 2);
    expect(p.get().unlocked).toBe(1);
    expect(p.totalStars()).toBe(2);
  });

  it('počáteční odemčení', () => {
    const p = createLevelProgress(createMemoryStorage(), 10, 3);
    expect(p.isUnlocked(2)).toBe(true);
    expect(p.isUnlocked(3)).toBe(false);
  });
});
