import { ReactElement } from 'react';
import { Camera, Magnet, Maximize2, Minimize2, Navigation, Pause, Shield, Star, Volume2, VolumeX, Zap } from 'lucide-react';
import type { CarSpec } from '../game/cars';
import type { HudSnapshot } from '../game/engine';
import { powerColor, powerName } from '../game/extras';
import { missionAt, missionProgress, missionText } from '../game/progress';
import { BLOCK_SIZE, ROAD_WIDTH } from '../game/worldGen';
import { num, T } from '../i18n';
import { CarPreview } from './CarPreview';

const RADAR_R = 56;
const RADAR_RANGE = 700;

function Radar({ hud }: { hud: HudSnapshot }) {
  const s = RADAR_R / RADAR_RANGE;
  const headingUp = hud.cameraMode !== 'isometric';
  const rotDeg = headingUp ? ((-Math.PI / 2 - hud.heading) * 180) / Math.PI : 0;
  const roads: ReactElement[] = [];
  for (let k = Math.floor((hud.px - RADAR_RANGE) / BLOCK_SIZE); k <= Math.ceil((hud.px + RADAR_RANGE) / BLOCK_SIZE); k++)
    roads.push(<rect key={`x${k}`} x={(k * BLOCK_SIZE - hud.px) * s - (ROAD_WIDTH * s) / 2} y={-RADAR_R * 1.5} width={ROAD_WIDTH * s} height={RADAR_R * 3} />);
  for (let k = Math.floor((hud.py - RADAR_RANGE) / BLOCK_SIZE); k <= Math.ceil((hud.py + RADAR_RANGE) / BLOCK_SIZE); k++)
    roads.push(<rect key={`y${k}`} x={-RADAR_R * 1.5} y={(k * BLOCK_SIZE - hud.py) * s - (ROAD_WIDTH * s) / 2} width={RADAR_R * 3} height={ROAD_WIDTH * s} />);
  return (
    <div className="radar" aria-hidden="true">
      <svg viewBox={`${-RADAR_R} ${-RADAR_R} ${RADAR_R * 2} ${RADAR_R * 2}`}>
        <defs>
          <clipPath id="radar-clip">
            <circle r={RADAR_R - 1} />
          </clipPath>
        </defs>
        <g clipPath="url(#radar-clip)">
          <circle r={RADAR_R} className="radar-bg" />
          <g transform={`rotate(${rotDeg.toFixed(1)})`}>
            <g className="radar-roads">{roads}</g>
            {hud.radar.map((b, i) => {
              const d = Math.hypot(b.x, b.y) * s;
              const k = d > RADAR_R - 5 ? (RADAR_R - 5) / d : 1;
              const at = `translate(${(b.x * s * k).toFixed(1)} ${(b.y * s * k).toFixed(1)})`;
              if (b.kind === 'checkpoint')
                return (
                  <g key={i} transform={at}>
                    <circle r={5.5} className="blip-cp-ring" />
                    <circle r={3} className="blip-cp" />
                  </g>
                );
              if (b.kind === 'medkit')
                return (
                  <g key={i} transform={at}>
                    <circle r={4.4} className="blip-med-glow" />
                    <path d="M-2.7 -0.9 H-0.9 V-2.7 H0.9 V-0.9 H2.7 V0.9 H0.9 V2.7 H-0.9 V0.9 H-2.7 Z" className="blip-med" />
                  </g>
                );
              if (b.kind === 'power') return <rect key={i} transform={`${at} rotate(45)`} x={-2.8} y={-2.8} width={5.6} height={5.6} className="blip-power" />;
              if (b.kind === 'heli') return <path key={i} transform={at} d="M-5 0 H5 M0 -5 V5" className="blip-heli" />;
              return <circle key={i} transform={at} r={b.kind === 'swat' ? 3.8 : 3} className={`blip-cop ${i % 2 ? 'alt' : ''}`} />;
            })}
          </g>
          <g transform={headingUp ? undefined : `rotate(${((hud.heading + Math.PI / 2) * 180) / Math.PI})`}>
            <path d="M0 -6.5 L4.5 4.5 L0 2.2 L-4.5 4.5 Z" className="radar-player" />
          </g>
        </g>
        <circle r={RADAR_R - 1} className="radar-rim" />
      </svg>
    </div>
  );
}

