import { DriverId, getDriverById } from '../game/drivers';
import type { RunStats } from '../game/rules';
import { FACE_H, FACE_W } from '../components/DriverFace';
import { renderFace } from '../face/faceRenderer';
import { NEUTRAL } from '../face/facePose';
import { num, T } from '../i18n';
import { driverName } from '../labels';
import { GAME_LINK } from './clip';

export interface CardInput {
  stats: RunStats;
  driverId: DriverId;
  gore: number;
  quote: string;
  shot: HTMLCanvasElement | null;
  badge: string;
}

/** 1080×1350 poster: the worst moment of the run on top, the driver's face and the score below. */
export async function makeCard(c: CardInput): Promise<Blob | null> {
  const W = 1080;
  const H = 1350;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d')!;
  await document.fonts?.load('400 100px Anton').catch(() => []);
  g.fillStyle = '#0d0507';
  g.fillRect(0, 0, W, H);
  const top = 760;
  if (c.shot) {
    const k = Math.max(W / c.shot.width, top / c.shot.height);
    g.drawImage(c.shot, (W - c.shot.width * k) / 2, (top - c.shot.height * k) / 2, c.shot.width * k, c.shot.height * k);
  }
  const fade = g.createLinearGradient(0, 430, 0, top + 4);
  fade.addColorStop(0, 'rgba(13,5,7,0)');
  fade.addColorStop(1, '#0d0507');
  g.fillStyle = fade;
  g.fillRect(0, 430, W, top - 426);

  // portrait
  const f = document.createElement('canvas');
  f.width = FACE_W;
  f.height = FACE_H;
  const fg = f.getContext('2d')!;
  const live = renderFace(fg, FACE_W, FACE_H, {
    driverId: c.driverId, time: 4.2, gore: c.gore,
    pose: { ...NEUTRAL, jaw: 0.42, part: 0.9, smile: 0.85, browIn: -0.6, browOut: 0.6, lidL: 1.4, lidR: 1.3, pupil: 0.12, vein: 1, blood: 0.5, stain: 0.6, drool: 1, yaw: 0.12, roll: -0.06, tongue: 0.35 },
  });
  if (!live) {
    const img = new Image();
    img.src = `${import.meta.env.BASE_URL}assets/faces/${c.driverId}.webp`;
    await img.decode().then(() => fg.drawImage(img, 0, 0, FACE_W, FACE_H), () => undefined);
  }
  const fw = FACE_W * 5;
  const fh = FACE_H * 5;
  const accent = getDriverById(c.driverId).accentColor;
  g.imageSmoothingEnabled = false;
  g.fillStyle = accent;
  g.fillRect(52, 612, fw + 16, fh + 16);
  g.drawImage(f, 60, 620, fw, fh);
  g.imageSmoothingEnabled = true;

  g.textBaseline = 'alphabetic';
  g.textAlign = 'left';
  const x = 60 + fw + 52;
  const room = W - x - 48;
  g.fillStyle = '#ff3b44';
  g.font = '400 44px Anton, Impact, sans-serif';
  g.fillText(c.badge, x, 748, room);
  g.fillStyle = '#fff';
  let size = 170;
  do g.font = `400 ${(size -= 6)}px Anton, Impact, sans-serif`;
  while (g.measureText(num(c.stats.score)).width > room && size > 60);
  g.fillText(num(c.stats.score), x, 760 + size);
  g.font = '700 34px "Plus Jakarta Sans", system-ui, sans-serif';
  const rows: Array<[string, string]> = [
    [T('Ezilen', 'Run over'), num(c.stats.kills)],
    [T('Hurda polis', 'Cops wrecked'), num(c.stats.policeKO)],
    [T('Makas', 'Near misses'), num(c.stats.nearMiss)],
    [T('Kombo', 'Combo'), `×${c.stats.combo}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = 1000 + i * 50;
    g.fillStyle = '#b9a6a4';
    g.fillText(k, x, y, room - 130);
    g.textAlign = 'right';
    g.fillStyle = '#fff';
    g.fillText(v, W - 48, y, 130);
    g.textAlign = 'left';
  });
  g.fillStyle = '#e9d9d4';
  g.font = 'italic 600 34px "Plus Jakarta Sans", system-ui, sans-serif';
  g.fillText(`“${c.quote}”`, 60, 1262, W - 120);
  g.fillStyle = '#8f7a78';
  g.font = '700 27px "JetBrains Mono", monospace';
  g.fillText(driverName(c.driverId), 60, 1310, 430);
  g.textAlign = 'right';
  g.fillStyle = '#ff3b44';
  g.fillText(GAME_LINK, W - 48, 1310, 540);
  return new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.9));
}
