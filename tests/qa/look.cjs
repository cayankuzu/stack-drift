// Pictures of the menu and of each kind of district, in the weather given by SKY.
module.exports = async ({ page, shot, log, wait }) => {
  const sky = process.env.SKY || 'sunset';
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'${sky}', muted:true, clips:'off'})`);
  await wait(1500); await shot(`${sky}_menu`);
  await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1200);
  await page('__engine.policeSpawnTimer=9999');
  const spots = JSON.parse(process.env.SPOTS || '[[0,0,0],[2,1,0.6],[1,-2,1.6],[-2,1,3.1]]');
  for (const [i, [cx, cy, a]] of spots.entries()) {
    await page(`(()=>{const e=__engine; e.px=${cx}*540; e.py=${cy}*540; e.pvx=e.pvy=0; e.pAngle=${a}; e.hp=e.maxHp; e.streamChunks(true); e.snapCameraImmediate&&e.snapCameraImmediate();})()`);
    await wait(+process.env.HOLD || 1800); await shot(`${sky}_${i}`);
  }
  log('perf', JSON.stringify(await page('window.__stackDriftPerf||{}')), await page('__engine.renderer.info.memory.textures+" doku "+JSON.stringify(__engine.renderer.info.render)'));
};
