/**
 * Vlaštovka — kolize s bránou.
 *
 * Vlaštovka uletí za krok až 0,81, takže kontrola jen v koncové poloze by ji
 * přes tyč tlustou 0,6 pustila. Testuje se proto celá dráha kroku.
 */

export const VLASTOVKA_RULES_VERSION = 3;

/** Mezera mezi spodní a horní tyčí brány. */
export const GATE_GAP = 1.7;
/** Poloviční tloušťka tyče zvětšená o tělo vlaštovky (stejná v y i z). */
export const BAR_HALF = 0.3;

export interface FlightPoint { y: number; z: number }

/** Protne úsečka kroku čtverec tyče se středem (`y`, `z`)? */
function crossesBar(from: FlightPoint, to: FlightPoint, y: number, z: number): boolean {
  let enter = 0;
  let leave = 1;
  for (const [start, delta, center] of [
    [from.y, to.y - from.y, y],
    [from.z, to.z - from.z, z],
  ] as const) {
    const lo = center - BAR_HALF - start;
    const hi = center + BAR_HALF - start;
    if (Math.abs(delta) < 1e-9) {
      if (lo >= 0 || hi <= 0) return false;
      continue;
    }
    const a = lo / delta;
    const b = hi / delta;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    if (enter >= leave) return false;
  }
  return true;
}

/** Narazila vlaštovka během kroku do některé tyče brány s dolní tyčí ve výšce `gateY`? */
export function hitsGate(from: FlightPoint, to: FlightPoint, gateY: number, gateZ: number): boolean {
  return crossesBar(from, to, gateY, gateZ) || crossesBar(from, to, gateY + GATE_GAP, gateZ);
}
