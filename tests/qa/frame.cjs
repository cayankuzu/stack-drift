// Whole frames, step and picture with shadows, drawn one after the other along a street: what a player's frame costs.
// The fast tenth counts; other programs on the computer can only make frames slower. SKIES="neon sunset"
module.exports = async ({ page, log, wait }) => {
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1500);
  for (const sky of (process.env.SKIES || 'neon sunset').split(' ')) {
    await page(`__engine.applySettings({ ...__engine.settings, atmosphere: '${sky}', muted: true, clips: 'off', autoOptimize: false })`); await wait(3500);
    const r = await page(`(async () => { const e = __engine, gl = e.renderer.getContext(), px = new Uint8Array(4), up = e.__up || (e.__up = e.update.bind(e)), draw = e.__draw || (e.__draw = e.composer.render.bind(e.composer));
      e.update = () => {}; e.composer.render = () => {}; e.policeSpawnTimer = 9999; e.px = 0; e.py = 0; e.pvx = e.pvy = 0; e.pAngle = 0; e.streamChunks(true); e.snapCameraImmediate();
      const end = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }, U = [], J = [], A = []; let calls = 0;
      e.renderer.info.autoReset = false;
      for (let b = 0; b < 40; b++) { for (let i = 0; i < 10; i++) { e.hp = e.maxHp; e.input = { ...e.input, throttle: i % 10 < 4 }; end(); const t = performance.now(); up(1 / 60); const u = performance.now(); e.renderer.info.reset(); draw(1 / 60); const j = performance.now(); end(); const a = performance.now(); U.push(u - t); J.push(j - u); A.push(a - t); calls = e.renderer.info.render.calls; } await new Promise((k) => setTimeout(k, 25)); }
      e.renderer.info.autoReset = true; e.update = up; e.composer.render = draw;
      const q = (l) => { l.sort((x, y) => x - y); return [0.1, 0.5].map((k) => l[l.length * k | 0].toFixed(1)).join(' / '); };
      return 'kare ' + q(A) + '  adim ' + q(U) + '  cizim islemci ' + q(J) + '  cagri ' + calls; })()`);
    log(process.env.DIST, await page('__engine.settings.qualityPreset'), sky, r);
  }
};
