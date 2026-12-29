import type { CarSpec } from './game/cars';
import { DriverId, getDriverById } from './game/drivers';
import type { Atmosphere, CameraMode, QualityPreset, ViolenceLevel } from './game/settings';
import { getLang, T } from './i18n';

const CAR_EN: Record<string, string> = {
  ambulance: 'AMBULANCE', 'death-van': 'DEATH VAN', 'armored-truck': 'ARMORED SWAT', 'wreck-rig': 'WRECKING RIG', 'doom-buggy': 'CHAOS BUGGY',
  'rage-hatch': 'RAGE HATCH', 'cartel-suv': 'CARTEL SUV', 'meat-grinder': 'MEAT GRINDER', 'inferno-engine': 'INFERNO ENGINE',
};
export const carName = (c: CarSpec): string => (getLang() === 'tr' ? c.name : CAR_EN[c.id] ?? c.name);

const DRIVER_EN: Record<DriverId, string> = {
  butcher: 'THE BUTCHER', rotskull: 'ROT-SKULL', psycho: 'THE SEWN ONE', clown: 'BLOOD CLOWN', plague: 'PLAGUE DOCTOR', revenant: 'THE DROWNED',
};
export const driverName = (id: DriverId): string => (getLang() === 'tr' ? getDriverById(id).name : DRIVER_EN[id]);

export const atmosphereName = (a: Atmosphere): string =>
  ({ sunset: T('Kanlı Akşam', 'Blood Dusk'), neon: T('Gece Kâbusu', 'Night Terror'), rain: T('Kanlı Yağmur', 'Red Rain'), fog: T('Sisli Dehşet', 'Dread Fog') })[a];
export const cameraName = (c: CameraMode): string => ({ chase: T('Takip', 'Chase'), cockpit: T('Kokpit', 'Cockpit'), isometric: T('Kuşbakışı', 'Top') })[c];
export const qualityName = (q: QualityPreset): string => ({ low: T('Düşük', 'Low'), medium: T('Orta', 'Medium'), high: T('Yüksek', 'High'), ultra: T('Ultra', 'Ultra') })[q];
export const violenceName = (v: ViolenceLevel): string => ({ extreme: T('Vahşet', 'Gruesome'), high: T('Kanlı', 'Bloody'), arcade: T('Hafif', 'Light'), clean: T('Kansız', 'No gore') })[v];
