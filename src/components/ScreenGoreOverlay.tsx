import type { ScreenSplatterItem } from '../game/engine';
import type { ViolenceLevel } from '../game/settings';

interface ScreenGoreOverlayProps {
  splatterAlpha: number;
  items: ScreenSplatterItem[];
  violence: ViolenceLevel;
}

/**
 * Pure translucent crimson edge-mist tint ONLY — ZERO 2D flat SVG stickers or cartoon drawings!
 * All severed human limbs, multi-part anatomical organs & glossy liquid blood globules stuck
 * on the glass are rendered as REAL 3D PBR meshes flying straight onto the Three.js camera lens!
 */
export function ScreenGoreOverlay({ splatterAlpha, violence }: ScreenGoreOverlayProps) {
  if (violence === 'clean' || splatterAlpha <= 0.03) return null;
  const heavy = Math.min(1, splatterAlpha * 1.15);
  return (
    <div className="screen-gore-layer" aria-hidden="true">
      <div className="screen-blood-vignette" style={{ opacity: Math.min(0.88, heavy * 0.85) }} />
    </div>
  );
}
