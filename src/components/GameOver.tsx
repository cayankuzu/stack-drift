import { useEffect, useState } from 'react';
import { Check, Clapperboard, Coins, Home, ImageDown, RotateCcw, Swords } from 'lucide-react';
import type { Daily } from '../game/challenge';
import type { RunResult } from '../game/engine';
import { cleanName, missionAt, missionProgress, missionText } from '../game/progress';
import type { Clip } from '../share/clip';
import { num, T } from '../i18n';

export interface Outcome extends RunResult {
  newBest: boolean;
  /** Record before this run. */
  prevBest: number;
  scoreCoins: number;
  missionIds: number[];
  missionCoins: number;
  daily: { daily: Daily; best: number; newBest: boolean; streak: number; bonus: number } | null;
  rival: { name: string; score: number } | null;
  rankUp: string | null;
  quote: string;
}

function useCountUp(to: number, ms = 900): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(to * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, '0')}`;

export interface GameOverProps {
  out: Outcome;
  clip: Clip | null;
  clipPending: boolean;
  cardUrl: string | null;
  name: string;
  note: string;
  onName: (n: string) => void;
  onRetry: () => void;
  onMenu: () => void;
  onShareClip: () => void;
  onShareCard: () => void;
  onChallenge: () => void;
}

export function GameOver(p: GameOverProps) {
  const { out } = p;
  const score = useCountUp(out.score);
  const beat = out.rival ? out.score > out.rival.score : false;
  const title =
    out.reason === 'busted' ? T('YAKALANDIN', 'BUSTED') : out.reason === 'time' ? T('SÜRE DOLDU', "TIME'S UP") : T('HURDA OLDUN', 'WRECKED');
  let line: string;
  if (out.rival) {
    const who = out.rival.name || T('Rakibin', 'Your rival');
    line = beat ? T(`${who} geride kaldı! ${num(out.score - out.rival.score)} puan fark attın.`, `You beat ${who} by ${num(out.score - out.rival.score)} points!`) : T(`${who} hâlâ ${num(out.rival.score - out.score)} puan önde.`, `${who} is still ${num(out.rival.score - out.score)} points ahead.`);
  } else if (out.daily) {
    line = out.daily.newBest ? T('Bugünün en iyi skorun!', 'Your best score today!') : T(`Bugünkü en iyin: ${num(out.daily.best)}`, `Your best today: ${num(out.daily.best)}`);
  } else if (out.newBest) line = out.prevBest ? T(`Yeni rekor! Eskisi ${num(out.prevBest)} idi.`, `New record! The old one was ${num(out.prevBest)}.`) : T('İlk rekorun!', 'Your first record!');
  else line = T(`Rekoruna ${num(out.prevBest - out.score)} puan kaldı.`, `${num(out.prevBest - out.score)} points short of your record.`);

  const s = out.stats;
  const stats: Array<[string, string]> = [
    [T('ezilen', 'run over'), num(s.kills)],
    [T('polis', 'cops'), num(s.policeKO)],
    [T('makas', 'near misses'), num(s.nearMiss)],
    [T('kombo', 'combo'), `×${s.combo}`],
    [T('süre', 'time'), time(out.survivalSec)],
  ];
  const coins = out.coins + out.scoreCoins + out.missionCoins + (out.daily?.bonus ?? 0);

  return (
    <div className="result">
      <div className="result-media">
        {p.clip ? (
          <video src={p.clip.url} autoPlay loop muted playsInline />
        ) : p.cardUrl && !p.clipPending ? (
          <img src={p.cardUrl} alt={T('Skor kartın', 'Your score card')} />
        ) : (
          <div className="result-wait">{p.clipPending ? T('Klip hazırlanıyor', 'Preparing your clip') : ''}</div>
        )}
        <div className="result-share">
          {p.clip && (
            <button type="button" className="btn is-hot" onClick={p.onShareClip}>
              <Clapperboard size={17} /> {T('Klibi paylaş', 'Share clip')}
            </button>
          )}
          <button type="button" className="btn" disabled={!p.cardUrl} onClick={p.onShareCard}>
            <ImageDown size={17} /> {T('Kartı paylaş', 'Share card')}
          </button>
        </div>
      </div>

      <div className="result-body">
        <h2 className={`is-${out.reason}`}>{title}</h2>
        <div className="result-score">{num(score)}</div>
        <p className={`result-line ${beat || out.newBest || out.daily?.newBest ? 'is-win' : ''}`}>{line}</p>
        {out.daily && out.daily.streak > 1 && <p className="result-line">{T(`${out.daily.streak} gündür üst üste oynuyorsun.`, `${out.daily.streak} days in a row.`)}</p>}
        <dl className="result-stats">
          {stats.map(([k, v]) => (
            <div key={k}>
              <dd>{v}</dd>
              <dt>{k}</dt>
            </div>
          ))}
        </dl>
        <ul className="tasks">
          {out.missionIds.map((n) => {
            const m = missionAt(n);
            const k = missionProgress(m, s);
            return (
              <li key={n} className={k >= 1 ? 'is-done' : ''}>
                <span>{missionText(m)}</span>
                <i><u style={{ transform: `scaleX(${k})` }} /></i>
                <em>{k >= 1 ? <><Check size={13} /> +{m.reward}</> : `${num(Math.min(s[m.stat], m.goal))}/${num(m.goal)}`}</em>
              </li>
            );
          })}
        </ul>
        <p className="earned">
          <Coins size={16} /> {T(`${num(coins)} altın kazandın`, `You earned ${num(coins)} coins`)}
          {out.rankUp && <b>{T(`Yeni rütbe: ${out.rankUp}`, `New rank: ${out.rankUp}`)}</b>}
        </p>
        <div className="result-go">
          <button type="button" className="play" onClick={p.onRetry}>
            <RotateCcw size={22} /> {T('TEKRAR', 'AGAIN')}
          </button>
          <button type="button" className="btn" onClick={p.onMenu}>
            <Home size={17} /> {T('Menü', 'Menu')}
          </button>
        </div>
        <form
          className="dare"
          onSubmit={(e) => {
            e.preventDefault();
            p.onChallenge();
          }}
        >
          <input value={p.name} maxLength={14} placeholder={T('Adın', 'Your name')} aria-label={T('Adın', 'Your name')} onChange={(e) => p.onName(e.target.value)} onBlur={(e) => p.onName(cleanName(e.target.value))} />
          <button type="submit" className="btn">
            <Swords size={17} /> {T('Arkadaşına meydan oku', 'Challenge a friend')}
          </button>
        </form>
        <p className="note" role="status">{p.note}</p>
      </div>
    </div>
  );
}
