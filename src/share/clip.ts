import { liveFace } from '../components/DriverFace';
import { num, T } from '../i18n';
import { IS_APP, shareInApp } from '../platform';

export interface Clip {
  blob: Blob;
  url: string;
  ext: 'mp4' | 'webm';
}
export interface FrameInfo {
  score: number;
  combo: number;
  caption: string;
}

const W = 432;
const H = 768;
const GAME_H = 456;
const SEGMENT_MS = 12000;
export const GAME_LINK = IS_APP ? 'memode.itch.io/stack-drift' : 'cayankuzu.github.io/stack-drift';

const MIMES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export function clipMime(): string | null {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  return MIMES.find((m) => MediaRecorder.isTypeSupported(m)) ?? null;
}

/** Wraps a caption into at most two lines. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [''];
  for (const w of text.split(' ')) {
    const next = out[out.length - 1] ? `${out[out.length - 1]} ${w}` : w;
    if (ctx.measureText(next).width > max && out[out.length - 1]) out.push(w);
    else out[out.length - 1] = next;
  }
  return out.slice(0, 3);
}

function outlined(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string, lw = 6) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  ctx.strokeStyle = 'rgba(0,0,0,.9)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

/**
 * Records the run as a vertical "face cam" video: road on top, the driver reacting underneath.
 * Works in 12 s segments, so the finished file is short, seekable and always ends on the crash.
 */
export class ClipRecorder {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d', { alpha: false })!;
  private readonly mime = clipMime();
  private audio: MediaStream | null = null;
  private rec: MediaRecorder | null = null;
  private startedAt = 0;
  private last: FrameInfo = { score: 0, combo: 1, caption: '' };
  private lastDraw = 0;
  private best: { blob: Blob; gain: number } | null = null;
  private generation = 0;
  private pausedAt = 0;
  public active = false;

  constructor() {
    this.canvas.width = W;
    this.canvas.height = H;
  }

  public get supported() {
    return !!this.mime;
  }

  public begin(audio: MediaStream | null) {
    this.cancel();
    if (!this.mime) return;
    this.audio = audio;
    this.active = true;
    this.pausedAt = 0;
    this.best = null;
    this.last = { score: 0, combo: 1, caption: '' };
    this.segment();
  }

  public cancel() {
    this.generation++;
    this.active = false;
    if (this.rec && this.rec.state !== 'inactive') this.rec.stop();
    this.rec = null;
  }

  public setPaused(p: boolean) {
    if (!this.rec || p === this.pausedAt > 0) return;
    if (p) {
      this.pausedAt = performance.now();
      if (this.rec.state === 'recording') this.rec.pause();
    } else {
      this.startedAt += performance.now() - this.pausedAt;
      this.pausedAt = 0;
      if (this.rec.state === 'paused') this.rec.resume();
    }
  }

