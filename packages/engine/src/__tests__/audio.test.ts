// @vitest-environment happy-dom

/** Hudba spuštěná dřív, než prohlížeč povolí zvuk, se nesmí ztratit. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudioBus } from '../audio/audio.js';
import type { Song } from '../audio/sequencer.js';

const song: Song = { id: 'test', bpm: 600, tracks: [] };
const started = vi.fn();

class FakeContext {
  state = 'running';
  currentTime = 0;
  destination = {};
  createGain() {
    return { gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} };
  }
  createBuffer() { return { copyToChannel() {} }; }
  createBufferSource() { return { playbackRate: { value: 1 }, connect() {}, start: started, stop() {} }; }
  close() { return Promise.resolve(); }
}

describe('hudba před povolením zvuku', () => {
  beforeEach(() => { started.mockClear(); vi.stubGlobal('AudioContext', FakeContext); });
  afterEach(() => vi.unstubAllGlobals());

  it('počká a spustí se při odemknutí, jen jednou', () => {
    const audio = createAudioBus();
    audio.playMusic(song);
    expect(started).not.toHaveBeenCalled();
    expect(audio.musicPosition()).toBeNull();
    audio.unlock();
    audio.unlock();
    expect(started).toHaveBeenCalledTimes(1);
    expect(audio.musicPosition()).toBe(0);
  });

  it('zastavená hudba se při odemknutí už nespustí', () => {
    const audio = createAudioBus();
    audio.playMusic(song);
    audio.stopMusic();
    audio.unlock();
    expect(started).not.toHaveBeenCalled();
  });

  it('nestažená nahrávka se nepřehraje', () => {
    const audio = createAudioBus();
    audio.unlock();
    expect(audio.playTrack('x.mp3', { offset: 0, loopSeconds: 1 })).toBe(false);
  });
});
