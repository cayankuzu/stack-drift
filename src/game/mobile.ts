// Mobile "immersive" helpers: real fullscreen + landscape lock where the browser allows it.
// Android Chrome/Firefox/Samsung: Fullscreen API + screen.orientation.lock('landscape').
// iOS Safari (iPhone) has no element fullscreen: there the PWA manifest (Add to Home Screen)
// gives a fullscreen landscape app, and a rotate hint covers portrait.

import { IS_APP } from '../platform';

type FsDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};
type FsEl = HTMLElement & { webkitRequestFullscreen?: (opts?: unknown) => Promise<void> | void };
type LockableOrientation = ScreenOrientation & { lock?: (o: string) => Promise<void>; unlock?: () => void };

export function isFullscreen(): boolean {
  const d = document as FsDoc;
  return Boolean(d.fullscreenElement || d.webkitFullscreenElement);
}

export function canFullscreen(): boolean {
  if (IS_APP) return false; // the app's own window already fills the screen
  const el = document.documentElement as FsEl;
  return typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function';
}

/** Running as an installed home-screen app (already fullscreen, no browser chrome). */
export function isStandalone(): boolean {
  return (
    IS_APP ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export async function lockLandscape(): Promise<boolean> {
  const o = screen.orientation as LockableOrientation | undefined;
  if (!o?.lock) return false;
  try {
    await o.lock('landscape');
    return true;
  } catch {
    return false;
  }
}

/** Must be called from a user gesture (tap / click). Never throws. */
export async function enterImmersive(): Promise<void> {
  if (!isFullscreen() && !isStandalone()) {
    const el = document.documentElement as FsEl;
    try {
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    } catch {
      /* browser refused (iOS / iframe) */
    }
  }
  await lockLandscape();
}

export async function exitImmersive(): Promise<void> {
  const d = document as FsDoc;
  try {
    (screen.orientation as LockableOrientation | undefined)?.unlock?.();
  } catch {
    /* ignore */
  }
  try {
    if (d.fullscreenElement && d.exitFullscreen) await d.exitFullscreen();
    else if (d.webkitFullscreenElement && d.webkitExitFullscreen) await d.webkitExitFullscreen();
  } catch {
    /* ignore */
  }
}

export function onFullscreenChange(cb: () => void): () => void {
  document.addEventListener('fullscreenchange', cb);
  document.addEventListener('webkitfullscreenchange', cb);
  return () => {
    document.removeEventListener('fullscreenchange', cb);
    document.removeEventListener('webkitfullscreenchange', cb);
  };
}
