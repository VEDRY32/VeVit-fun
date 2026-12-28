/**
 * Celá obrazovka a zámek orientace na telefonu.
 *
 * iPhone celou obrazovku pro stránku neumí a zámek orientace neumí žádný
 * iOS; tam se tlačítko neukáže, respektive hráč telefon otočí sám.
 */

type Orientation = 'any' | 'landscape' | 'portrait';
type LockableOrientation = ScreenOrientation & { lock?: (o: string) => Promise<void> };

export const canFullscreen = (): boolean => document.fullscreenEnabled === true;

export const isFullscreen = (): boolean => document.fullscreenElement != null;

/** Umí telefon hru otočit sám? Zámek funguje jen v celé obrazovce. */
export const canRotate = (): boolean =>
  canFullscreen() && typeof (screen.orientation as LockableOrientation | undefined)?.lock === 'function';

export async function enterFullscreen(orientation: Orientation): Promise<void> {
  try {
    if (!isFullscreen()) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    if (orientation !== 'any') await (screen.orientation as LockableOrientation).lock?.(orientation);
  } catch {
    // Prohlížeč odmítl; hra běží dál v okně.
  }
}

export async function leaveFullscreen(): Promise<void> {
  try {
    if (isFullscreen()) await document.exitFullscreen();
  } catch {
    // Už zavřeno.
  }
}