function Speedometer({ hud }: { hud: HudSnapshot }) {
  const C = 2 * Math.PI * 46;
  const arc = 0.75;
  return (
    <div className={`speedo ${hud.nitroActive ? 'is-nitro' : ''}`}>
      <svg viewBox="0 0 120 120" className="speedo-ring">
        <circle cx="60" cy="60" r="46" className="speedo-track" strokeDasharray={`${C * arc} ${C}`} transform="rotate(135 60 60)" />
        <circle cx="60" cy="60" r="46" className={`speedo-rpm ${hud.rpm > 0.86 ? 'is-red' : ''}`} strokeDasharray={`${C * arc * hud.rpm} ${C}`} transform="rotate(135 60 60)" />
      </svg>
      <div className="speedo-core">
        <strong>{hud.speedKmh}</strong>
        <span>{T('KM/S', 'KM/H')}</span>
        <em className="speedo-gear">{hud.gear > 0 ? hud.gear : hud.gear < 0 ? 'R' : 'N'}</em>
      </div>
      <div className="speedo-nitro">
        <Zap size={11} />
        <div className="speedo-nitro-track">
          <div className="speedo-nitro-fill" style={{ width: `${hud.nitro}%` }} />
        </div>
      </div>
    </div>
  );
}

export interface Target {
  label: string;
  score: number;
}

export interface HudProps {
  hud: HudSnapshot;
  car: CarSpec;
  target: Target | null;
  missions: number[];
  /** Rule of the day, shown with the opening briefing. */
  brief: string | null;
  showHints: boolean;
  showTouch: boolean;
  muted: boolean;
  isCockpit: boolean;
  carLocked: boolean;
  fullscreen: boolean | null;
  onCar: () => void;
  onCamera: () => void;
  onMute: () => void;
  onFullscreen: () => void;
  onPause: () => void;
}

