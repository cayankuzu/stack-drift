import type { CarSpec } from '../game/cars';
import { carThumbs } from '../game/carThumbs';

interface CarPreviewProps {
  car: CarSpec;
  size?: 'mini' | 'card' | 'hero';
}

/**
 * Crisp side-profile illustrated preview for all 12 Stack Drift vehicles.
 * Reflects each vehicle's real silhouette, paint, accent stripes, dark tinted glass,
 * roof lightbar/taxi sign/spoilers, bullbar spikes & wheel sizes.
 */
export function CarPreview({ car, size = 'card' }: CarPreviewProps) {
  const thumb = carThumbs[car.id];
  if (thumb) {
    return (
      <div className={`car-preview-wrap is-${size} is-render`} aria-hidden="true">
        <img src={thumb} alt="" className="car-preview-img" draggable={false} />
      </div>
    );
  }
  const body = car.bodyColor;
  const accent = car.accentColor;
  const roof = car.roofColor;
  const style = car.style;

  const isMonster = style === 'monster';
  const isTruck = style === 'rig' || style === 'swat';
  const isBoxy = style === 'ambulance' || style === 'van';
  const isSport = style === 'sport' || style === 'hyper';
  const isCoupe = style === 'coupe';
  const isBuggy = style === 'buggy';
  const isPolice = style === 'police' || style === 'swat';
  const isTaxi = style === 'taxi';

  const wheelR = isMonster ? 10.5 : isTruck ? 8.6 : isBuggy ? 8.4 : 7.2;
  const wheelY = isMonster ? 39.5 : 41.5;
  const frontX = isTruck ? 94 : 91;
  const rearX = isTruck ? 27 : 29;

  return (
    <div className={`car-preview-wrap is-${size}`} aria-hidden="true">
      <svg viewBox="0 0 120 54" className="car-preview-svg" fill="none">
        {/* Ground shadow */}
        <ellipse cx="60" cy="49.5" rx="48" ry="3.2" fill="rgba(0,0,0,0.55)" />

        {/* Rear spoiler for sport / coupe / hyper */}
        {(isSport || isCoupe) && (
          <path
            d="M11 21 L22 21 L20 26 L16 26 Z"
            fill={accent}
            stroke="rgba(0,0,0,0.45)"
            strokeWidth="0.9"
          />
        )}

        {/* Main chassis silhouette per vehicle class */}
        {isMonster ? (
          <>
            {/* Lifted monster chassis & suspension struts */}
            <path d="M27 32 L27 39 M91 32 L91 39 M34 32 L84 32" stroke="#475569" strokeWidth="2.8" />
            <path
              d="M14 29 L16 20 L38 19 L46 9 L76 9 L87 19 L106 21 L108 30 L14 30 Z"
              fill={body}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
            />
            <path d="M47 11.5 L74 11.5 L82 19 L42 19 Z" fill="#0b1220" stroke="rgba(148,163,184,0.35)" strokeWidth="0.9" />
            <rect x="20" y="23" width="82" height="3" rx="1.2" fill={accent} opacity="0.9" />
          </>
        ) : style === 'rig' ? (
          <>
            {/* War Rig armored battle truck */}
            <path
              d="M10 37 L10 13 L64 13 L67 10 L90 10 L94 20 L110 22 L111 37 Z"
              fill={body}
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1"
            />
            <rect x="13" y="16" width="49" height="14" rx="1.5" fill={roof} stroke={accent} strokeWidth="1" />
            <path d="M70 13 L88 13 L91 21 L70 21 Z" fill="#0b1220" stroke="rgba(148,163,184,0.35)" strokeWidth="0.9" />
            {/* Vertical smokestack */}
            <rect x="62" y="5" width="3.2" height="12" rx="1" fill="#94a3b8" />
            <rect x="14" y="29" width="93" height="3.2" rx="1" fill={accent} />
          </>
        ) : style === 'swat' ? (
          <>
            {/* Armored SWAT tactical truck */}
            <path
              d="M11 38 L12 13 L84 13 L94 21 L109 23 L110 38 Z"
              fill={body}
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="1"
            />
            <rect x="16" y="16" width="22" height="6" rx="1" fill="#090d16" />
            <rect x="42" y="16" width="20" height="6" rx="1" fill="#090d16" />
            <path d="M68 15 L83 15 L91 22 L68 22 Z" fill="#090d16" stroke="rgba(148,163,184,0.35)" strokeWidth="0.9" />
            <rect x="14" y="27" width="92" height="3.5" rx="1" fill={accent} />
          </>
        ) : isBoxy ? (
          <>
            {/* Ambulance / Death Van */}
            <path
              d="M13 39 L14 14 L84 14 L95 22 L108 25 L109 39 Z"
              fill={body}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
            />
            <path d="M72 16 L83 16 L92 23 L72 23 Z" fill="#0b1220" stroke="rgba(148,163,184,0.35)" strokeWidth="0.9" />
            <rect x="15" y="28" width="91" height="3.2" fill={accent} />
            {style === 'ambulance' && (
              <g fill="#dc2626">
                <rect x="37" y="17.5" width="4" height="11" rx="0.6" />
                <rect x="33.5" y="21" width="11" height="4" rx="0.6" />
              </g>
            )}
            {style === 'van' && <rect x="20" y="18" width="46" height="6" rx="1" fill="#1e293b" stroke={accent} strokeWidth="0.8" />}
          </>
        ) : isBuggy ? (
          <>
            {/* Open roll-cage Chaos Buggy */}
            <path
              d="M14 36 L19 25 L42 23 L84 23 L106 27 L107 36 Z"
              fill={body}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
            />
            {/* Roll cage bars */}
            <path d="M36 24 L46 11 L74 11 L85 24 M58 11 L58 24" stroke={accent} strokeWidth="2.4" strokeLinecap="round" />
            <path d="M47 13 L73 13 L81 23 L41 23 Z" fill="rgba(11,18,32,0.75)" />
            {/* Exposed rear V8 engine */}
            <rect x="20" y="19" width="15" height="6" rx="1.2" fill="#94a3b8" />
          </>
        ) : isSport ? (
          <>
            {/* Low wide Ferrari 458 / Hyper Noir supercar */}
            <path
              d="M12 38 L15 26 L36 23 L52 14 L78 14 L92 23 L109 27 L110 38 Z"
              fill={body}
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="1"
            />
            <path d="M52 16 L76 16 L87 23.5 L42 23.5 Z" fill="#090d16" stroke="rgba(148,163,184,0.38)" strokeWidth="0.9" />
            {/* Side intake & accent trim */}
            <path d="M44 29 L62 27 L60 33 L42 33 Z" fill={roof} />
            <rect x="20" y="32" width="84" height="2.4" rx="1" fill={accent} opacity="0.85" />
          </>
        ) : (
          <>
            {/* Coupe / Muscle V8 / Taxi / Police Interceptor */}
            <path
              d="M12 39 L14 25 L34 23 L45 13 L77 13 L89 23 L108 25 L109 39 Z"
              fill={body}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
            />
            <path d="M46 15.5 L75 15.5 L85 23.5 L38 23.5 Z" fill="#090d16" stroke="rgba(148,163,184,0.38)" strokeWidth="0.9" />
            <line x1="61" y1="15.5" x2="61" y2="23.5" stroke={roof} strokeWidth="2" />
            <rect x="16" y="29" width="90" height="3" rx="1" fill={accent} opacity="0.9" />
            {style === 'muscle' && <rect x="85" y="19.5" width="12" height="4" rx="1" fill="#94a3b8" />}
          </>
        )}

        {/* Roof Police Lightbar or Taxi Sign */}
        {(isPolice || style === 'ambulance') && (
          <g>
            <rect x="52" y="9.5" width="9" height="3.6" rx="1" fill="#ef4444" />
            <rect x="61" y="9.5" width="9" height="3.6" rx="1" fill="#3b82f6" />
          </g>
        )}
        {isTaxi && (
          <g>
            <rect x="53" y="9" width="15" height="4.2" rx="1.2" fill="#facc15" stroke="#18181b" strokeWidth="1" />
            <rect x="24" y="29" width="6" height="3" fill="#18181b" />
            <rect x="36" y="29" width="6" height="3" fill="#18181b" />
            <rect x="48" y="29" width="6" height="3" fill="#18181b" />
            <rect x="60" y="29" width="6" height="3" fill="#18181b" />
          </g>
        )}

        {/* Front spiked bullbar / cowcatcher for spiked cars */}
        {car.hasSpikes && (
          <path d="M108 26 L116 24 L111 29 L117 31 L111 34 L116 37 L108 37 Z" fill="#cbd5e1" stroke="#0f172a" strokeWidth="0.8" />
        )}

        {/* Headlight & Taillight glow */}
        <rect x="104" y="27" width="4.5" height="4" rx="1" fill="#fef08a" />
        <rect x="12" y="27" width="4.5" height="4" rx="1" fill="#ef4444" />

        {/* Wheels */}
        {[rearX, frontX].map((cx) => (
          <g key={cx}>
            <circle cx={cx} cy={wheelY} r={wheelR} fill="#090b10" stroke="#334155" strokeWidth="1.5" />
            <circle cx={cx} cy={wheelY} r={wheelR * 0.52} fill="#cbd5e1" />
            <circle cx={cx} cy={wheelY} r={wheelR * 0.22} fill="#1e293b" />
          </g>
        ))}
      </svg>
    </div>
  );
}
