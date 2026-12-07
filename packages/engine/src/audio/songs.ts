/**
 * Knihovna procedurálních skladeb.
 *
 * Skladby nejsou nahrávky, ale krátký předpis (tónina, akordy, styl), ze
 * kterého `composeSong` deterministicky poskládá stopy pro sekvencer.
 * Melodie se „vymýšlí" z jednoduchého generátoru se seedem — stejný předpis
 * dá vždy stejnou skladbu, takže se dá testovat a cachovat.
 */

import { INSTRUMENTS, REST, type Instrument, type Note, type Song, type Track } from './sequencer.js';

export type SongStyle = 'klid' | 'arkada' | 'akce' | 'hrava' | 'salon' | 'napeti';

export interface SongSpec {
  id: string;
  bpm: number;
  /** Základní tón v půltónech od A4 (např. -9 = C4). */
  root: number;
  scale: 'dur' | 'moll';
  /** Stupně stupnice (0 = tónika) — jeden akord na takt. */
  progression: number[];
  style: SongStyle;
  /** Kolikrát se progrese zopakuje (druhý průchod má jinou melodii). */
  repeats?: number;
  seed: number;
}

const SCALES: Record<SongSpec['scale'], number[]> = {
  dur: [0, 2, 4, 5, 7, 9, 11],
  moll: [0, 2, 3, 5, 7, 8, 10],
};

const KICK: Instrument = { wave: 'sine', attack: 0.001, decay: 0.12, sustain: 0, release: 0.05, volume: 0.55 };
const HAT: Instrument = { wave: 'noise', attack: 0.001, decay: 0.025, sustain: 0, release: 0.02, volume: 0.1 };
const BELL: Instrument = { wave: 'sine', attack: 0.004, decay: 0.4, sustain: 0.15, release: 0.3, volume: 0.22, detune: 3 };
const SOFT_LEAD: Instrument = { wave: 'triangle', attack: 0.01, decay: 0.12, sustain: 0.45, release: 0.15, volume: 0.22 };

