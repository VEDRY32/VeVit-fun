/**
 * Nahrávky Rytmoskoku. Všechny jsou upravené přesně na `BPM` z pravidel,
 * začínají na první dobu taktu a opakují se po celých taktech, takže poloha
 * ve skladbě jde spočítat z doby ve hře. Zdroje a licence: THIRD_PARTY.md.
 */

import { BPM } from '@vevit-games/rules/rytmoskok';

export interface Skladba { name: string; author: string; url: string; bars: number }

const author = 'Tricks & Traps';
export const SKLADBY: readonly Skladba[] = [
  { name: 'Flying Temple', author, url: new URL('./hudba/flying-temple.mp3', import.meta.url).href, bars: 32 },
  { name: 'Ascend', author, url: new URL('./hudba/ascend.mp3', import.meta.url).href, bars: 32 },
  { name: 'Drama', author, url: new URL('./hudba/drama.mp3', import.meta.url).href, bars: 32 },
  { name: 'Lost Utopia', author, url: new URL('./hudba/lost-utopia.mp3', import.meta.url).href, bars: 32 },
];

export const beatsToSeconds = (beats: number): number => (beats * 60) / BPM;

/** O kolik sekund se hudba smí rozejít s hrou, než se srovná. */
export const MAX_DRIFT = 0.06;
export const needsSync = (position: number | null, beats: number): boolean =>
  position === null || Math.abs(position - beatsToSeconds(beats)) > MAX_DRIFT;
