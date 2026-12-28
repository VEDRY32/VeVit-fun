/**
 * Zvuková sběrnice — efekty (ZzFX) a procedurální hudba ve dvou samostatných
 * kanálech s vlastní hlasitostí.
 *
 * AudioContext se vytváří až při první interakci hráče: prohlížeče ho jinak
 * nechají v suspended stavu a první zvuk by se ztratil.
 */

import { zzfxGenerate, SFX, ZZFX_SAMPLE_RATE, type SfxName, type ZzfxParams } from './zzfx.js';
import type { Song } from './sequencer.js';
import { renderSong } from './sequencer.js';

export interface AudioSettings {
  master: number;
  sfx: number;
  music: number;
  muted: boolean;
}

export interface AudioBus {
  /** Přehraje efekt z knihovny. `rate` mění výšku (1 = původní). */
  play(name: SfxName, rate?: number): void;
  /** Přehraje vlastní parametry — pro zvuky specifické pro jednu hru. */
  playCustom(params: ZzfxParams, rate?: number): void;
  /** Dokud prohlížeč zvuk nepovolí, skladba počká a spustí se při `unlock`. */
  playMusic(song: Song, loop?: boolean): void;
  /** Stáhne a dekóduje nahrávku. `false` = nepovedlo se (třeba bez sítě). */
  loadTrack(url: string): Promise<boolean>;
  /**
   * Pustí staženou nahrávku od `offset` sekund a po `loopSeconds` ji opakuje.
   * `false` = ještě není stažená nebo prohlížeč zvuk nepovolil.
   */
  playTrack(url: string, options: { offset: number; loopSeconds: number }): boolean;
  /** Kolik sekund hudby už uběhlo (počítá se i `offset`), `null` = nehraje. */
  musicPosition(): number | null;
  stopMusic(fadeMs?: number): void;
  setSettings(settings: Partial<AudioSettings>): void;
  getSettings(): AudioSettings;
  /** Zavolat z posluchače první interakce (klik, klávesa, dotyk). */
  unlock(): void;
  readonly unlocked: boolean;
  destroy(): void;
}

const DEFAULT_SETTINGS: AudioSettings = { master: 0.8, sfx: 0.9, music: 0.5, muted: false };