  private segment() {
    const gen = this.generation;
    const chunks: Blob[] = [];
    const stream = this.canvas.captureStream(30);
    for (const t of this.audio?.getAudioTracks() ?? []) stream.addTrack(t.clone());
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, { mimeType: this.mime!, videoBitsPerSecond: 2_600_000, audioBitsPerSecond: 96_000 });
    } catch {
      this.active = false;
      return;
    }
    this.startedAt = performance.now();
    const from = this.last.score;
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (gen !== this.generation || !chunks.length) return;
      const gain = this.last.score - from;
      if (!this.best || gain > this.best.gain) this.best = { blob: new Blob(chunks, { type: this.mime!.split(';')[0] }), gain };
      if (this.active && this.rec === null) this.segment();
    };
    rec.start();
    this.rec = rec;
  }

  /** Call right after the game canvas was rendered. */
  public frame(game: HTMLCanvasElement, info: FrameInfo) {
    if (!this.active || this.pausedAt) return;
    const now = performance.now();
    if (now - this.lastDraw < 30) return;
    this.lastDraw = now;
    this.last = info;
    const g = this.ctx;
    const sw = Math.min(game.width, (game.height * W) / GAME_H);
    g.imageSmoothingEnabled = true;
    g.drawImage(game, (game.width - sw) / 2, 0, sw, game.height, 0, 0, W, GAME_H);
    const face = liveFace.canvas;
    g.imageSmoothingEnabled = false;
    const fh = H - GAME_H;
    if (face) {
      const srcH = (face.width * fh) / W;
      g.drawImage(face, 0, face.height - srcH - 3, face.width, srcH, 0, GAME_H, W, fh);
    }
    g.fillStyle = '#d3141f';
    g.fillRect(0, GAME_H - 3, W, 5);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.font = '400 46px Anton, Impact, sans-serif';
    outlined(g, num(info.score), 18, 60, '#fff');
    if (info.combo > 1) {
      g.font = '400 30px Anton, Impact, sans-serif';
      outlined(g, `×${info.combo}`, 20, 96, '#ffc531', 5);
    }
    if (info.caption) {
      g.textAlign = 'center';
      g.font = '800 23px "Plus Jakarta Sans", system-ui, sans-serif';
      const lines = wrap(g, info.caption, W - 44);
      lines.forEach((l, i) => outlined(g, l, W / 2, GAME_H - 18 - (lines.length - 1 - i) * 28, '#fff', 6));
    }
    g.textAlign = 'center';
    g.font = '700 15px "JetBrains Mono", monospace';
    outlined(g, GAME_LINK, W / 2, H - 14, 'rgba(255,255,255,.92)', 4);
    if (this.rec && now - this.startedAt > SEGMENT_MS) {
      const r = this.rec;
      this.rec = null;
      r.stop();
    }
  }

  /** Keeps rolling through the crash, then returns the best segment of the run. */
  public async finish(tailMs = 2600): Promise<Clip | null> {
    if (!this.active) return null;
    const gen = this.generation;
    await new Promise((r) => setTimeout(r, tailMs));
    if (gen !== this.generation) return null;
    this.active = false;
    const rec = this.rec;
    this.rec = null;
    if (rec && rec.state !== 'inactive') {
      const longEnough = performance.now() - this.startedAt > 4500;
      const prev = this.best;
      const done = new Promise<void>((r) => rec.addEventListener('stop', () => setTimeout(r, 0), { once: true }));
      rec.stop();
      await done;
      // A two second stump is no clip, however many points it had
      if (!longEnough && prev) this.best = prev;
    }
    if (gen !== this.generation || !this.best) return null;
    const blob = this.best.blob;
    return { blob, url: URL.createObjectURL(blob), ext: blob.type.includes('mp4') ? 'mp4' : 'webm' };
  }
}

/** Remembers the frame at the most violent moment of the run for the share card. */
export class Highlight {
  public readonly canvas = document.createElement('canvas');
  private marks: Array<[number, number]> = [];
  private best = 0;
  public has = false;

  constructor() {
    this.canvas.width = 960;
    this.canvas.height = 540;
  }

  public reset() {
    this.marks = [];
    this.best = 0;
    this.has = false;
  }

  public frame(game: HTMLCanvasElement, score: number) {
    const now = performance.now();
    const lastMark = this.marks[this.marks.length - 1];
    if (lastMark && now - lastMark[0] < 350) return;
    this.marks.push([now, score]);
    while (this.marks.length > 2 && now - this.marks[0][0] > 2200) this.marks.shift();
    const gain = score - this.marks[0][1];
    if (gain < Math.max(300, this.best * 1.08) && this.has) return;
    this.best = Math.max(this.best, gain);
    this.has = true;
    const g = this.canvas.getContext('2d')!;
    const k = Math.max(960 / game.width, 540 / game.height);
    g.drawImage(game, (960 - game.width * k) / 2, (540 - game.height * k) / 2, game.width * k, game.height * k);
  }
}

export type ShareResult = 'shared' | 'saved' | 'copied' | 'cancelled' | 'failed';

const isPhone = () => matchMedia('(pointer: coarse)').matches;

/** Phones get the native share sheet; computers get the file plus the text on the clipboard, ready to paste. */
export async function shareFile(blob: Blob, name: string, text: string, url: string): Promise<ShareResult> {
  const file = new File([blob], name, { type: blob.type });
  if (await shareInApp(`${text}\n${url}`, file)) return 'shared';
  if (isPhone() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], text: `${text}\n${url}`, title: 'STACK DRIFT' });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  await copyText(`${text}\n${url}`);
  return 'saved';
}

export async function shareLink(text: string, url: string): Promise<ShareResult> {
  if (await shareInApp(`${text}\n${url}`)) return 'shared';
  if (navigator.share && isPhone()) {
    try {
      await navigator.share({ text, url, title: 'STACK DRIFT' });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText(`${text}\n${url}`)) ? 'copied' : 'failed';
}

async function copyText(s: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(s);
    return true;
  } catch {
    return false;
  }
}

export const shareLabel = (r: ShareResult): string =>
  r === 'shared' ? T('Paylaşıldı', 'Shared') : r === 'saved' ? T('İndirildi, metin kopyalandı', 'Saved, text copied') : r === 'copied' ? T('Bağlantı kopyalandı', 'Link copied') : r === 'failed' ? T('Olmadı', 'Failed') : '';
