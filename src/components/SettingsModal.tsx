import React from 'react';
import { Camera, CloudSun, Droplets, Gamepad2, Gauge, Keyboard, MonitorCog, Sliders, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import {
  applyQualityPreset,
  Atmosphere,
  ATMOSPHERE_LABELS,
  CAMERA_LABELS,
  CameraMode,
  ControlLayout,
  GameSettings,
  GraphicsStyle,
  PixelQuality,
  QUALITY_LABELS,
  QualityPreset,
  VIOLENCE_LABELS,
  ViolenceLevel,
} from '../game/settings';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (patch: Partial<GameSettings>) => void;
  onClose: () => void;
  inGame: boolean;
}

const SIZE_PRESETS: { label: string; value: number }[] = [
  { label: 'Küçük', value: 0.8 },
  { label: 'Normal', value: 1.0 },
  { label: 'Büyük', value: 1.2 },
  { label: 'Dev', value: 1.4 },
];

const LAYOUT_PRESETS: { id: ControlLayout; label: string; desc: string }[] = [
  { id: 'right-handed', label: 'Sağlak', desc: 'Sol: Yön · Sağ: Nitro/Fren' },
  { id: 'left-handed', label: 'Solak', desc: 'Sol: Nitro/Fren · Sağ: Yön' },
  { id: 'split', label: 'Çift Yan', desc: 'Sol/Sağ Köşe · Orta Nitro' },
];

const QUALITY_DESC: Record<QualityPreset, string> = {
  low: 'Gölge yok · 3×3 blok',
  medium: 'Basit gölge · 3×3',
  high: 'Yumuşak gölge · 5×5',
  ultra: '2048 gölge · 5×5 · HDR+',
};

const ATMOS_DESC: Record<Atmosphere, string> = {
  sunset: 'Altın saat, uzun gölgeler',
  neon: 'Neon tabelalar, gece metropol',
  rain: 'Islak asfalt, şimşek, yağmur',
  fog: 'Manhunt tarzı sisli karanlık',
};

const VIOLENCE_DESC: Record<ViolenceLevel, string> = {
  extreme: 'Uzuv kopması, iç organlar, cesetler',
  high: 'Kan, lastik izi, cam sıçraması',
  arcade: 'Klasik çizgi-film kaos',
  clean: 'Kansız · yıldız efektleri',
};

const CAMERAS: CameraMode[] = ['isometric', 'chase', 'cockpit'];

const ASSISTS: { value: number; label: string; desc: string }[] = [
  { value: 0.9, label: 'Tam Yardım', desc: 'Çekiş + denge kontrolü' },
  { value: 0.6, label: 'Spor', desc: 'Dengeli · drift Space ile' },
  { value: 0, label: 'Simülasyon', desc: 'En az yardım · daha canlı arka' },
];

const KEYBOARD_GUIDE: { keys: string[]; desc: string }[] = [
  { keys: ['W', '↑'], desc: 'Gaz' },
  { keys: ['S', '↓'], desc: 'Fren · durunca Geri Vites' },
  { keys: ['A', 'D', '←', '→'], desc: 'Direksiyon' },
  { keys: ['Space'], desc: 'El Freni (Drift)' },
  { keys: ['Shift', 'N'], desc: 'Nitro (basılı tut)' },
  { keys: ['C'], desc: 'Kamera: 2.5D / Takip / Kokpit' },
  { keys: ['G'], desc: 'Grafik: Gerçekçi ↔ Piksel' },
  { keys: ['Esc', 'P'], desc: 'Duraklat & Ayarlar' },
];

