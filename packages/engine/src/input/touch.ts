/**
 * Dotyk: směrový kříž, švihy a rozpoznání dotykového zařízení.
 *
 * Výpočty jsou čisté funkce bez DOM, aby se daly testovat; kreslení
 * tlačítek patří do `@vevit-games/ui`.
 */

export type Direction = 'left' | 'right' | 'up' | 'down';

/** Ovládá se zařízení hlavně prstem? Notebook s dotykovou obrazovkou a myší ne. */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

export interface PadOptions {
  /** Směry, které kříž nabízí. */
  dirs: readonly Direction[];
  /** Povolí dva směry naráz (doprava a nahoru). */
  diagonals?: boolean;
  /** Mrtvá zóna uprostřed kříže v pixelech. */
  deadZone: number;
}

const ANGLE: Record<Direction, number> = { right: 0, down: 90, left: 180, up: 270 };

/** Nejmenší rozdíl dvou úhlů ve stupních. */
const angleDiff = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/**
 * Které směry prst na kříži drží. `dx`, `dy` jsou od středu kříže.
 *
 * `previous` drží dosavadní směr o kus za hranou výseče: palec na rozhraní
 * dvou směrů by jinak mezi nimi kmital a figurka by šla cik-cak.
 */
export function padDirections(
  dx: number, dy: number, options: PadOptions, previous: readonly Direction[] = [],
): Direction[] {
  const { dirs, diagonals = false, deadZone } = options;
  const horizontal = dirs.every((d): boolean => d === 'left' || d === 'right');
  const vertical = dirs.every((d): boolean => d === 'up' || d === 'down');

  // Dvojice tlačítek: rozhoduje jen strana, na druhé ose nezáleží.
  if (horizontal || vertical) {
    const v = horizontal ? dx : dy;
    if (Math.abs(v) < Math.min(deadZone, 4)) return previous.filter((d) => dirs.includes(d));
    const dir: Direction = horizontal ? (v < 0 ? 'left' : 'right') : (v < 0 ? 'up' : 'down');
    return dirs.includes(dir) ? [dir] : [];
  }

  if (Math.hypot(dx, dy) < deadZone) return [];
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 360;
  const half = diagonals ? 67.5 : 45;
  const hits = dirs.filter((d) => angleDiff(angle, ANGLE[d]) <= half + (previous.includes(d) ? 8 : 0));
  if (diagonals || hits.length <= 1) return hits;
  // Bez diagonál vyhrává dosavadní směr, dokud z něj prst zřetelně nevyjede.
  const kept = hits.find((d) => previous.includes(d));
  return [kept ?? hits.reduce((a, b) => (angleDiff(angle, ANGLE[a]) <= angleDiff(angle, ANGLE[b]) ? a : b))];
}

export interface SwipeOptions {
  /** Jak daleko musí prst dojet, než se švih uzná (CSS px). */
  threshold?: number;
  /** Jedním tahem jde zatočit víckrát (had, bludiště). */
  repeat?: boolean;
}

export interface SwipeHandle {
  /** Byl poslední dotek švih? Hra podle toho pozná, že nemá brát i ťuknutí. */
  swiped(): boolean;
  destroy(): void;
}

/**
 * Švihy po herní ploše.
 *
 * Směr se hlásí hned, jak prst ujede `threshold`, ne až při zvednutí:
 * had by jinak zatočil o několik polí později. Každý prst se sleduje zvlášť,
 * takže dva hráči můžou švihat naráz.
 */
export function createSwipe(
  target: HTMLElement,
  onSwipe: (dir: Direction, start: { clientX: number; clientY: number }) => void,
  { threshold = 22, repeat = false }: SwipeOptions = {},
): SwipeHandle {
  interface Track { x: number; y: number; start: { clientX: number; clientY: number }; last: Direction | null }
  const tracks = new Map<number, Track>();
  let swiped = false;

  const onDown = (e: PointerEvent): void => {
    swiped = false;
    tracks.set(e.pointerId, {
      x: e.clientX, y: e.clientY, start: { clientX: e.clientX, clientY: e.clientY }, last: null,
    });
  };
  const onMove = (e: PointerEvent): void => {
    const track = tracks.get(e.pointerId);
    if (!track || (track.last && !repeat)) return;
    const dx = e.clientX - track.x;
    const dy = e.clientY - track.y;
    if (Math.hypot(dx, dy) < threshold) return;
    const dir: Direction = Math.abs(dx) > Math.abs(dy)
      ? (dx > 0 ? 'right' : 'left')
      : (dy > 0 ? 'down' : 'up');
    track.x = e.clientX;
    track.y = e.clientY;
    swiped = true;
    if (dir === track.last) return;
    track.last = dir;
    onSwipe(dir, track.start);
  };
  const onEnd = (e: PointerEvent): void => { tracks.delete(e.pointerId); };

  target.addEventListener('pointerdown', onDown);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onEnd);
  window.addEventListener('pointercancel', onEnd);
  return {
    swiped: () => swiped,
    destroy() {
      target.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    },
  };
}
