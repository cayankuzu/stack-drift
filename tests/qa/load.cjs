// Fair card times for two builds: the same still picture is drawn again and again at 4K, so that the card stays awake at full clock and the
// processor does not matter. The fastest batch counts: other programs can only make a batch slower. Q=low  SPOTS  SKIES
module.exports = async ({ page, log, wait }) => {
  const spots = JSON.parse(process.env.SPOTS || '[[0,0,0],[2,1,0.6],[1,-2,1.6]]');
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(900);
  await page(`(() => { const e = __engine, gl = e.renderer.getContext(); e.settings.autoOptimize = false; e.policeSpawnTimer = 9999; const up = e.update.bind(e), draw = e.composer.render.bind(e.composer), px = new Uint8Array(4);
    window.__put = (x, y, a) => { e.px = x; e.py = y; e.pvx = e.pvy = 0; e.pz = e.pvz = 0; e.pAngle = a; e.streamChunks(true); e.snapCameraImmediate(); };
    window.__hold = () => { e.update = () => {}; e.composer.render = () => {}; const t = e.composer.renderTarget1; e.composer.setPixelRatio(1); e.composer.setSize(3840, 2160); e.renderer.shadowMap.autoUpdate = false; };
    window.__free = () => { e.update = up; e.composer.render = draw; };
    const end = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    window.__batch = (n) => { end(); const t = performance.now(); for (let i = 0; i < n; i++) draw(0.016); end(); return (performance.now() - t) / n; }; })()`);
  for (const [i, [cx, cy, a]] of spots.entries()) {
    await page(`__free(); __put(${cx}*540, ${cy}*540, ${a})`); await wait(1500); await page('__hold()'); await wait(300); await page('__batch(6)');
    const all = []; for (let k = 0; k < 14; k++) { all.push(await page('__batch(10)')); await wait(20); }
    all.sort((x, y) => x - y); log(process.env.DIST || 'dist-qa', await page('__engine.settings.qualityPreset'), i, 'en hizli', all[0].toFixed(2), 'orta', all[7].toFixed(2), 'ms / 4K kare');
    // The same picture as small as a stamp: what is left is the work of the processor (draw calls)
    await page('(() => { __engine.composer.setSize(256, 144); })()'); await wait(100); await page('__batch(4)');
    const cpu = []; for (let k = 0; k < 24; k++) { cpu.push(await page('__batch(6)')); await wait(10); }
    cpu.sort((x, y) => x - y); log(process.env.DIST || 'dist-qa', 'islemci', i, 'en hizli', cpu[0].toFixed(2), 'orta', cpu[12].toFixed(2), 'cizim', await page('__engine.renderer.info.render.calls + " / " + __engine.renderer.info.render.triangles'));
  }
};