/** Malý deterministický generátor — jen pro skládání, ne pro herní logiku. */
function lcg(seed: number): () => number {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

/** Tón stupnice s přetečením do další oktávy. */
function degreeToSemitone(spec: SongSpec, degree: number, octave = 0): number {
  const scale = SCALES[spec.scale];
  const len = scale.length;
  const oct = Math.floor(degree / len);
  const idx = ((degree % len) + len) % len;
  return spec.root + scale[idx]! + (oct + octave) * 12;
}

/** Trojzvuk na stupni (1., 3., 5.). */
function triad(spec: SongSpec, degree: number, octave = 0): number[] {
  return [0, 2, 4].map((d) => degreeToSemitone(spec, degree + d, octave));
}

interface StyleDef {
  lead: Instrument;
  /** Délky not melodie v šestnáctinách, cyklí se. */
  rhythm: number[];
  bass: number[];
  drums: boolean;
  hats: boolean;
  pad: boolean;
  arp: boolean;
  leadOctave: number;
}

const STYLES: Record<SongStyle, StyleDef> = {
  klid: { lead: BELL, rhythm: [4, 4, 8], bass: [16], drums: false, hats: false, pad: true, arp: false, leadOctave: 1 },
  arkada: { lead: INSTRUMENTS.lead!, rhythm: [2, 2, 4, 2, 2, 4], bass: [2, 2, 2, 2, 2, 2, 2, 2], drums: true, hats: true, pad: false, arp: true, leadOctave: 1 },
  akce: { lead: INSTRUMENTS.lead!, rhythm: [2, 2, 2, 2, 4, 4], bass: [1, 1, 2, 1, 1, 2, 1, 1, 2, 2, 2], drums: true, hats: true, pad: true, arp: false, leadOctave: 0 },
  hrava: { lead: INSTRUMENTS.pluck!, rhythm: [2, 2, 2, 4, 2, 4], bass: [4, 4, 4, 4], drums: true, hats: false, pad: false, arp: true, leadOctave: 1 },
  salon: { lead: SOFT_LEAD, rhythm: [6, 2, 4, 4], bass: [4, 4, 4, 4], drums: false, hats: true, pad: true, arp: false, leadOctave: 1 },
  napeti: { lead: SOFT_LEAD, rhythm: [8, 8], bass: [2, 2, 2, 2, 2, 2, 2, 2], drums: true, hats: false, pad: true, arp: false, leadOctave: 0 },
};

/** Vyplní takt (16 šestnáctin) opakováním rytmického vzoru. */
function fillBar(pattern: number[], make: (i: number, dur: number) => Note): Note[] {
  const out: Note[] = [];
  let used = 0;
  let i = 0;
  while (used < 16) {
    const dur = Math.min(pattern[i % pattern.length]!, 16 - used);
    out.push(make(i, dur));
    used += dur;
    i++;
  }
  return out;
}

export function composeSong(spec: SongSpec): Song {
  const style = STYLES[spec.style];
  const rand = lcg(spec.seed);
  const repeats = spec.repeats ?? 2;

  const lead: Note[] = [];
  const bass: Note[] = [];
  const pad: Note[][] = [[], [], []];
  const arp: Note[] = [];
  const kick: Note[] = [];
  const hats: Note[] = [];

  // Melodie se drží blízko akordu: krok o stupeň nahoru/dolů, občas skok na akordový tón.
  let melodyDegree = 4;

  for (let pass = 0; pass < repeats; pass++) {
    for (const chord of spec.progression) {
      const chordTones = [chord, chord + 2, chord + 4];

      lead.push(...fillBar(style.rhythm, (i, dur) => {
        if (pass === 0 && i === 0 && rand() < 0.15) return [REST, dur];
        const r = rand();
        if (r < 0.35) melodyDegree = chordTones[Math.floor(rand() * 3)]! + 7 * Math.round(melodyDegree / 7 - chord / 7);
        else if (r < 0.7) melodyDegree += 1;
        else melodyDegree -= 1;
        // Melodie nesmí utéct mimo zpěvný rozsah.
        if (melodyDegree > 11) melodyDegree -= 4;
        if (melodyDegree < 0) melodyDegree += 4;
        const velocity = i === 0 ? 1 : 0.75 + rand() * 0.2;
        return [degreeToSemitone(spec, melodyDegree, style.leadOctave - 1), dur, velocity];
      }));

      const root = degreeToSemitone(spec, chord, -2);
      bass.push(...fillBar(style.bass, (i) => {
        const dur = style.bass[i % style.bass.length]!;
        // Basa střídá základ a kvintu, ať nestojí na místě.
        const note = i % 4 === 2 ? degreeToSemitone(spec, chord + 4, -2) : root;
        return [note, dur, i % 2 === 0 ? 1 : 0.8];
      }));

      if (style.pad) {
        triad(spec, chord, -1).forEach((n, v) => pad[v]!.push([n, 16, 0.7]));
      }

      if (style.arp) {
        const tones = triad(spec, chord, 0);
        for (let s = 0; s < 8; s++) arp.push([tones[s % 3]! + (s >= 4 ? 12 : 0), 2, 0.55]);
      }

      if (style.drums) {
        const pattern = spec.style === 'napeti' ? [8, 8] : [4, 4, 4, 4];
        for (const d of pattern) kick.push([-33, d, 1]);
      }
      if (style.hats) {
        for (let s = 0; s < 8; s++) hats.push([24, 2, s % 2 === 0 ? 0.5 : 1]);
      }
    }
  }

  const tracks: Track[] = [
    { instrument: style.lead, notes: lead },
    { instrument: INSTRUMENTS.bass!, notes: bass },
  ];
  if (style.pad) for (const voice of pad) tracks.push({ instrument: INSTRUMENTS.pad!, notes: voice });
  if (style.arp) tracks.push({ instrument: INSTRUMENTS.pluck!, notes: arp });
  if (style.drums) tracks.push({ instrument: KICK, notes: kick });
  if (style.hats) tracks.push({ instrument: HAT, notes: hats });

  return { id: spec.id, bpm: spec.bpm, tracks };
}

/** Předpisy skladeb portálu. Výchozí skladba se volí podle kategorie hry. */
export const SONG_SPECS = {
  klid: { id: 'klid', bpm: 84, root: -9, scale: 'dur', progression: [0, 5, 3, 4], style: 'klid', seed: 11 },
  arkada: { id: 'arkada', bpm: 132, root: -7, scale: 'dur', progression: [0, 4, 5, 3], style: 'arkada', seed: 23 },
  akce: { id: 'akce', bpm: 144, root: -5, scale: 'moll', progression: [0, 5, 6, 4], style: 'akce', seed: 37 },
  hrava: { id: 'hrava', bpm: 116, root: -4, scale: 'dur', progression: [0, 3, 4, 0], style: 'hrava', seed: 41 },
  salon: { id: 'salon', bpm: 92, root: -2, scale: 'dur', progression: [0, 5, 1, 4], style: 'salon', seed: 53 },
  napeti: { id: 'napeti', bpm: 100, root: -12, scale: 'moll', progression: [0, 0, 5, 4], style: 'napeti', seed: 67 },
  vesmir: { id: 'vesmir', bpm: 120, root: -10, scale: 'moll', progression: [0, 3, 5, 4], style: 'arkada', seed: 71 },
  rytmus: { id: 'rytmus', bpm: 128, root: -8, scale: 'moll', progression: [0, 6, 5, 4], style: 'akce', seed: 83 },
} satisfies Record<string, SongSpec>;

export type SongName = keyof typeof SONG_SPECS;

const songCache = new Map<string, Song>();

/** Skladba podle jména; skládá se jen jednou. */
export function getSong(name: SongName): Song {
  let song = songCache.get(name);
  if (!song) {
    song = composeSong(SONG_SPECS[name]);
    songCache.set(name, song);
  }
  return song;
}

/** Výchozí skladba pro kategorii hry. */
export const CATEGORY_SONG: Record<string, SongName> = {
  logika: 'klid',
  arkady: 'arkada',
  akce: 'akce',
  spolu: 'hrava',
  karty: 'salon',
  original: 'hrava',
};
