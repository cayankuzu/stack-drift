import React from 'react';
import { Camera, Gamepad2, MonitorCog, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import {
  applyQualityPreset,
  CAMERA_LABELS,
  CameraMode,
  ControlLayout,
  GameSettings,
  isTouchDevice,
  QUALITY_LABELS,
  QualityPreset,
} from '../game/settings';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
  inGame: boolean;
}

const CAMERAS: CameraMode[] = ['chase', 'cockpit', 'isometric'];
const QUALITIES: QualityPreset[] = ['low', 'medium', 'high'];
const LAYOUTS: { id: ControlLayout; label: string }[] = [
  { id: 'right-handed', label: 'Sağlak' },
  { id: 'left-handed', label: 'Solak' },
  { id: 'split', label: 'Çift Yan' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose, inGame }) => {
  const touch = settings.touchControls === 'on' || (settings.touchControls === 'auto' && isTouchDevice());
  return (
    <div className="overlay-backdrop settings-backdrop" onClick={onClose}>
      <div className="menu-card settings-card clean-settings" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <div className="settings-title">
            <Sliders size={16} />
            <h2>{inGame ? 'DURAKLADI' : 'AYARLAR'}</h2>
          </div>
          <button type="button" className="hud-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <div className="settings-scroll">
          <div className="setting-group">
            <span className="setting-label">
              <MonitorCog size={13} /> Grafik
            </span>
            <div className="segmented-3">
              {QUALITIES.map((q) => (
                <button
                  key={q}
                  type="button"
                  className={`seg-btn compact ${settings.qualityPreset === q ? 'is-active' : ''}`}
                  onClick={() => onChange(applyQualityPreset(q))}
                >
                  {QUALITY_LABELS[q]}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-label">
              {settings.muted ? <VolumeX size={13} /> : <Volume2 size={13} />} Ses
            </span>
            <div className="volume-row">
              <button
                type="button"
                className={`hud-icon-btn ${!settings.muted ? 'is-active-icon' : ''}`}
                onClick={() => onChange({ muted: !settings.muted })}
                aria-label="Sesi kapat veya aç"
              >
                {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                className="clean-slider"
                aria-label="Genel Ses"
                value={settings.muted ? 0 : Math.round(settings.volume * 100)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100;
                  onChange({ volume: v, muted: v === 0 });
                }}
              />
            </div>
            <div className="mix-grid two">
              <label className="mix-item">
                <span>Motor</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="clean-slider"
                  aria-label="Motor Sesi"
                  value={Math.round(settings.engineVolume * 100)}
                  onChange={(e) => onChange({ engineVolume: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="mix-item">
                <span>Çığlık</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="clean-slider"
                  aria-label="Çığlık Sesi"
                  value={Math.round(settings.screamVolume * 100)}
                  onChange={(e) => onChange({ screamVolume: Number(e.target.value) / 100 })}
                />
              </label>
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-label">
              <Camera size={13} /> Kamera
            </span>
            <div className="segmented-3">
              {CAMERAS.map((cam) => (
                <button
                  key={cam}
                  type="button"
                  className={`seg-btn compact ${settings.cameraMode === cam ? 'is-active' : ''}`}
                  onClick={() => onChange({ cameraMode: cam })}
                >
                  {CAMERA_LABELS[cam]}
                </button>
              ))}
            </div>
          </div>

          {touch ? (
            <div className="setting-group">
              <span className="setting-label">
                <Gamepad2 size={13} /> Kontrol
              </span>
              <div className="segmented-3">
                {LAYOUTS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    className={`seg-btn compact ${settings.controlLayout === l.id ? 'is-active' : ''}`}
                    onClick={() => onChange({ controlLayout: l.id })}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <div className="mix-grid touch-tune">
                <label className="mix-item">
                  <span>Buton Boyutu · %{Math.round(settings.buttonScale * 100)}</span>
                  <input
                    type="range"
                    min={75}
                    max={150}
                    step={5}
                    className="clean-slider"
                    aria-label="Buton Boyutu"
                    value={Math.round(settings.buttonScale * 100)}
                    onChange={(e) => onChange({ buttonScale: Number(e.target.value) / 100 })}
                  />
                </label>
                <label className="mix-item">
                  <span>Saydamlık · %{Math.round(settings.buttonOpacity * 100)}</span>
                  <input
                    type="range"
                    min={35}
                    max={100}
                    step={5}
                    className="clean-slider"
                    aria-label="Buton Saydamlığı"
                    value={Math.round(settings.buttonOpacity * 100)}
                    onChange={(e) => onChange({ buttonOpacity: Number(e.target.value) / 100 })}
                  />
                </label>
                <label className="mix-item">
                  <span>Yükseklik · {settings.bottomOffset}px</span>
                  <input
                    type="range"
                    min={8}
                    max={84}
                    step={4}
                    className="clean-slider"
                    aria-label="Buton Yüksekliği"
                    value={settings.bottomOffset}
                    onChange={(e) => onChange({ bottomOffset: Number(e.target.value) })}
                  />
                </label>
                <label className="mix-item">
                  <span>Sürüş Yardımı · %{Math.round(settings.drivingAssist * 100)}</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={10}
                    className="clean-slider"
                    aria-label="Sürüş Yardımı"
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
                  <span>Oto Gaz</span>
                </button>
                <button
                  type="button"
                  className={`toggle-btn ${settings.autoFullscreen ? 'is-on' : ''}`}
                  onClick={() => onChange({ autoFullscreen: !settings.autoFullscreen })}
                  aria-pressed={settings.autoFullscreen}
                >
                  <span className="toggle-knob" />
                  <span>Oto Tam Ekran</span>
                </button>
              </div>
              <button
                type="button"
                className="seg-btn compact reset-touch-btn"
                onClick={() => onChange({ buttonScale: 1.1, buttonOpacity: 0.8, bottomOffset: 20 })}
              >
                Butonları Sıfırla
              </button>
            </div>
          ) : (
            <div className="controls-hint compact-keys">
              <kbd>WASD</kbd> Sür · <kbd>Space</kbd> Drift · <kbd>Shift</kbd> Nitro · <kbd>C</kbd> Kamera
            </div>
          )}
        </div>

        <button type="button" className="btn-play" onClick={onClose}>
          {inGame ? 'DEVAM ET' : 'TAMAM'}
        </button>
        <a className="credits-link" href={`${import.meta.env.BASE_URL}assets/sfx/CREDITS.txt`} target="_blank" rel="noreferrer">
          Ses &amp; model kaynakları (CC0 / CC-BY)
        </a>
      </div>
    </div>
  );
};