export function Hud(p: HudProps) {
  const { hud } = p;
  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const early = hud.survivalSec < 8;
  return (
    <>
      <header className="hud">
        <div className="hud-l">
          <div className="score">
            <span className="score-num">{num(hud.score)}</span>
            {hud.combo > 1 && (
              <span className={`combo ${hud.combo >= 7 ? 'is-hot' : ''}`} key={hud.combo}>
                ×{hud.combo}
                <i style={{ transform: `scaleX(${hud.comboTimer})` }} />
              </span>
            )}
          </div>
          {p.target && (
            <div className="target">
              <span>
                {p.target.label} <b>{num(p.target.score)}</b>
              </span>
              <i>
                <u style={{ transform: `scaleX(${Math.min(1, hud.score / p.target.score)})` }} />
              </i>
            </div>
          )}
          <div className="hp">
            <Shield size={13} />
            <div className={`hp-bar ${hpPct < 30 ? 'is-low' : hpPct < 60 ? 'is-mid' : ''}`}>
              <i style={{ transform: `scaleX(${hpPct / 100})` }} />
            </div>
            <span>{hud.hp}</span>
          </div>
          <div className="hud-row">
            {hud.wantedStars > 0 && (
              <div className={`stars ${hud.searching ? 'is-searching' : ''}`} aria-label={T(`Aranma ${hud.wantedStars}`, `Wanted ${hud.wantedStars}`)}>
                {Array.from({ length: 5 }, (_, i) => (
                  <Star key={i} size={14} className={i < hud.wantedStars ? 'on' : ''} fill={i < hud.wantedStars ? 'currentColor' : 'none'} />
                ))}
                {hud.searching && (
                  <em>
                    <i style={{ transform: `scaleX(${hud.evade})` }} />
                  </em>
                )}
              </div>
            )}
            <div className="compass">
              <Navigation size={12} fill="currentColor" style={{ transform: `rotate(${((hud.checkpointRelAngle * 180) / Math.PI - 45).toFixed(0)}deg)` }} />
              {hud.checkpointDistM} m
            </div>
          </div>
          {hud.buffs.map((b) => (
            <div key={b.kind} className="buff" style={{ color: `#${powerColor(b.kind).toString(16).padStart(6, '0')}` }}>
              <span>{powerName(b.kind)}</span>
              <i>
                <u style={{ transform: `scaleX(${b.left / b.max})` }} />
              </i>
            </div>
          ))}
        </div>

        <div className="hud-r">
          <div className="hud-tools">
            {!p.carLocked && (
              <button type="button" className="hud-car" onClick={p.onCar} aria-label={T('Araç değiştir', 'Change car')} title={T('Araç değiştir', 'Change car')}>
                <CarPreview car={p.car} size="mini" />
              </button>
            )}
            <button type="button" className="icon-btn" onClick={p.onCamera} aria-label={T('Kamera (C)', 'Camera (C)')} title={T('Kamera (C)', 'Camera (C)')}>
              <Camera size={17} />
            </button>
            <button type="button" className="icon-btn" onClick={p.onMute} aria-label={p.muted ? T('Sesi aç', 'Unmute') : T('Sesi kapat', 'Mute')}>
              {p.muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
            </button>
            {p.fullscreen !== null && (
              <button type="button" className="icon-btn" onClick={p.onFullscreen} aria-label={T('Tam ekran', 'Fullscreen')}>
                {p.fullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
              </button>
            )}
            <button type="button" className="icon-btn" onClick={p.onPause} aria-label={T('Duraklat (Esc)', 'Pause (Esc)')} title={T('Duraklat (Esc)', 'Pause (Esc)')}>
              <Pause size={17} />
            </button>
          </div>
          {hud.timeLeft !== null && (
            <div className={`clock ${hud.timeLeft <= 10 ? 'is-last' : ''}`}>
              {Math.floor(Math.ceil(hud.timeLeft) / 60)}:{String(Math.ceil(hud.timeLeft) % 60).padStart(2, '0')}
            </div>
          )}
          {early && (
            <div className="brief">
              {p.brief && <b>{p.brief}</b>}
              {p.missions.map((n) => {
                const m = missionAt(n);
                return (
                  <span key={n} className={missionProgress(m, hud.stats) >= 1 ? 'is-done' : ''}>
                    {missionText(m)}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      </header>

      <Radar hud={hud} />
      {/* The instruments in the car do this job; a phone screen is too small to read them */}
      {(!p.isCockpit || p.showTouch || !hud.realInterior) && <Speedometer hud={hud} />}
      {hpPct < 30 && <div className="damage-vignette" />}
      {hud.frenzy > 0 && <div className="frenzy-veil" />}
      {hud.driftPts > 0 && (
        <div className="drift">
          <span>DRIFT {hud.driftAngle}°</span>
          <strong>+{num(hud.driftPts)}</strong>
        </div>
      )}
      {hud.busted > 0.04 && (
        <div className={`bust ${hud.busted > 0.6 ? 'is-close' : ''}`} role="alert">
          <Magnet size={16} />
          <strong>{T('KAÇ! YAKALANIYORSUN', 'MOVE! YOU ARE GETTING BUSTED')}</strong>
          <i>
            <u style={{ transform: `scaleX(${hud.busted})` }} />
          </i>
        </div>
      )}
      {p.showHints && early && !p.showTouch && (
        <div className="keys">
          <span><kbd>W</kbd>{T('gaz', 'gas')}</span>
          <span><kbd>A</kbd><kbd>D</kbd>{T('direksiyon', 'steer')}</span>
          <span><kbd>S</kbd>{T('fren', 'brake')}</span>
          <span><kbd>Space</kbd>drift</span>
          <span><kbd>Shift</kbd>nitro</span>
        </div>
      )}
      {p.showHints && early && p.showTouch && <div className="keys">{T('Dönmek için parmağını sola veya sağa kaydır', 'Slide your thumb left or right to steer')}</div>}
    </>
  );
}
