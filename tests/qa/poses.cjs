// Every kind of pedestrian (columns) in the clips named in CLIPS (one picture each), seen from the front and in daylight.
module.exports = async ({ page, shot, log }) => {
  const wait = (n) => page(`new Promise((ok) => { let n = ${n}; const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok(0)); f(); })`);
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'sunset', qualityPreset:'medium', autoOptimize:false, muted:true, clips:'off'})`);
  await wait(8); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(12);
  await page(`(() => { const e = __engine; e.policeSpawnTimer = 9999; e.px = 270; e.py = 0; e.streamChunks(true); e.playerRig.root.visible = false; for (const t of e.traffic) t.y += 4000;
    document.querySelectorAll('.hud,.stage,.keys,.radar').forEach((n) => (n.style.display = 'none'));
    const col = e.living[0].tint;
    e.updateLiving = () => { e.crowd.beginFrame(); for (let i = 0; i < 6; i++) for (let k = 0; k < 2; k++) { const c = window.__clip;
      const lv = { archetypeIdx: i, x: 300 + k * 14, y: -17.5 + i * 7, z: 0, angle: Math.PI + k * 1.4, scale: 1, tint: col, alive: true, idle: c !== 'walk' && c !== 'run', fleeing: c === 'run', animPhase: 1 + k * 2, pose: ['idle', 'walk', 'run'].includes(c) ? undefined : c, poseT: 0.2 + k * 0.5, rotX: 0, rotZ: 0 };
      e.crowd.pushHuman(lv, 0); } e.crowd.endFrame(); };
    e.updateCamera = () => { e.camera.position.set(262, 15, 0); e.camera.lookAt(306, 4, 0); e.camera.fov = 48; e.camera.updateProjectionMatrix(); }; })()`);
  for (const c of (process.env.CLIPS || 'idle,walk,run,talk,phone,film,shock,cower,dive').split(',')) {
    await page(`window.__clip = '${c}'; 0`); await wait(5); await shot(c);
  }
  log('BITTI');
};
