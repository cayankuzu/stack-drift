import React from 'react';
import { Camera, CloudSun, Gamepad2, MonitorCog, Sliders, Volume2, VolumeX, X } from 'lucide-react';
import {
  applyQualityPreset,
  Atmosphere,
  ATMOSPHERE_LABELS,
  CAMERA_LABELS,
  CameraMode,
  ControlLayout,
  GameSettings,
  QUALITY_LABELS,
  QualityPreset,
  TouchControlsMode,
} from '../game/settings';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
  inGame: boolean;
}

const CAMERAS: CameraMode[] = ['chase', 'cockpit', 'isometric'];
const QUALITIES: QualityPreset[] = ['low', 'medium', 'high'];
const ATMOSPHERES: Atmosphere[] = ['sunset', 'neon', 'rain', 'fog'];
const TOUCH_MODES: { id: TouchControlsMode; label: string }[] = [
  { id: 'auto', label: 'Oto' },
  { id: 'on', label: 'Açık' },
  { id: 'off', label: 'Kapalı' },
];
const LAYOUTS: { id: ControlLayout; label: string }[] = [
  { id: 'right-handed', label: 'Sağlak' },
  { id: 'left-handed', label: 'Solak' },
  { id: 'split', label: 'Çift Yan' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose, inGame }) => {
  return (
    <div className="overlay-backdrop settings-backdrop" onClick={onClose}>
      <div className="menu-card settings-card clean-settings" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <div className="settings-title">
            <Sliders size={16} />
            <h2>{inGame ? 'DURAKLATILDI' : 'AYARLAR'}</h2>
          </div>
          <button type="button" className="hud-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={16} />
          </button>
        </div>

        <div className="settings-scroll">
          {/* Graphics: Realistic PBR Low / Med / High */}
          <div className="setting-group">
            <span className="setting-label">
              <MonitorCog size={13} /> Grafik (Gerçekçi PBR)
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

          {/* Volume & Per-Category Audio Mix */}
          <div className="setting-group">
            <span className="setting-label">
              {settings.muted ? <VolumeX size={13} /> : <Volume2 size={13} />} Genel Ses{' '}
              <em>{settings.muted ? 'Kapalı' : `%${Math.round(settings.volume * 100)}`}</em>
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
            <div className="mix-grid">
              <label className="mix-item">
                <span>Motor & Sürüş <em>%{Math.round(settings.engineVolume * 100)}</em></span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="clean-slider"
                  aria-label="Motor ve Sürüş Sesi"
                  value={Math.round(settings.engineVolume * 100)}
                  onChange={(e) => onChange({ engineVolume: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="mix-item">
                <span>Çarpışma & Yıkım <em>%{Math.round(settings.sfxVolume * 100)}</em></span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="clean-slider"
                  aria-label="Çarpışma ve Yıkım Sesi"
                  value={Math.round(settings.sfxVolume * 100)}
                  onChange={(e) => onChange({ sfxVolume: Number(e.target.value) / 100 })}
                />
              </label>
              <label className="mix-item">
                <span>Çığlıklar & Ezilme <em>%{Math.round(settings.screamVolume * 100)}</em></span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  className="clean-slider"
                  aria-label="Çığlıklar ve Ezilme Sesi"
                  value={Math.round(settings.screamVolume * 100)}
                  onChange={(e) => onChange({ screamVolume: Number(e.target.value) / 100 })}
                />
              </label>
            </div>
          </div>

          {/* Camera */}
          <div className="setting-group">
            <span className="setting-label">
              <Camera size={13} /> Kamera <kbd>C</kbd>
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

          {/* Atmosphere */}
          <div className="setting-group">
            <span className="setting-label">
              <CloudSun size={13} /> Atmosfer
            </span>
            <div className="segmented-4">
              {ATMOSPHERES.map((a) => (
                <button
                  key={a}
                  type="button"
                  className={`seg-btn compact ${settings.atmosphere === a ? 'is-active' : ''}`}
                  onClick={() => onChange({ atmosphere: a })}
                >
                  {ATMOSPHERE_LABELS[a]}
                </button>
              ))}
            </div>
          </div>

          {/* Controls */}
          <div className="setting-group">
            <span className="setting-label">
              <Gamepad2 size={13} /> Kontroller
            </span>
            <div className="segmented-3">
              {TOUCH_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`seg-btn compact ${settings.touchControls === m.id ? 'is-active' : ''}`}
                  onClick={() => onChange({ touchControls: m.id })}
                >
                  Dokunmatik: {m.label}
                </button>
              ))}
            </div>
            {settings.touchControls !== 'off' && (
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
            )}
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
                className={`toggle-btn ${settings.showFps ? 'is-on' : ''}`}
                onClick={() => onChange({ showFps: !settings.showFps })}
                aria-pressed={settings.showFps}
              >
                <span className="toggle-knob" />
                <span>FPS</span>
              </button>
            </div>
            <div className="controls-hint compact-keys">
              <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> Sür · <kbd>Space</kbd> Drift · <kbd>Shift</kbd> Nitro · <kbd>C</kbd> Kamera · <kbd>R</kbd> Sıfırla
            </div>
          </div>
        </div>

        <button type="button" className="btn-play" onClick={onClose}>
          {inGame ? 'DEVAM ET' : 'TAMAM'}
        </button>
      </div>
    </div>
  );
};
