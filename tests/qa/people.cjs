// Every pose of the pedestrians side by side, and the inside of some cars. PARTS=insan,kokpit  CARS=0,3  SKY  Q
module.exports = async ({ page, shot, log }) => {
  // A loaded machine draws slowly: wait for drawn frames, not for seconds
  const wait = (ms) => page(`new Promise((ok) => { let n = ${Math.max(3, Math.round(ms / 60))}; const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok(0)); f(); })`);
  const parts = (process.env.PARTS || 'insan,kokpit').split(',');
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'${process.env.SKY || 'neon'}', qualityPreset:'${process.env.Q || 'high'}', autoOptimize:false, muted:true, clips:'off'})`);
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(700);
  await page(`(() => { const e = __engine; e.policeSpawnTimer = 9999; e.px = 270; e.py = 0; e.pAngle = 0; e.streamChunks(true); e.snapCameraImmediate(); })()`);
  if (parts.includes('kokpit')) {
    await page(`__engine.setCameraMode('cockpit')`); await wait(900); await shot('kokpit');
    // The wheel turned, half the health gone, police behind: everything in the cabin has to answer
    await page(`(() => { const e = __engine; e.hp = e.maxHp * 0.35; e.nitro = 60; e.crumple(e.playerRig, 0, 0, 0, 13, -3, -1, 0, 190); const up = e.updateCamera.bind(e); e.updateCamera = (...a) => { e.steerVisual = 0.7; e.carState.rpm = 6200; e.carState.gear = 3; up(...a); }; })()`);
    await wait(900); await shot('kokpit_donus');
    await page(`__engine.applySettings({...__engine.settings, atmosphere:'rain'})`); await wait(1500); await shot('kokpit_yagmur');
    await page(`(() => { const e = __engine; delete e.updateCamera; e.setCameraMode('chase'); e.hp = e.maxHp; e.applySettings({...e.settings, atmosphere:'${process.env.SKY || 'neon'}'}); })()`);
  }
  if (parts.includes('ezik')) {
    await page(`(() => { const e = __engine; for (const t of e.traffic) t.y += 4000; const c = e.playerRig; e.crumple(c, 0, 0, 0, 13, -4, -1, 0.1, 230); e.elapsed += 1; e.crumple(c, 0, 0, 0, 2, 6, 0, -1, 200); e.elapsed += 1; e.crumple(c, 0, 0, 0, -13, 2, 1, 0, 200);
      e.updateCamera = () => { e.camera.position.set(e.px + 26, 13, e.py + 20); e.camera.lookAt(e.px, 3, e.py); e.camera.fov = 46; e.camera.updateProjectionMatrix(); }; })()`);
    await wait(900); await shot('ezik_on'); await page(`__engine.updateCamera = () => { const e = __engine; e.camera.position.set(e.px - 27, 12, e.py + 17); e.camera.lookAt(e.px, 3, e.py); e.camera.fov = 46; e.camera.updateProjectionMatrix(); }; 0`); await wait(900); await shot('ezik_arka'); await page('delete __engine.updateCamera; 0');
  }
  if (parts.includes('insan')) {
    await page(`(() => { const e = __engine; const P = [undefined,'talk','phone','film','shock','cower','run','dive']; window.__pose = true;
      e.updateLiving = () => { e.crowd.beginFrame(); P.forEach((pose, i) => { for (let k = 0; k < 2; k++) { const lv = { archetypeIdx: i + k * 4, x: 330 + k * 20, y: -28 + i * 8, z: 0, angle: Math.PI + (k ? 0.9 : 0.25), scale: 1, tint: e.living[i].tint, alive: true, idle: true, fleeing: false,
        animPhase: e.elapsed * 1.7 + i, pose, poseT: 0.12 + k * 0.38, rotX: 0, rotZ: 0 }; e.crowd.pushHuman(lv, 0); } }); e.crowd.endFrame(); };
      e.updateCamera = () => { e.camera.position.set(292, 13, 0); e.camera.lookAt(345, 4, 0); e.camera.fov = 44; e.camera.updateProjectionMatrix(); }; e.playerRig.root.visible = false; for (const t of e.traffic) t.y += 4000; })()`);
    await wait(900); await shot('pozlar');
    await page(`__engine.updateCamera = () => { const e = __engine; e.camera.position.set(312, 8, -14); e.camera.lookAt(330, 5, -12); e.camera.fov = 46; e.camera.updateProjectionMatrix(); }; 0`); await wait(700); await shot('yakin');
  }
  log('PROGRAM HATASI', await page('__engine.renderer.info.programs.filter((p)=>p.diagnostics&&!p.diagnostics.runnable).length'));
};
