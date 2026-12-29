import { ReactElement, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Check, CloudFog, CloudRain, Coins, Flame, Gauge, Lock, Maximize2, Minimize2, Moon, Play, Power, Settings, Shield, Sunset, Swords, Volume2, VolumeX, Zap } from 'lucide-react';
import { CARS, CarSpec } from '../game/cars';
import { DAILY_SECONDS, Daily, modLabel, Rival } from '../game/challenge';
import { pickDriverLine } from '../game/driverLines';
import { DriverId, DRIVERS } from '../game/drivers';
import { missionAt, missionText, rankFor, SaveData, UPGRADE_MAX, upgradeCost, UpgradeKind, upgradesOf } from '../game/progress';
import type { Atmosphere, ViolenceLevel } from '../game/settings';
import { getLang, num, setLang, T } from '../i18n';
import { atmosphereName, carName, driverName } from '../labels';
import { IS_WINDOWS_APP } from '../platform';
import { CarPreview } from './CarPreview';
import { DriverFacePreview } from './DriverFace';

const SKY_ICONS: Record<Atmosphere, ReactElement> = { sunset: <Sunset size={16} />, neon: <Moon size={16} />, rain: <CloudRain size={16} />, fog: <CloudFog size={16} /> };
const UPS: Array<{ kind: UpgradeKind; icon: ReactElement; tr: string; en: string }> = [
  { kind: 'engine', icon: <Gauge size={15} />, tr: 'Motor', en: 'Engine' },
  { kind: 'armor', icon: <Shield size={15} />, tr: 'Zırh', en: 'Armor' },
  { kind: 'nitro', icon: <Zap size={15} />, tr: 'Nitro', en: 'Nitro' },
];

export interface MenuProps {
  save: SaveData;
  daily: Daily;
  rival: Rival | null;
  atmosphere: Atmosphere;
  violence: ViolenceLevel;
  muted: boolean;
  fullscreen: boolean | null;
  onPlay: () => void;
  onDaily: () => void;
  onRival: () => void;
  onDriver: (id: DriverId) => void;
  onCar: (car: CarSpec) => void;
  onBuyCar: (car: CarSpec) => void;
  onUpgrade: (kind: UpgradeKind) => void;
  /** Shows a car in the 3D scene without choosing it. */
  onPeek: (car: CarSpec) => void;
  onSky: (a: Atmosphere) => void;
  onMute: () => void;
  onFullscreen: () => void;
  onSettings: () => void;
}

