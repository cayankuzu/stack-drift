// Same cameras for two builds: DIST=dist-qa-once (before) against dist-qa (after), with the time the graphics card needs for each pass.
// SKIES=rain,neon  Q=ultra  SPOTS=[[cx,cy,angle],...]  DRIVE=1 adds a picture at speed  HOLD=ms per picture. Other programs do not disturb the card times much.
const clock = () => new Promise((r) => require('node:child_process').execFile('nvidia-smi', ['--query-gpu=clocks.gr', '--format=csv,noheader,nounits', '-lms', '250'], { timeout: 5000 }, (_e, o) => { const v = String(o || '').trim().split(/\s+/).map(Number).filter(Boolean).sort((a, b) => a - b); r(v[v.length >> 1] || 0); }));
module.exports = async ({ page, shot, log, wait }) => {
  const skies = (process.env.SKIES || 'rain').split(',');
  const spots = JSON.parse(process.env.SPOTS || '[[0,0,0],[2,1,0.6],[1,-2,1.6]]');
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'${skies[0]}', qualityPreset:'${process.env.Q || 'ultra'}', autoOptimize:false, muted:true, clips:'off'})`);
  await wait(900);
  await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(900);
  await page(`(() => { const e = __engine; e.policeSpawnTimer = 9999; setInterval(() => { e.hp = e.maxHp; }, 200);
    const gl = e.renderer.getContext(), x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!x) return;
    window.__gpu = {}; const open = [];
    const time = (name, run) => { const q = gl.createQuery(); gl.beginQuery(x.TIME_ELAPSED_EXT, q); try { return run(); } finally { gl.endQuery(x.TIME_ELAPSED_EXT); open.push([name, q]); } };
    const collect = () => { while (open.length && gl.getQueryParameter(open[0][1], gl.QUERY_RESULT_AVAILABLE)) { const [n, q] = open.shift(); if (!gl.getParameter(x.GPU_DISJOINT_EXT)) (__gpu[n] ??= []).push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(q); } };
    const hook = () => { for (const p of e.composer.passes) if (!p.__t) { p.__t = true; const r = p.render.bind(p); const n = p === e.renderPass ? 'sehir' : p === e.bloomPass ? 'parlama' : p === e.gradePass ? 'renk' : p === e.aoPass ? 'temas' : p === e.screenPass ? 'yansima' : 'cikis'; p.render = (...a) => { const m = window.__gpuOn; return m ? time(n, () => r(...a)) : r(...a); }; } collect(); requestAnimationFrame(hook); }; hook();
    const whole = e.renderer.render.bind(e.renderer); let inside = false; const cr = e.composer.render.bind(e.composer); e.composer.render = (...a) => { inside = true; try { return cr(...a); } finally { inside = false; } }; e.renderer.render = (...a) => (window.__gpuOn && !inside ? time('dogrudan', () => whole(...a)) : whole(...a));
    window.__ms = async (ms) => { for (const k in __gpu) delete __gpu[k]; __gpuOn = true; const f0 = e.frameNo, t0 = performance.now(); await new Promise((r) => setTimeout(r, ms)); __gpuOn = false; const fps = (e.frameNo - f0) / (performance.now() - t0) * 1000; await new Promise((r) => setTimeout(r, 150)); let sum = 0; const o = Object.entries(__gpu).map(([k, v]) => { v.sort((a, b) => a - b); const m = v[v.length >> 1]; sum += m; return k + ' ' + m.toFixed(2); }); return 'KART ' + sum.toFixed(2) + ' ms | ' + o.join(' | ') + ' | kare/sn ' + fps.toFixed(0) + ' | cizim ' + e.renderer.info.render.calls; };
    window.__gpuOn = false; })()`);
  log(await page('__engine.settings.qualityPreset+" "+__engine.renderW+"x"+__engine.renderH'));
  for (const sky of skies) {
    await page(`__engine.applySettings({...__engine.settings, atmosphere:'${sky}'})`);
    for (let i = 0; i < 60 && (await page('__engine.scene.background?.name || "x"')) === 'bekle'; i++) await wait(100);
    for (const [i, [cx, cy, a]] of spots.entries()) {
      await page(`(()=>{const e=__engine; e.px=${cx}*540; e.py=${cy}*540; e.pvx=e.pvy=0; e.pz=0; e.pvz=0; e.pAngle=${a}; e.streamChunks(true); e.snapCameraImmediate();})()`);
      await wait(+process.env.HOLD || (i ? 900 : 1800)); await shot(`${sky}_${i}`);
      // A laptop card slows itself down: work = time x clock is what can be compared between two runs
      const [r, mhz] = await Promise.all([page('window.__ms ? __ms(1500) : ""'), clock()]);
      const ms = +(/KART ([\d.]+)/.exec(r) || [])[1];
      log(sky, i, r, '| saat', mhz, 'MHz | is', Math.round(ms * mhz));
    }
    if (process.env.DRIVE) {
      await page('(()=>{const e=__engine; e.px=120; e.py=0; e.pz=0; e.pAngle=0; e.pvx=330; e.pvy=0; e.input={...e.input,throttle:true}; e.streamChunks(true); e.snapCameraImmediate();})()');
      await wait(650); await shot(`${sky}_hiz`); log('bulaniklik', await page('__engine.gradePass.uniforms.uBlur?.value'));
      await page('__engine.input={...__engine.input,throttle:false}');
    }
  }
};
