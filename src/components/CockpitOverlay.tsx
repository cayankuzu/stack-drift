import { T } from '../i18n';
import React from 'react';

interface CockpitOverlayProps {
  steerVisual: number; // -1..1
  speedKmh: number;
  rpm: number; // 0..1
  gear: number;
  hpPct: number;
  nitro: number;
  nitroActive: boolean;
  splatterAlpha: number; // 0..1
  accentColor: string;
  /** The 3D model has a real interior (Ferrari): skip the painted cabin frame & wheel. */
  realInterior: boolean;
}

export const CockpitOverlay: React.FC<CockpitOverlayProps> = ({
  steerVisual,
  speedKmh,
  rpm,
  gear,
  hpPct,
  nitro,
  nitroActive,
  splatterAlpha,
  accentColor,
  realInterior,
}) => {
  const wheelDeg = steerVisual * 66;
  const rpmBars = Math.min(10, Math.max(1, Math.round(rpm * 10)));

  return (
    <div className={`cockpit-overlay ${realInterior ? 'is-real-interior' : ''}`} aria-hidden="true">
      {!realInterior && (
        <>
      {/* True Inside-Car Cabin Frame: Roof Headliner, Sun Visors, Angled A-Pillars & Rearview Mirror */}
      <svg className="cockpit-cabin-frame" viewBox="0 0 1280 800" preserveAspectRatio="none">
        {/* Top roof headliner */}
        <path d="M0 0 L1280 0 L1280 42 L1175 68 L105 68 L0 42 Z" fill="#0b101b" />
        {/* Left & Right slanted interior A-pillars connecting roof to dashboard */}
        <polygon points="0,0 112,0 44,690 0,690" fill="#0f172a" />
        <polygon points="104,0 116,0 52,690 42,690" fill="#1e293b" />
        <polygon points="1280,0 1168,0 1236,690 1280,690" fill="#0f172a" />
        <polygon points="1176,0 1164,0 1228,690 1238,690" fill="#1e293b" />
        {/* Resting windshield wiper blades at bottom glass edge */}
        <line x1="210" y1="678" x2="540" y2="660" stroke="#090d16" strokeWidth="7" strokeLinecap="round" />
        <line x1="690" y1="678" x2="1020" y2="662" stroke="#090d16" strokeWidth="7" strokeLinecap="round" />
        {/* Curved deep interior dashboard cowl */}
        <path
          d="M0 676 Q320 634 640 658 Q960 680 1280 660 L1280 800 L0 800 Z"
          fill="#0d1322"
          stroke="#273449"
          strokeWidth="4"
        />
        {/* Accent car-color interior trim line running across passenger dash */}
        <path
          d="M620 704 Q940 722 1255 702"
          fill="none"
          stroke={accentColor}
          strokeWidth="5"
          opacity="0.85"
        />
      </svg>

      {/* Hanging Rearview Mirror */}
      <div className="cockpit-roof-bar">
        <div className="cockpit-mirror">
          <div className="cockpit-mirror-glass" />
        </div>
      </div>
        </>
      )}

      {/* Windshield Cracks at Low HP */}
      {hpPct < 58 && (
        <svg className="cockpit-cracks" viewBox="0 0 320 180" preserveAspectRatio="none">
          <g stroke="#e2e8f0" strokeWidth="1.2" fill="none" opacity={hpPct < 30 ? 0.85 : 0.45}>
            <polyline points="268,26 254,40 242,48 228,66" />
            <polyline points="254,40 264,58 274,72" />
            <polyline points="242,48 226,44 214,34" />
          </g>
          {hpPct < 30 && (
            <g stroke="#f8fafc" strokeWidth="1.3" fill="none" opacity="0.82">
              <polyline points="46,38 64,52 78,70 96,82" />
              <polyline points="64,52 54,74 44,92" />
              <polyline points="78,70 100,66 116,58" />
            </g>
          )}
        </svg>
      )}

      {/* Retro Splatter Drops on Windshield */}
      {splatterAlpha > 0.03 && (
        <svg
          className="cockpit-splatter"
          viewBox="0 0 320 180"
          preserveAspectRatio="none"
          style={{ opacity: splatterAlpha * 0.82 }}
        >
          <circle cx="52" cy="48" r="6" fill="#dc2626" />
          <rect x="50" y="52" width="3" height="14" rx="1.5" fill="#991b1b" />
          <circle cx="42" cy="54" r="3" fill="#ef4444" />

          <circle cx="238" cy="42" r="7" fill="#b91c1c" />
          <rect x="236" y="47" width="3.5" height="16" rx="1.5" fill="#7f1d1d" />
          <circle cx="250" cy="46" r="3.5" fill="#dc2626" />

          <circle cx="142" cy="28" r="4.5" fill="#dc2626" />
          <rect x="141" y="31" width="2.5" height="9" rx="1" fill="#991b1b" />
        </svg>
      )}

      {/* Driver-Side Steering Wheel & Center-Console Gauge Cluster */}
      <div className="cockpit-dash-v4">
        {!realInterior && (
        <div className="cockpit-driver-zone">
          <div className="cockpit-wheel-wrap">
            <svg
              className="cockpit-wheel-svg"
              viewBox="0 0 150 150"
              style={{ transform: `rotate(${wheelDeg.toFixed(1)}deg)` }}
            >
              <circle cx="75" cy="75" r="58" fill="none" stroke="#060911" strokeWidth="18" />
              <circle cx="75" cy="75" r="58" fill="none" stroke="#1e293b" strokeWidth="11" />
              <circle cx="75" cy="75" r="58" fill="none" stroke="#334155" strokeWidth="2" strokeDasharray="6 6" />
              {/* Top 12-o'clock racing stitch stripe */}
              <rect x="70" y="8" width="10" height="15" rx="2" fill={accentColor} />
              {/* Gloved driver hands gripping at 9 & 3 o'clock! */}
              <rect x="9" y="59" width="16" height="32" rx="7" fill="#0f172a" stroke="#475569" strokeWidth="2.5" />
              <rect x="125" y="59" width="16" height="32" rx="7" fill="#0f172a" stroke="#475569" strokeWidth="2.5" />
              {/* Brushed aluminum 3-spoke core */}
              <path d="M25 69 L125 69 L121 82 L29 82 Z" fill="#334155" />
              <path d="M67 79 L83 79 L80 128 L70 128 Z" fill="#1e293b" />
              {/* Center horn boss */}
              <circle cx="75" cy="75" r="21" fill="#0f172a" stroke="#475569" strokeWidth="3" />
              <circle cx="75" cy="75" r="10" fill={accentColor} />
              <circle cx="75" cy="75" r="5" fill="#0f172a" />
            </svg>
          </div>
        </div>
        )}

        {/* Center Illuminated Gauge Cluster */}
        <div className="cockpit-cluster">
          <div className="cluster-rpm">
            {Array.from({ length: 10 }, (_, idx) => (
              <span
                key={idx}
                className={`rpm-led ${idx < rpmBars ? 'is-on' : ''} ${idx >= 7 ? 'is-red' : ''}`}
              />
            ))}
          </div>
          <div className="cluster-speed">
            <strong>{speedKmh}</strong>
            <span>{T('KM/S', 'KM/H')} · {gear > 0 ? T(`${gear}. VİTES`, `GEAR ${gear}`) : gear < 0 ? T('GERİ', 'REV') : 'N'}</span>
          </div>
          <div className="cluster-status-row">
            <span className={`cluster-lamp ${hpPct < 35 ? 'is-danger' : ''}`}>HASAR</span>
            <span className={`cluster-lamp ${nitroActive ? 'is-nitro' : nitro >= 24 ? 'is-ready' : ''}`}>
              NİTRO %{nitro}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
