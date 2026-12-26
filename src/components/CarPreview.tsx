import type { CarSpec } from '../game/cars';

/** Studio render of a garage car, baked to public/assets/cars/<id>.webp. */
export function CarPreview({ car, size = 'card' }: { car: CarSpec; size?: 'mini' | 'card' }) {
  return (
    <div className={`car-preview-wrap is-${size}`} aria-hidden="true">
      <img src={`${import.meta.env.BASE_URL}assets/cars/${car.id}.webp`} alt="" width={360} height={180} className="car-preview-img" draggable={false} />
    </div>
  );
}
