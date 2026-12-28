/**
 * Plynulý obraz mezi kroky logiky.
 *
 * Logika běží na 60 Hz, displej třeba na 144 Hz. Vykreslení proto dopočítá
 * polohu mezi minulým a současným krokem. Patří to jen do vykreslení —
 * pravidla o tom nevědí, takže se nezmění výsledek ani záznam hry.
 */

/** Poloha mezi krokem `from` a `to`; při větším skoku než `snap` (přesun, restart) se neprolíná. */
export function between(from: number, to: number, alpha: number, snap = Infinity): number {
  return Math.abs(to - from) > snap ? to : from + (to - from) * alpha;
}

/** Podíl dojezdu k cíli nezávislý na frekvenci displeje; `rate` je rychlost za sekundu. */
export function follow(rate: number, dt: number): number {
  return 1 - Math.exp(-rate * dt);
}