export function Menu(p: MenuProps) {
  const { save } = p;
  const [peekId, setPeek] = useState(save.selectedCarId);
  useEffect(() => setPeek(save.selectedCarId), [save.selectedCarId]);
  const car = CARS.find((c) => c.id === peekId) ?? CARS[0];
  const owned = (c: CarSpec) => c.unlockCoins === 0 || save.unlockedIds.includes(c.id);
  const ups = upgradesOf(save, car.id);
  const rank = rankFor(save.missionsDone);
  const playedDaily = save.daily.day === p.daily.day;
  const dailyCar = CARS.find((c) => c.id === p.daily.carId) ?? CARS[0];
  const lang = getLang();
  const line = useMemo(() => pickDriverLine(save.selectedDriverId, 'start', { kills: 0, police: 0, speedKmh: 0 }).text, [save.selectedDriverId, lang]);

  return (
    <div className="menu">
      <header className="menu-bar">
        <h1 className="logo">
          STACK <b>DRIFT</b>
        </h1>
        <div className="menu-tools">
          <span className="rank" title={rank.next === null ? '' : T(`Sonraki rütbe: ${rank.next} görev`, `Next rank: ${rank.next} missions`)}>
            {rank.title}
            {rank.next !== null && <em>{save.missionsDone}/{rank.next}</em>}
          </span>
          <span className="purse">
            <Coins size={15} /> {num(save.totalCoins)}
          </span>
          <button type="button" className="icon-btn is-text" onClick={() => setLang(lang === 'tr' ? 'en' : 'tr')} aria-label={lang === 'tr' ? 'Switch to English' : 'Türkçeye geç'}>
            {lang === 'tr' ? 'EN' : 'TR'}
          </button>
          <button type="button" className="icon-btn" onClick={p.onMute} aria-label={p.muted ? T('Sesi aç', 'Unmute') : T('Sesi kapat', 'Mute')}>
            {p.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          {p.fullscreen !== null && (
            <button type="button" className="icon-btn" onClick={p.onFullscreen} aria-label={T('Tam ekran', 'Fullscreen')}>
              {p.fullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
          )}
          <button type="button" className="icon-btn" onClick={p.onSettings} aria-label={T('Ayarlar', 'Settings')}>
            <Settings size={17} />
          </button>
          {IS_WINDOWS_APP && (
            <button type="button" className="icon-btn" onClick={() => window.close()} aria-label={T('Oyundan çık', 'Quit game')} title={T('Oyundan çık', 'Quit game')}>
              <Power size={17} />
            </button>
          )}
        </div>
      </header>

      <section className="menu-play">
        {p.rival && (
          <button type="button" className="rival" onClick={p.onRival}>
            <Swords size={20} />
            <span>
              <b>{T(`${p.rival.name || 'Biri'} sana meydan okudu`, `${p.rival.name || 'Someone'} challenged you`)}</b>
              {T(`Geçmen gereken skor: ${num(p.rival.score)}`, `Score to beat: ${num(p.rival.score)}`)}
            </span>
          </button>
        )}
        <button type="button" className="play" onClick={p.onPlay}>
          <Play size={26} fill="currentColor" />
          {T('OYNA', 'PLAY')}
        </button>
        {save.bestScore > 0 && <p className="best">{T('Rekorun', 'Your best')} <b>{num(save.bestScore)}</b></p>}
        <button type="button" className={`daily ${playedDaily ? 'is-played' : ''}`} onClick={p.onDaily}>
          <CalendarDays size={20} />
          <span>
            <b>{T(`Günün Avı #${p.daily.number}`, `Daily Hunt #${p.daily.number}`)}</b>
            {modLabel(p.daily.mod)} · {carName(dailyCar)} · {DAILY_SECONDS} {T('sn', 's')}
          </span>
          {playedDaily ? <em>{num(save.daily.best)}</em> : null}
          {save.daily.streak > 1 && (
            <em className="streak"><Flame size={13} /> {save.daily.streak}</em>
          )}
        </button>
        <ul className="tasks">
          {save.missions.map((n) => {
            const m = missionAt(n);
            return (
              <li key={n}>
                <span>{missionText(m)}</span>
                <em>+{m.reward}</em>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="menu-driver">
        <DriverFacePreview driverId={save.selectedDriverId} active violence={p.violence} big />
        <div className="menu-driver-text">
          <strong>{driverName(save.selectedDriverId)}</strong>
          <q>{line}</q>
        </div>
        <div className="drivers">
          {DRIVERS.map((d) => (
            <button key={d.id} type="button" className={d.id === save.selectedDriverId ? 'is-on' : ''} onClick={() => p.onDriver(d.id)} aria-label={driverName(d.id)} title={driverName(d.id)}>
              <DriverFacePreview driverId={d.id} violence={p.violence} />
            </button>
          ))}
        </div>
      </section>

      <section className="garage">
        <div className="garage-info">
          <strong>{carName(car)}</strong>
          {owned(car) ? (
            <div className="ups">
              {UPS.map((u) => {
                const cost = upgradeCost(ups[u.kind]);
                return (
                  <button key={u.kind} type="button" disabled={cost === null || cost > save.totalCoins} onClick={() => p.onUpgrade(u.kind)} aria-label={`${T(u.tr, u.en)} ${ups[u.kind]}/${UPGRADE_MAX}`}>
                    {u.icon}
                    <span>{T(u.tr, u.en)}</span>
                    <i>{Array.from({ length: UPGRADE_MAX }, (_, i) => <u key={i} className={i < ups[u.kind] ? 'on' : ''} />)}</i>
                    <em>{cost === null ? <Check size={13} /> : <><Coins size={12} />{cost}</>}</em>
                  </button>
                );
              })}
            </div>
          ) : (
            <button type="button" className="buy" disabled={car.unlockCoins > save.totalCoins} onClick={() => p.onBuyCar(car)}>
              <Lock size={15} />
              {car.unlockCoins > save.totalCoins ? T(`${num(car.unlockCoins - save.totalCoins)} altın daha lazım`, `${num(car.unlockCoins - save.totalCoins)} more coins needed`) : T(`${num(car.unlockCoins)} altına satın al`, `Buy for ${num(car.unlockCoins)} coins`)}
            </button>
          )}
          <div className="skies">
            {(Object.keys(SKY_ICONS) as Atmosphere[]).map((a) => (
              <button key={a} type="button" className={a === p.atmosphere ? 'is-on' : ''} onClick={() => p.onSky(a)} aria-label={atmosphereName(a)} title={atmosphereName(a)}>
                {SKY_ICONS[a]}
              </button>
            ))}
            <span>{atmosphereName(p.atmosphere)}</span>
          </div>
        </div>
        <div className="cars">
          {CARS.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`${c.id === car.id ? 'is-on' : ''} ${owned(c) ? '' : 'is-locked'}`}
              onClick={() => {
                setPeek(c.id);
                if (owned(c)) p.onCar(c);
                else p.onPeek(c);
              }}
            >
              <CarPreview car={c} size="card" />
              <span>{carName(c)}</span>
              {!owned(c) && <em><Lock size={10} />{c.unlockCoins}</em>}
            </button>
          ))}
        </div>
      </section>
      <p className="warn">{T('Yoğun kan ve şiddet içerir. Kan seviyesini ayarlardan değiştirebilirsin.', 'Contains intense blood and violence. You can change the gore level in settings.')}</p>
    </div>
  );
}
