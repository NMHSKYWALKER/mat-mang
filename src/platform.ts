// Device detection and the Android fullscreen + landscape lock.

export const params = new URLSearchParams(location.search);

/** The system asks for less motion (the death card's drop; screen shake follows it unless switched: src/save.ts). */
export function reducedMotion(): boolean {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export const isIOS =
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

/** Phones and tablets get the touch zones. Force with ?touch or ?notouch. */
export function isTouchDevice(): boolean {
  if (params.has('touch')) return true;
  if (params.has('notouch')) return false;
  return matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && matchMedia('(hover: none)').matches);
}

/**
 * Android Chrome: go fullscreen, then lock to landscape (the lock only works in fullscreen).
 * iPhone Safari has neither API; the rotate card covers portrait there. Must run inside a
 * user gesture (a tap).
 */
export async function enterFullscreenLandscape(el: HTMLElement): Promise<void> {
  if (isIOS) return;
  try {
    if (!document.fullscreenElement && el.requestFullscreen) {
      await el.requestFullscreen({ navigationUI: 'hide' });
    }
  } catch {
    return; // denied: keep playing in the browser window
  }
  try {
    const o = screen.orientation as ScreenOrientation | undefined; // missing on old iOS
    if (o && typeof o.lock === 'function') await o.lock('landscape');
  } catch {
    // not supported on this device
  }
}
