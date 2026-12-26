/** Every muscle the shader understands. Order is the uniform layout. */
export const POSE_KEYS = [
  'yaw', 'pitch', 'roll', 'jaw', 'part', 'smile', 'sneer', 'browIn', 'browOut', 'lidL', 'lidR', 'gx', 'gy', 'pupil',
  'tongue', 'tongueX', 'puff', 'vein', 'sweat', 'blood', 'stain', 'wound', 'pale', 'soot', 'drool', 'noseBleed', 'dead', 'speed',
] as const;
export type PoseKey = (typeof POSE_KEYS)[number];
export type FacePose = Record<PoseKey, number>;

export const NEUTRAL: FacePose = {
  yaw: 0, pitch: 0, roll: 0, jaw: 0, part: 0, smile: 0, sneer: 0, browIn: 0, browOut: 0, lidL: 0.8, lidR: 0.8, gx: 0, gy: 0, pupil: 0.4,
  tongue: 0, tongueX: 0, puff: 0, vein: 0.2, sweat: 0, blood: 0, stain: 0, wound: 0, pale: 0, soot: 0, drool: 0, noseBleed: 0, dead: 0, speed: 0,
};
