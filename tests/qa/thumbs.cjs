// Garage pictures: every car as the game builds it, on a clear background. Two shots on black and white give the alpha.
// Then: python -I tools/pack_thumbs.py <out dir> public/assets/cars
const fs = require('node:fs');
const path = require('node:path');
module.exports = async ({ page, log, wait }) => {
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'sunset', muted:true, qualityPreset:'ultra'})`);
  await wait(1500);
  const ids = JSON.parse(await page('JSON.stringify(__cars.map((c) => c.id))'));
  await page(`(() => { const e = __engine, r = e.renderer; e.pause && 0;
    window.__thumb = (id) => { const spec = __cars.find((c) => c.id === id); e.setCar(spec); const rig = e.playerRig, V = e.camera.position.constructor, C = e.sun.color.constructor;
      const S = e.scene.constructor, s = new S(); s.environment = e.scene.environment; s.environmentIntensity = 0.8; s.environmentRotation && s.environmentRotation.set(0, 1.2, 0);
      const parent = rig.root.parent; s.add(rig.root); const keep = [rig.root.position.clone(), rig.root.rotation.clone(), rig.body.rotation.clone(), rig.body.position.clone()]; rig.root.position.set(0, 0, 0); rig.root.rotation.set(0, 0, 0); rig.body.rotation.set(0, 0, 0);
      rig.root.traverse((o) => { if (o.material && (o.material.blending === 2 || (o.material.transparent && o.renderOrder > 0))) { o.userData.was = o.visible; o.visible = false; } });
      const L = (c, i, x, y, z) => { const l = e.sun.clone(); l.castShadow = false; l.color = new C(c); l.intensity = i; l.position.set(x, y, z); s.add(l, l.target); l.target.position.set(0, 0, 0); }; L(0xfff1e0, 1.7, 40, 60, 50); L(0xff8a60, 1.2, -50, 26, -30); L(0x9fc4ff, 0.6, 50, 20, -40);
      const cam = e.camera.clone(); cam.fov = 24; cam.aspect = 2; cam.near = 1; cam.far = 900; const len = rig.length, box = Math.max(len * 0.92, rig.width * 1.9, rig.lookHeight * 3.1); cam.position.set(box * 1.75, box * 0.78 + 4, box * 2.0); cam.lookAt(new V(0.6, rig.lookHeight * 0.52, 0)); cam.updateProjectionMatrix();
      const W = 1080, H = 540, w0 = r.domElement.width, h0 = r.domElement.height, out = []; r.setRenderTarget(null); r.setSize(W, H, false);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
      for (const bg of [0x000000, 0xffffff]) { r.setClearColor(bg, 1); s.background = null; r.clear(); r.render(s, cam); g.drawImage(r.domElement, 0, 0); out.push(cv.toDataURL('image/png')); }
      r.setSize(w0, h0, false); parent.add(rig.root); rig.root.position.copy(keep[0]); rig.root.rotation.copy(keep[1]); rig.body.rotation.copy(keep[2]); rig.body.position.copy(keep[3]);
      return JSON.stringify(out); }; })()`);
  for (const id of ids) {
    const [black, white] = JSON.parse(await page(`__thumb('${id}')`));
    for (const [n, d] of [['b', black], ['w', white]]) fs.writeFileSync(path.join(process.env.OUT, `${id}_${n}.png`), Buffer.from(d.split(',')[1], 'base64'));
  }
  log('araba resmi', ids.length);
};
