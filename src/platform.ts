/** The downloadable game (Windows window or Android app) rather than the page in a browser. */
export const IS_APP = Boolean(import.meta.env.VITE_APP);
export const IS_ANDROID_APP = IS_APP && /Android/i.test(navigator.userAgent);
export const IS_WINDOWS_APP = IS_APP && !IS_ANDROID_APP;

const STORE_URL = 'https://memode.itch.io/stack-drift';
interface NativeShare {
  share(o: { text: string; name?: string; type?: string; data?: string }): Promise<void>;
}
let nativeShare: NativeShare | null = null;
/** Android's share sheet for a link or a file; false when this is not the Android app or it did not open. */
export async function shareInApp(text: string, file?: File): Promise<boolean> {
  if (!IS_ANDROID_APP) return false;
  try {
    nativeShare ??= (await import('@capacitor/core')).registerPlugin<NativeShare>('GameShare');
    const data = file && (await new Promise<string>((done, fail) => {
      const r = new FileReader();
      r.onload = () => done(String(r.result).split(',')[1]);
      r.onerror = () => fail(r.error);
      r.readAsDataURL(file);
    }));
    await nativeShare.share({ text, name: file?.name, type: file?.type.split(';')[0], data });
    return true;
  } catch {
    return false;
  }
}

/** What a shared score points at: inside the app the own address means nothing to a friend. */
export const publicUrl = () => (IS_APP ? STORE_URL : window.location.href);
