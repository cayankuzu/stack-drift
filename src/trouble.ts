// When something breaks, the player gets a sentence and a way on instead of a black window. Plain page elements on purpose:
// this has to work when neither the game nor React does.
import { T } from './i18n';
import { applyQualityPreset, loadSettings, saveSettings } from './game/settings';

type Cause = 'card' | 'lost' | 'crash';
let shown = false;
const notes: string[] = [];

/** Remembers what went wrong, for the "copy" button. */
export function noteError(e: unknown) {
  const text = e instanceof Error ? `${e.name}: ${e.message}\n${(e.stack ?? '').split('\n').slice(1, 5).join('\n')}` : String(e);
  if (notes[notes.length - 1] !== text) notes.push(text);
  if (notes.length > 6) notes.shift();
  console.error(e);
}

function graphicsCard(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : 'WebGL2 yok';
  } catch {
    return '?';
  }
}

export function showTrouble(cause: Cause, e?: unknown) {
  if (e) noteError(e);
  if (shown) return;
  shown = true;
  const [title, text] = {
    card: [
      T('Ekran kartı oyunu açamadı', 'Your graphics card could not start the game'),
      T(
        'Ekran kartı sürücünü güncelle, bilgisayarı yeniden başlat ve tekrar dene. Telefonda diğer uygulamaları kapatmak yeterli olabilir.',
        'Update your graphics driver, restart the computer and try again. On a phone, closing other apps may be enough.'
      ),
    ],
    lost: [
      T('Ekran kartı oyunu bıraktı', 'The graphics card dropped the game'),
      T(
        'Genelde bellek dolunca olur. Diğer pencereleri kapat. Yine olursa düşük ayarla başlat.',
        'This mostly happens when memory runs out. Close other windows. If it happens again, start on low settings.'
      ),
    ],
    crash: [T('Bir şey bozuldu', 'Something broke'), T('Paran, arabaların ve rekorların duruyor. Oyunu yeniden başlat.', 'Your money, cars and records are safe. Restart the game.')],
  }[cause];

  const box = document.createElement('div');
  box.className = 'trouble';
  box.setAttribute('role', 'alertdialog');
  const h = document.createElement('h1');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = text;
  const row = document.createElement('div');
  const button = (label: string, cls: string, run: (b: HTMLButtonElement) => void) => {
    const b = document.createElement('button');
    b.className = `btn ${cls}`;
    b.textContent = label;
    b.onclick = () => run(b);
    row.append(b);
    return b;
  };
  const first = button(T('Yeniden başlat', 'Restart'), 'is-hot', () => window.location.reload());
  button(T('Düşük ayarla başlat', 'Start on low settings'), '', () => {
    try {
      saveSettings({ ...loadSettings(), ...applyQualityPreset('low') });
    } catch {
      /* no storage: the restart alone may help */
    }
    window.location.reload();
  });
  if (notes.length)
    button(T('Hata metnini kopyala', 'Copy the error text'), '', (b) => {
      const about = `STACK DRIFT\n${navigator.userAgent}\n${graphicsCard()}\n\n${notes.join('\n\n')}`;
      navigator.clipboard?.writeText(about).then(
        () => (b.textContent = T('Kopyalandı', 'Copied')),
        () => (b.textContent = T('Kopyalanamadı', 'Could not copy'))
      );
    });
  box.append(h, p, row);
  document.body.append(box);
  first.focus();
}

const AGAIN = 'stack_drift_card_lost';

/** The card let go of the game (sleep, a driver update, too little memory). The first time it just starts again by itself. */
export function watchCard(canvas: HTMLCanvasElement) {
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    let last = 0;
    try {
      last = Number(sessionStorage.getItem(AGAIN)) || 0;
      sessionStorage.setItem(AGAIN, String(Date.now()));
    } catch {
      /* private window */
    }
    if (Date.now() - last > 120000) window.setTimeout(() => window.location.reload(), 900);
    else showTrouble('lost', 'webglcontextlost');
  });
}

/** Errors in a frame: one is survived, a stream of them is not a game any more. */
export class FrameGuard {
  private hits = 0;
  private since = 0;

  /** Runs a step of the game; true while it is worth going on. */
  public run(step: () => void): boolean {
    try {
      step();
      return true;
    } catch (e) {
      const now = performance.now();
      if (now - this.since > 6000) {
        this.since = now;
        this.hits = 0;
      }
      if (this.hits < 3) noteError(e);
      if (++this.hits < 45) return true;
      showTrouble('crash');
      return false;
    }
  }
}