function Toggle({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" className={`toggle-btn ${on ? 'is-on' : ''}`} onClick={onClick} aria-pressed={on}>
      <span className="toggle-knob" />
      <span>{label}</span>
    </button>
  );
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose, inGame }) => {
  const isPixel = settings.graphicsStyle === 'pixel';
  return (
    <div className="overlay-backdrop settings-backdrop" onClick={onClose}>
      <div className="menu-card settings-card" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <div className="settings-title">
            <Sliders size={17} />
            <h2>{inGame ? 'DURAKLATILDI · AYARLAR' : 'AYARLAR'}</h2>
          </div>
          <button type="button" className="hud-icon-btn" onClick={onClose} aria-label="Kapat">
            <X size={17} />
          </button>
        </div>

        <div className="settings-scroll">
          {/* Graphics style */}
          <div className="setting-group">
            <span className="setting-label">
              <Sparkles size={13} /> Grafik Modu <kbd>G</kbd>
            </span>
            <div className="segmented-2">
              {(
                [
                  { id: 'realistic', title: 'Ultra Gerçekçi', sub: 'PBR doku · HDR · gerçek gölge' },
                  { id: 'pixel', title: 'Piksel Mod', sub: 'Retro keskin piksel sanatı' },
                ] as { id: GraphicsStyle; title: string; sub: string }[]
              ).map((g) => (
                <button key={g.id} type="button" className={`seg-btn ${settings.graphicsStyle === g.id ? 'is-active' : ''}`} onClick={() => onChange({ graphicsStyle: g.id })}>
                  <strong>{g.title}</strong>
                  <span>{g.sub}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Quality preset */}
          <div className="setting-group">
            <span className="setting-label">
              <MonitorCog size={13} /> Kalite Ön Ayarı
            </span>
            <div className="segmented-4">
              {(['low', 'medium', 'high', 'ultra'] as QualityPreset[]).map((q) => (
                <button key={q} type="button" className={`seg-btn ${settings.qualityPreset === q ? 'is-active' : ''}`} onClick={() => onChange(applyQualityPreset(q))}>
                  <strong>{QUALITY_LABELS[q]}</strong>
                  <span>{QUALITY_DESC[q]}</span>
                </button>
              ))}
            </div>
            <div className="toggle-row">
              <Toggle on={settings.shadows} label="Gölgeler" onClick={() => onChange({ shadows: !settings.shadows })} />
              <Toggle on={settings.hdrReflections} label="HDR Yansımalar" onClick={() => onChange({ hdrReflections: !settings.hdrReflections })} />
              <Toggle on={settings.bloom} label="Işıma (Bloom)" onClick={() => onChange({ bloom: !settings.bloom })} />
            </div>
            <div className="toggle-row">
              <Toggle on={settings.autoOptimize} label="Oto FPS Optimizasyon" onClick={() => onChange({ autoOptimize: !settings.autoOptimize })} />
              <Toggle on={settings.showFps} label="FPS Göster" onClick={() => onChange({ showFps: !settings.showFps })} />
            </div>
            <label className="slider-box">
              <span className="setting-label">
                Çözünürlük Ölçeği (Web Performans) <em>%{Math.round(settings.renderScale * 100)}</em>
              </span>
              <input
                type="range"
                min={50}
                max={100}
                step={5}
                value={Math.round(settings.renderScale * 100)}
                onChange={(e) => onChange({ renderScale: Number(e.target.value) / 100 })}
              />
            </label>
          </div>

          {/* Atmosphere */}
          <div className="setting-group">
            <span className="setting-label">
              <CloudSun size={13} /> Atmosfer
            </span>
            <div className="segmented-4">
              {(['sunset', 'neon', 'rain', 'fog'] as Atmosphere[]).map((a) => (
                <button key={a} type="button" className={`seg-btn ${settings.atmosphere === a ? 'is-active' : ''}`} onClick={() => onChange({ atmosphere: a })}>
                  <strong>{ATMOSPHERE_LABELS[a]}</strong>
                  <span>{ATMOS_DESC[a]}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Camera */}
          <div className="setting-group">
            <span className="setting-label">
              <Camera size={13} /> Kamera <kbd>C</kbd>
            </span>
            <div className="segmented-3">
              {CAMERAS.map((cam) => (
                <button key={cam} type="button" className={`seg-btn compact ${settings.cameraMode === cam ? 'is-active' : ''}`} onClick={() => onChange({ cameraMode: cam })}>
                  {CAMERA_LABELS[cam]}
                </button>
              ))}
            </div>
          </div>

          {/* Driving assists & Auto-Gas */}
          <div className="setting-group">
            <span className="setting-label">
              <Gauge size={13} /> Sürüş Yardımı &amp; Gaz Modu
            </span>
            <div className="segmented-3 has-desc">
              {ASSISTS.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  className={`seg-btn ${Math.abs(settings.drivingAssist - a.value) < 0.05 ? 'is-active' : ''}`}
                  onClick={() => onChange({ drivingAssist: a.value })}
                >
                  <strong>{a.label}</strong>
                  <span>{a.desc}</span>
                </button>
              ))}
            </div>
            <div className="toggle-row">
              <Toggle
                on={settings.autoGas}
                label="Oto Gaz (Mobilde Önerilen)"
                onClick={() => onChange({ autoGas: !settings.autoGas })}
              />
            </div>
          </div>

          {/* Violence + Pixel sharpness */}
          <div className="setting-bottom-row">
            <div className="setting-group flex-1">
              <span className="setting-label">
                <Droplets size={13} /> Şiddet Seviyesi
              </span>
              <div className="segmented-4">
                {(['extreme', 'high', 'arcade', 'clean'] as ViolenceLevel[]).map((v) => (
                  <button key={v} type="button" className={`seg-btn ${settings.violence === v ? 'is-active' : ''}`} onClick={() => onChange({ violence: v })}>
                    <strong>{VIOLENCE_LABELS[v]}</strong>
                    <span>{VIOLENCE_DESC[v]}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="setting-bottom-row">
            <div className={`setting-group flex-1 ${isPixel ? '' : 'is-dim'}`}>
              <span className="setting-label">
                <Gauge size={13} /> Piksel Keskinliği {isPixel ? '' : '(Piksel Mod)'}
              </span>
              <div className="segmented-3">
                {(
                  [
                    { id: 'retro', label: 'Retro 340p' },
                    { id: 'high', label: 'HD 580p' },
                    { id: 'ultra', label: 'Ultra' },
                  ] as { id: PixelQuality; label: string }[]
                ).map((q) => (
                  <button key={q.id} type="button" className={`seg-btn compact ${settings.pixelQuality === q.id ? 'is-active' : ''}`} onClick={() => onChange({ pixelQuality: q.id })}>
                    {q.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="setting-group">
              <span className="setting-label">Ses</span>
              <button type="button" className={`seg-btn compact audio-toggle ${!settings.muted ? 'is-active' : ''}`} onClick={() => onChange({ muted: !settings.muted })}>
                {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                {settings.muted ? 'Kapalı' : 'Açık'}
              </button>
            </div>
          </div>

          {/* Handedness */}
          <div className="setting-group">
            <span className="setting-label">
              <Gamepad2 size={13} /> El Tercihi &amp; Mobil Düzen
            </span>
            <div className="segmented-3 has-desc">
              {LAYOUT_PRESETS.map((opt) => (
                <button key={opt.id} type="button" className={`seg-btn ${settings.controlLayout === opt.id ? 'is-active' : ''}`} onClick={() => onChange({ controlLayout: opt.id })}>
                  <strong>{opt.label}</strong>
                  <span>{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="setting-group">
            <span className="setting-label">
              Tuş Boyutu <em>%{Math.round(settings.buttonScale * 100)}</em>
            </span>
            <div className="segmented-4">
              {SIZE_PRESETS.map((p) => (
                <button key={p.value} type="button" className={`seg-btn compact ${Math.abs(settings.buttonScale - p.value) < 0.05 ? 'is-active' : ''}`} onClick={() => onChange({ buttonScale: p.value })}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="setting-sliders-row">
            <label className="slider-box">
              <span className="setting-label">
                Alt Boşluk <em>{settings.bottomOffset}px</em>
              </span>
              <input type="range" min={10} max={72} step={2} value={settings.bottomOffset} onChange={(e) => onChange({ bottomOffset: Number(e.target.value) })} />
            </label>
            <label className="slider-box">
              <span className="setting-label">
                Saydamlık <em>%{Math.round(settings.buttonOpacity * 100)}</em>
              </span>
              <input type="range" min={45} max={95} step={5} value={Math.round(settings.buttonOpacity * 100)} onChange={(e) => onChange({ buttonOpacity: Number(e.target.value) / 100 })} />
            </label>
          </div>

          <div className="controls-guide-box">
            <div className="controls-guide-title">
              <Keyboard size={14} /> KONTROL REHBERİ
            </div>
            <div className="controls-guide-list">
              {KEYBOARD_GUIDE.map((item) => (
                <div key={item.desc} className="guide-row">
                  <span className="guide-keys">
                    {item.keys.map((k) => (
                      <kbd key={k}>{k}</kbd>
                    ))}
                  </span>
                  <span>{item.desc}</span>
                </div>
              ))}
            </div>
            <div className="guide-mobile-note">
              <strong>Mobil / Tablet:</strong> Yön pedinde parmağını kaydırarak direksiyon çevir; <strong>DRİFT</strong> ile el freni,{' '}
              <strong>NİTRO</strong> ile turbo, <strong>FREN</strong> ile yavaşla/geri vites (Oto Gaz kapalıyken <strong>GAZ</strong> pedalını basılı tut).
            </div>
          </div>

          <div className="credits-box">
            <strong>Varlıklar & Lisanslar</strong>
            <span>
              Dokular, HDRI ve sokak objeleri (çöp kutusu, varil, poşet, lastik, kasa, elektrik panosu, çimento torbası, sıçan): Poly Haven (CC0) ·
              Ferrari 458, Soldier, Michelle, ReadyPlayerMe avatarı, Parrot, Stork: three.js örnek modelleri · Trafik/polis aracı: Khronos glTF
              Car Concept (CC-BY 4.0) · Fox: PixelMannen (CC0), rig @tomkranis (CC-BY 4.0) · Organlar, otobüs/kamyonet/SWAT, şehir ve sesler
              prosedürel olarak üretilir.
            </span>
          </div>
        </div>

        <button type="button" className="btn-play" onClick={onClose}>
          {inGame ? 'OYUNA DÖN' : 'KAYDET VE KAPAT'}
        </button>
      </div>
    </div>
  );
};
