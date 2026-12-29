import React, { useState } from 'react';
import { Camera, Clapperboard, Droplets, Gamepad2, Home, Languages, MonitorCog, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import {
  applyQualityPreset,
  CameraMode,
  ControlLayout,
  GameSettings,
  isTouchDevice,
  QualityPreset,
  GORE_LEVELS,
} from '../game/settings';
import { getLang, setLang, T } from '../i18n';
import { cameraName, qualityName, violenceName } from '../labels';
import { IS_APP } from '../platform';
import { clipMime } from '../share/clip';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
  inGame: boolean;
  onRestart: () => void;
  onQuit: () => void;
}

const CAMERAS: CameraMode[] = ['chase', 'cockpit', 'isometric'];
const QUALITIES: QualityPreset[] = ['low', 'medium', 'high', 'ultra'];
const GORE = GORE_LEVELS;
const LAYOUTS: { id: ControlLayout; tr: string; en: string }[] = [
  { id: 'right-handed', tr: 'Sağlak', en: 'Right-handed' },
  { id: 'left-handed', tr: 'Solak', en: 'Left-handed' },
  { id: 'split', tr: 'İki yan', en: 'Split' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose, inGame, onRestart, onQuit }) => {
  const touch = settings.touchControls === 'on' || (settings.touchControls === 'auto' && isTouchDevice());
  const [credits, setCredits] = useState('');
  // The app has no browser tab to open: the text unfolds under the link, a second press folds it away
  const showCredits = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!IS_APP) return;
    e.preventDefault();
    if (credits) return setCredits('');
    void fetch(e.currentTarget.href).then((r) => r.text()).then(setCredits, () => undefined);
  };
  return (
    <div className="overlay-backdrop settings-backdrop" onClick={onClose}>
      <div className="menu-card settings-card clean-settings" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <div className="settings-title">
            <h2>{inGame ? T('DURAKLADI', 'PAUSED') : T('AYARLAR', 'SETTINGS')}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label={T('Kapat', 'Close')}>
            <X size={16} />
          </button>
        </div>

        <div className="settings-scroll">
          {inGame && (
            <div className="pause-row">
              <button type="button" className="btn" onClick={onRestart}>
                <RotateCcw size={16} /> {T('Baştan başla', 'Restart')}
              </button>
              <button type="button" className="btn" onClick={onQuit}>
                <Home size={16} /> {T('Menüye dön', 'Quit to menu')}
              </button>
            </div>
          )}
          <div className="setting-group">
            <span className="setting-label">
              <MonitorCog size={13} /> {T('Grafik', 'Graphics')}
            </span>
            <div className="segmented-3 is-four">
              {QUALITIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`seg-btn compact ${settings.qualityPreset === q ? 'is-active' : ''}`}
                  onClick={() => onChange(applyQualityPreset(q))}
                >
                  {qualityName(q)}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-label">
              {settings.muted ? <VolumeX size={13} /> : <Volume2 size={13} />} {T('Ses', 'Sound')}
            </span>
            <div className="volume-row">
              <button
                type="button"
                className={`icon-btn ${!settings.muted ? 'is-active-icon' : ''}`}
                onClick={() => onChange({ muted: !settings.muted })}
                aria-label={T('Sesi kapat veya aç', 'Toggle sound')}
              >
                {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                className="clean-slider"
                aria-label={T('Genel ses', 'Master volume')}
                value={settings.muted ? 0 : Math.round(settings.volume * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  onChange({ volume: v, muted: v === 0 });
                }}
              />
            </div>
            <div className="mix-grid three">
              <label className="mix-item">
                <span>{T('Müzik', 'Music')}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="clean-slider"
                  value={Math.round(settings.musicVolume * 100)}
                  onChange={(e) => onChange({ musicVolume: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="mix-item">
                <span>{T('Motor', 'Engine')}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="clean-slider"
                  value={Math.round(settings.engineVolume * 100)}
                  onChange={(e) => onChange({ engineVolume: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="mix-item">
                <span>{T('Çığlık', 'Screams')}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="clean-slider"
                  value={Math.round(settings.screamVolume * 100)}
                  onChange={(e) => onChange({ screamVolume: Number(e.target.value) / 100 })}
                />
              </label>
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-label">
              <Camera size={13} /> {T('Kamera', 'Camera')}
            </span>
            <div className="segmented-3">
              {CAMERAS.map((cam) => (
                <button
                  key={cam}
                  type="button"
                  className={`seg-btn compact ${settings.cameraMode === cam ? 'is-active' : ''}`}
                  onClick={() => onChange({ cameraMode: cam })}
                >
                  {cameraName(cam)}
                </button>
              ))}
            </div>
          </div>

          <div className="toggle-row">
            {(settings.qualityPreset === 'high' || settings.qualityPreset === 'ultra') && (
              <button type="button" className={`toggle-btn ${settings.motionBlur ? 'is-on' : ''}`} onClick={() => onChange({ motionBlur: !settings.motionBlur })} aria-pressed={settings.motionBlur}>
                <span className="toggle-knob" />
                <span>{T('Hız bulanıklığı', 'Speed blur')}</span>
              </button>
            )}
            <button type="button" className={`toggle-btn ${settings.haptics ? 'is-on' : ''}`} onClick={() => onChange({ haptics: !settings.haptics })} aria-pressed={settings.haptics}>
              <span className="toggle-knob" />
              <span>{T('Titreşim', 'Vibration')}</span>
            </button>
          </div>

          <div className="setting-group">
            <span className="setting-label">
              <Droplets size={13} /> {T('Kan seviyesi', 'Gore level')}
            </span>
            <div className="segmented-4">
              {GORE.map((v) => (
                <button key={v} type="button" className={`seg-btn compact ${settings.violence === v ? 'is-active' : ''}`} onClick={() => onChange({ violence: v })}>
                  {violenceName(v)}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-label">
              <Languages size={13} /> {T('Dil', 'Language')}
            </span>
            <div className="segmented-2">
              {(['tr', 'en'] as const).map((l) => (
                <button key={l} type="button" className={`seg-btn compact ${getLang() === l ? 'is-active' : ''}`} onClick={() => setLang(l)}>
                  {l === 'tr' ? 'Türkçe' : 'English'}
                </button>
              ))}
            </div>
          </div>

          {clipMime() && (
            <div className="setting-group">
              <span className="setting-label">
                <Clapperboard size={13} /> {T('Tur klibi kaydı', 'Run clip recording')}
              </span>
              <div className="segmented-3">
                {(['auto', 'on', 'off'] as const).map((c) => (
                  <button key={c} type="button" className={`seg-btn compact ${settings.clips === c ? 'is-active' : ''}`} onClick={() => onChange({ clips: c })}>
                    {c === 'auto' ? T('Otomatik', 'Auto') : c === 'on' ? T('Açık', 'On') : T('Kapalı', 'Off')}
                  </button>
                ))}
              </div>
            </div>
          )}

          {touch ? (
            <div className="setting-group">
              <span className="setting-label">
                <Gamepad2 size={13} /> {T('Kontrol', 'Controls')}
              </span>
              <div className="segmented-3">
                {LAYOUTS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className={`seg-btn compact ${settings.controlLayout === l.id ? 'is-active' : ''}`}
                    onClick={() => onChange({ controlLayout: l.id })}
                  >
                    {T(l.tr, l.en)}
                  </button>
                ))}
              </div>
              <div className="mix-grid touch-tune">
                <label className="mix-item">
                  <span>{T('Buton Boyutu', 'Button size')} · %{Math.round(settings.buttonScale * 100)}</span>
                  <input
                    type="range"
                    min={75}
                    max={150}
                    step={5}
                    className="clean-slider"
                    value={Math.round(settings.buttonScale * 100)}
                    onChange={(e) => onChange({ buttonScale: Number(e.target.value) / 100 })}
                  />
                </label>
                <label className="mix-item">
                  <span>{T('Saydamlık', 'Opacity')} · %{Math.round(settings.buttonOpacity * 100)}</span>
                  <input
                    type="range"
                    min={35}
                    max={100}
                    step={5}
                    className="clean-slider"
                    value={Math.round(settings.buttonOpacity * 100)}
                    onChange={(e) => onChange({ buttonOpacity: Number(e.target.value) / 100 })}
                  />
                </label>
                <label className="mix-item">
                  <span>{T('Yükseklik', 'Height')} · {settings.bottomOffset}px</span>
                  <input
                    type="range"
                    min={8}
                    max={84}
                    step={4}
                    className="clean-slider"
                    value={settings.bottomOffset}
                    onChange={(e) => onChange({ bottomOffset: Number(e.target.value) })}
                  />
                </label>
                <label className="mix-item">
                  <span>{T('Sürüş Yardımı', 'Driving assist')} · %{Math.round(settings.drivingAssist * 100)}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={10}
                    className="clean-slider"
                    value={Math.round(settings.drivingAssist * 100)}
                    onChange={(e) => onChange({ drivingAssist: Number(e.target.value) / 100 })}
                  />
                </label>
              </div>
              <div className="toggle-row">
                <button
                  type="button"
                  className={`toggle-btn ${settings.autoGas ? 'is-on' : ''}`}
                  onClick={() => onChange({ autoGas: !settings.autoGas })}
                  aria-pressed={settings.autoGas}
                >
                  <span className="toggle-knob" />
                  <span>{T('Otomatik gaz', 'Auto gas')}</span>
                </button>
                <button
                  type="button"
                  className={`toggle-btn ${settings.autoFullscreen ? 'is-on' : ''}`}
                  onClick={() => onChange({ autoFullscreen: !settings.autoFullscreen })}
                  aria-pressed={settings.autoFullscreen}
                >
                  <span className="toggle-knob" />
                  <span>{T('Otomatik tam ekran', 'Auto fullscreen')}</span>
                </button>
              </div>
              <button
                type="button"
                className="seg-btn compact reset-touch-btn"
                onClick={() => onChange({ buttonScale: 1.1, buttonOpacity: 0.8, bottomOffset: 20 })}
              >
                {T('Butonları sıfırla', 'Reset buttons')}
              </button>
            </div>
          ) : (
            <div className="keys is-static">
              <span><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>{T('sür', 'drive')}</span>
              <span><kbd>Space</kbd>drift</span>
              <span><kbd>Shift</kbd>nitro</span>
              <span><kbd>C</kbd>{T('kamera', 'camera')}</span>
              <span><kbd>R</kbd>{T('baştan', 'restart')}</span>
              <span>{T('Oyun kolu:', 'Controller:')} <kbd>RT</kbd>{T('gaz', 'gas')} <kbd>LT</kbd>{T('fren', 'brake')} <kbd>A</kbd>drift <kbd>X</kbd>nitro</span>
            </div>
          )}
        </div>

        <button type="button" className="play is-small" onClick={onClose}>
          {inGame ? T('DEVAM ET', 'RESUME') : T('TAMAM', 'DONE')}
        </button>
        <a className="credits-link" href={`${import.meta.env.BASE_URL}assets/sfx/CREDITS.txt`} target="_blank" rel="noreferrer" onClick={showCredits}>
          {T('Ses ve model kaynakları (CC0 / CC-BY)', 'Sound and model credits (CC0 / CC-BY)')}
        </a>
        {credits && <pre className="credits-text">{credits}</pre>}
      </div>
    </div>
  );
};