export function createAudioBus(initial: Partial<AudioSettings> = {}): AudioBus {
  const settings: AudioSettings = { ...DEFAULT_SETTINGS, ...initial };

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let sfxGain: GainNode | null = null;
  let musicGain: GainNode | null = null;
  let musicSource: AudioBufferSourceNode | null = null;
  /**
   * Vlastní uzel jen na doznívání skladby. Kdyby se fadovalo přímo
   * `musicGain`, další skladba spuštěná během doznívání by začala na
   * hlasitosti klesající k nule a pak by hlasitost skokem naskočila.
   */
  let musicFade: GainNode | null = null;
  /** Čas zvukových hodin, kdy by hrající skladba začínala od nuly. */
  let musicStart = 0;
  /** Skladba, která čeká, až prohlížeč zvuk povolí. */
  let waiting: { song: Song; loop: boolean } | null = null;
  const tracks = new Map<string, AudioBuffer>();

  // Vygenerované efekty se cachují — přepočítávat je při každém výstřelu
  // by na mobilu shazovalo snímkovou frekvenci.
  const bufferCache = new Map<string, AudioBuffer>();

  const ensureContext = (): AudioContext | null => {
    if (ctx) return ctx;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor({ sampleRate: ZZFX_SAMPLE_RATE });
    masterGain = ctx.createGain();
    sfxGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain.connect(masterGain);
    musicGain.connect(masterGain);
    masterGain.connect(ctx.destination);
    applyGains();
    return ctx;
  };

  const applyGains = (): void => {
    if (!masterGain || !sfxGain || !musicGain) return;
    masterGain.gain.value = settings.muted ? 0 : settings.master;
    sfxGain.gain.value = settings.sfx;
    musicGain.gain.value = settings.music;
  };

  const toBuffer = (key: string, samples: Float32Array<ArrayBuffer>): AudioBuffer | null => {
    const audioCtx = ensureContext();
    if (!audioCtx) return null;
    const cached = bufferCache.get(key);
    if (cached) return cached;
    const buffer = audioCtx.createBuffer(1, samples.length, ZZFX_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    bufferCache.set(key, buffer);
    return buffer;
  };

  const playBuffer = (buffer: AudioBuffer, gain: GainNode, rate: number, loop = false): AudioBufferSourceNode | null => {
    const audioCtx = ensureContext();
    if (!audioCtx || audioCtx.state === 'closed') return null;
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.loop = loop;
    source.connect(gain);
    source.start();
    return source;
  };

  const stopMusic = (fadeMs = 300): void => {
    waiting = null;
    if (!musicSource || !ctx) return;
    const source = musicSource;
    const fade = musicFade;
    musicSource = null;
    musicFade = null;

    const stop = (): void => {
      try {
        source.stop();
      } catch {
        // zdroj už skončil sám
      }
      fade?.disconnect();
    };

    // Tvrdé zastavení lupne — vyfadeujeme a teprve pak zastavíme.
    if (!fade || fadeMs <= 0) {
      stop();
      return;
    }
    fade.gain.setValueAtTime(fade.gain.value, ctx.currentTime);
    fade.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + fadeMs / 1000);
    window.setTimeout(stop, fadeMs);
  };

  const playMusic = (song: Song, loop = true): void => {
    // Předchozí skladba končí hned; dvě hudby přes sebe jsou vždycky chyba.
    stopMusic(0);
    if (!ctx || !musicGain) {
      waiting = { song, loop };
      return;
    }
    const buffer = toBuffer(`song:${song.id}`, renderSong(song));
    if (!buffer) return;
    const fade = ctx.createGain();
    fade.connect(musicGain);
    musicFade = fade;
    musicStart = ctx.currentTime;
    musicSource = playBuffer(buffer, fade, 1, loop);
  };

  return {
    play(name, rate = 1) {
      if (settings.muted || !ctx || !sfxGain) return;
      const buffer = toBuffer(`sfx:${name}`, zzfxGenerate(SFX[name]));
      if (buffer) playBuffer(buffer, sfxGain, rate);
    },

    playCustom(params, rate = 1) {
      if (settings.muted || !ctx || !sfxGain) return;
      const buffer = toBuffer(`custom:${params.join(',')}`, zzfxGenerate(params));
      if (buffer) playBuffer(buffer, sfxGain, rate);
    },

    playMusic,

    async loadTrack(url) {
      if (tracks.has(url)) return true;
      try {
        const response = await fetch(url);
        if (!response.ok) return false;
        // Offline kontext umí dekódovat i dřív, než hráč zvuk povolí.
        const decoder = new OfflineAudioContext(1, 1, ZZFX_SAMPLE_RATE);
        tracks.set(url, await decoder.decodeAudioData(await response.arrayBuffer()));
        return true;
      } catch {
        return false;
      }
    },

    playTrack(url, { offset, loopSeconds }) {
      const buffer = tracks.get(url);
      if (!buffer || !ctx || !musicGain || ctx.state !== 'running') return false;
      stopMusic(0);
      const fade = ctx.createGain();
      fade.gain.setValueAtTime(0, ctx.currentTime);
      fade.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.02);
      fade.connect(musicGain);
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopEnd = loopSeconds;
      source.connect(fade);
      source.start(0, offset % loopSeconds);
      musicFade = fade;
      musicSource = source;
      musicStart = ctx.currentTime - offset;
      return true;
    },

    musicPosition: () => (musicSource && ctx ? ctx.currentTime - musicStart : null),

    stopMusic,

    setSettings(next) {
      Object.assign(settings, next);
      applyGains();
    },
    getSettings: () => ({ ...settings }),

    unlock() {
      const audioCtx = ensureContext();
      if (audioCtx?.state === 'suspended') void audioCtx.resume();
      if (waiting) playMusic(waiting.song, waiting.loop);
    },
    get unlocked() {
      return ctx?.state === 'running';
    },

    destroy() {
      stopMusic(0);
      bufferCache.clear();
      tracks.clear();
      void ctx?.close();
      ctx = null;
      masterGain = null;
      sfxGain = null;
      musicGain = null;
    },
  };
}

/** Tichá sběrnice pro headless běh (validace replaye na serveru, testy). */
export function createSilentAudioBus(): AudioBus {
  const settings: AudioSettings = { ...DEFAULT_SETTINGS, muted: true };
  return {
    play() {},
    playCustom() {},
    playMusic() {},
    loadTrack: () => Promise.resolve(false),
    playTrack: () => false,
    musicPosition: () => null,
    stopMusic() {},
    setSettings(next) {
      Object.assign(settings, next);
    },
    getSettings: () => ({ ...settings }),
    unlock() {},
    unlocked: false,
    destroy() {},
  };
}
