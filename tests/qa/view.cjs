// Lorries, a bus and a police van between the camera and the car, always in the same places: is the car still to be seen?
// OLD=1 switches the see-through bodies off for the picture before.
module.exports = async ({ page, log, wait, shot }) => {
  const N = process.env.NAME || 'gorus';
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(700);
  await page(`(() => { const e = __engine; e.settings.autoOptimize = false; const up = e.update.bind(e), draw = e.composer.render.bind(e.composer); let shots = 0; window.__real = () => draw(0.016);
    if (${!!process.env.OLD}) e.view.look = () => {};
    e.update = () => {}; e.composer.render = (dt) => { if (shots-- > 0) draw(dt); }; window.__left = () => shots; window.__draw = () => { shots = 2; };
    const kinds = {}; for (let i = 0; i < 400 && Object.keys(kinds).length < 3; i++) { e.spawnOneTrafficCar(true); const t = e.traffic[e.traffic.length - 1], h = t.rig.height, l = t.rig.length;
      const k = h > 14 && l > 55 ? 'otobus' : h > 14 ? 'kamyon' : h < 9.5 ? 'alcak' : ''; if (k && !kinds[k]) kinds[k] = t; }
    window.__kinds = () => Object.fromEntries(Object.entries(kinds).map(([k, t]) => [k, [t.kind, t.rig.length | 0, t.rig.height | 0]]));
    const far = () => { for (const t of e.traffic) if (!t.held) t.y += 4000; for (const c of e.living) c.x += 5000; };
    window.__set = (k, along, side, turn, steps) => { for (const t of e.traffic) t.held = false; const t = kinds[k]; if (t && !e.traffic.includes(t)) { e.traffic.push(t); e.entityGroup.add(t.rig.root); } if (t) t.held = true; let last = 0;
      e.px = 40; e.py = 0; e.pz = e.pvz = 0; e.pAngle = 0; e.pvx = e.pvy = 0; e.streamChunks(true); e.snapCameraImmediate();
      for (let i = 0; i < steps; i++) { far(); e.px = 40; e.py = 0; e.pvx = e.pvy = 0; e.pAngle = 0; if (t) { t.x = 40 + along; t.y = side; t.vx = t.vy = 0; t.angle = turn; t.smashedTimer = 9; t.spin = 0; } e.hp = 100; e.bust = 0;
        const n = performance.now(); up(1 / 60); last = Math.max(last, i ? performance.now() - n : 0); } return +last.toFixed(1); };
    window.__glass = () => [...e.view.held.values()].map((h) => +h.k.toFixed(2)); })()`);
  log('araclar', JSON.stringify(await page('__kinds()')));
  const programs = () => page('__engine.renderer.info.programs.length');
  if (process.env.COST) {
    // The same still picture at 4K with the lorry as paint and as glass, in turns; the fastest batch counts
    await page("__set('yok', 0, 0, 0, 10)"); await page('__draw()'); await wait(900); const n = await programs(); await page("__set('kamyon', -34, 0, 0, 45)"); await page('__draw()'); await wait(900); log('gec derlenen golgelendirici', (await programs()) - n);
    await page(`(() => { const e = __engine, gl = e.renderer.getContext(), px = new Uint8Array(4), c = e.composer, P = c.passes; e.composer.setPixelRatio(1); e.composer.setSize(3840, 2160); e.renderer.shadowMap.autoUpdate = false;
      const end = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
      window.__batch = (how, n) => { for (const [r, h] of e.view.held) { r.root.visible = how !== 'yok'; for (const p of h.parts) p.mesh.material = how === 'cam' ? p.glass : p.own; } end(); const t = performance.now(); for (let i = 0; i < n; i++) window.__real(); end(); return (performance.now() - t) / n; }; })()`);
    const best = { yok: 1e9, boya: 1e9, cam: 1e9 }; for (let k = 0; k < (+process.env.COST || 13); k++) for (const h of Object.keys(best)) { const v = await page(`__batch('${h}', ${process.env.COST < 9 ? 4 : 8})`); if (k) best[h] = Math.min(best[h], v); await wait(15); }
    log(await page('__engine.settings.qualityPreset'), 'ms / 4K kare', JSON.stringify(best)); return;
  }
  if (process.env.POLICE) {
    log('polis', await page(`(() => { const e = __engine; __set('yok', 0, 0, 0, 5); for (let i = 0; i < 4000 && !e.police.some((p) => p.kind === 'swat'); i++) { e.heat = 100; e.crime(240, true); e.policeSpawnTimer = 0; if (e.police.length > 7) { const p = e.police.pop(); e.entityGroup.remove(p.rig.root); } __set('yok', 0, 0, 0, 1); }
      const s = e.police.find((p) => p.kind === 'swat'); if (!s) return 'gelmedi'; for (let i = 0; i < 40; i++) { for (const p of e.police) if (p !== s) p.x = 9000; s.x = 8; s.y = 2; s.vx = s.vy = 0; s.angle = 0; __set('yok', 0, 0, 0, 1); } return [s.rig.length | 0, s.rig.height | 0, __glass()].join(' '); })()`)); await wait(200);
    await page('__draw()'); await wait(1200); await shot(`${N}_polis`); return;
  }
  if (process.env.MODES) {
    // Another camera, or the end of the run: every vehicle gets its own paint back
    for (const [name, change] of [['kokpit', "__engine.setCameraMode('cockpit')"], ['tepe', "__engine.setCameraMode('isometric')"], ['oyun sonu', "__engine.phase = 'gameover'"]]) {
      await page("__engine.setCameraMode('chase'); __engine.phase = 'playing'"); const before = await page("__set('kamyon', -34, 0, 0, 45), JSON.stringify(__glass())"); await page(change);
      const after = await page("__set('kamyon', -34, 0, 0, 60), JSON.stringify(__glass())"); if (name !== 'oyun sonu') { await page('__draw()'); await wait(900); await shot(`${N}_${name}`); }
      log(name, 'once', before, 'sonra', after, 'saydam kalan', await page("__engine.traffic.filter((t) => { let g = false; t.rig.root.traverse((o) => { if (o.isMesh && o.material.isMeshPhysicalMaterial && o.material.transparent) g = true; }); return g; }).length"));
    } return;
  }
  if (process.env.FADE) { for (const n of [4, 7, 12]) { log('gecis', n, await page(`__set('yok', 0, 0, 0, 40); __set('kamyon', -27, 12, 0.7, ${n})`), JSON.stringify(await page('__glass()'))); await page('__draw()'); await wait(900); await shot(`${N}_gecis${n}`); } return; }
  const pic = async (name) => { await page('__draw()'); for (let k = 0; k < 150 && (await page('__left()')) > 0; k++) await wait(60); await wait(500); await shot(`${N}_${name}`); };
  for (const [name, k, along, side, turn] of [['kamyon_arka', 'kamyon', -34, 0, 0], ['kamyon_capraz', 'kamyon', -27, 12, 0.7], ['otobus', 'otobus', -48, 3, 0], ['alcak', 'alcak', -30, 0, 0], ['bos', 'yok', 0, 0, 0]]) {
    log(name, 'en uzun adim ms', await page(`__set('${k}', ${along}, ${side}, ${turn}, 45)`), 'cam', JSON.stringify(await page('__glass()')));
    await pic(name);
  }
};
