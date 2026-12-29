import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { ClearView, crossesBody } from './clearView';
import type { CarRig } from './vehicles';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** A body of the given size with its middle at x (the road runs along X, the player's car stands at 0). */
const body = (x: number, length: number, height: number, width = 14) => {
  const root = new THREE.Group();
  const paint = new THREE.MeshStandardMaterial({ color: 0x2f6b3a });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), paint);
  root.add(mesh);
  root.position.set(x, 0, 0);
  new THREE.Group().add(root);
  return { rig: { root, length, height, width } as unknown as CarRig, mesh, paint, root };
};
const drive = (view: ClearView, rig: CarRig, seconds: number) => {
  for (let t = 0; t < seconds; t += 1 / 60) {
    view.aim(v(-44, 19.5, 0), 0, 0, 0, 0, 26, 11);
    view.look(rig);
    view.step(1 / 60);
  }
};

describe('clear view', () => {
  it('knows when a line passes through a body', () => {
    expect(crossesBody(v(-44, 19, 0), v(0, 5, 0), 40, 18, 14)).toBe(true);
    expect(crossesBody(v(-44, 19, 30), v(0, 5, 30), 40, 18, 14)).toBe(false);
    expect(crossesBody(v(0, 10, 0), v(200, 5, 0), 40, 18, 14)).toBe(true); // the lens is inside
  });
  it('turns a lorry behind the car into glass and gives the paint back afterwards', () => {
    const view = new ClearView();
    const { rig, mesh, paint, root } = body(-32, 40, 18);
    drive(view, rig, 1);
    expect(mesh.material).not.toBe(paint);
    expect(mesh.material.transparent).toBe(true);
    expect(mesh.material.opacity).toBeLessThan(0.25);
    expect(paint.opacity).toBe(1);
    root.position.x = -300;
    drive(view, rig, 1);
    expect(mesh.material).toBe(paint);
  });
  it('leaves a low car behind the player alone', () => {
    const view = new ClearView();
    const { rig, mesh, paint } = body(-28, 26, 8.6);
    drive(view, rig, 0.5);
    expect(mesh.material).toBe(paint);
  });
  it('gives the paint back when the vehicle is taken off the street', () => {
    const view = new ClearView();
    const { rig, mesh, paint, root } = body(-32, 40, 18);
    drive(view, rig, 0.5);
    root.removeFromParent();
    view.step(1 / 60);
    expect(mesh.material).toBe(paint);
  });
});
