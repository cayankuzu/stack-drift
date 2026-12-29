// A bot plays the real game in its own time: 60 steps for every second of play, however slow this computer is right now.
// Reports what happened and what one step costs the processor. PARTS=people:20,building:20,police:20,drift:10  CAM  (settings through SET). First a clean run on an empty road:
// seconds to 100 and 200 km/h, metres to stop, and how far the car slides in a handbrake turn; the same numbers for two builds mean the same car.
module.exports = async ({ page, log, wait, shot }) => {
  const N = process.env.NAME || 'oyun';
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(700);
  await page(`(() => { const e = __engine; e.settings.autoOptimize = false; ${process.env.CAM ? `e.setCameraMode('${process.env.CAM}');` : ''}
    const up = e.update.bind(e), blur = e.aimSpeedBlur ? e.aimSpeedBlur.bind(e) : () => {}, draw = e.composer.render.bind(e.composer), plain = e.renderer.render.bind(e.renderer);
    let shots = 0, inside = false; window.__left = () => shots;
    e.update = () => {}; e.aimSpeedBlur = () => blur(1 / 60);
    e.composer.render = (dt) => { if (shots <= 0) return; inside = true; draw(dt); inside = false; shots--; };
    if (!e.settings.bloom) e.renderer.render = (...a) => { if (inside || e.renderer.getRenderTarget()) return plain(...a); if (shots > 0) { plain(...a); shots--; } };
    window.__b = { mode: 'people', ms: [], most: 0, police: 0, faces: new Set(), words: new Set(), air: 0, slide: 0, errors: [] };
    const aim = () => { let best = null, bd = 1e9; const at = (x, y, k) => { const d = Math.hypot(x - e.px, y - e.py) * k; if (d < bd) { bd = d; best = { x, y }; } };
      if (__b.mode === 'people') { for (const c of e.living) if (c.alive && Math.hypot(c.x - e.px, c.y - e.py) > 45) at(c.x, c.y, Math.cos(Math.atan2(c.y - e.py, c.x - e.px) - e.pAngle) > 0 ? 1 : 2.4); }
      else if (__b.mode === 'police' && e.police.length) { for (const c of e.police) at(c.x, c.y, 1); }
      else for (const rt of e.cells.values()) for (const b of rt.cell.buildings) if (!b.destroyed && !b.isContainer) at(b.x, b.y, 1);
      return best; };
    let n = 0, stuck = 0;
    const think = () => { const v = Math.hypot(e.pvx, e.pvy);
      if (__b.mode === 'drift') { const k = (n / 60) % 5; e.input = { ...e.input, throttle: true, brake: false, nitro: k < 1.6, handbrake: k > 2.6 && k < 3.3, left: k > 2.4 && k < 4, right: false }; return; }
      const t = aim(); if (!t) return; let d = Math.atan2(t.y - e.py, t.x - e.px) - e.pAngle; d = Math.atan2(Math.sin(d), Math.cos(d));
      stuck = v < 12 ? stuck + 1 : 0; const back = stuck > 20 && stuck % 50 < 28;
      e.input = { ...e.input, left: back ? d > 0 : d < -0.06, right: back ? d < 0 : d > 0.06, throttle: !back, brake: back, nitro: Math.abs(d) < 0.3 && e.nitro > 15, handbrake: Math.abs(d) > 1.4 && stuck < 3 && v > 60 }; };
    const one = () => { if (n % 3 === 0) think(); n++; const t = performance.now(); try { up(1 / 60); } catch (x) { __b.errors.push(String(x.stack).slice(0, 300)); } __b.ms.push(performance.now() - t);
      if (e.hp < 40) e.hp = e.maxHp; if (__b.mode !== 'police') for (const k of ['bustTimer', 'bustMeter', 'bust']) if (typeof e[k] === 'number') e[k] = 0; const v = Math.hypot(e.pvx, e.pvy); __b.most = Math.max(__b.most, v); __b.police = Math.max(__b.police, e.police.length); if (e.pz > 3) __b.air++;
      if (v > 60 && Math.abs(Math.sin(Math.atan2(e.pvy, e.pvx) - e.pAngle)) > 0.25) __b.slide++;
      if (!Number.isFinite(e.px + e.pvx + e.camera.position.x + e.camera.position.y)) __b.errors.push('sayi bozuldu ' + n);
      if (e.faceEvent) __b.faces.add(e.faceEvent.kind || e.faceEvent.mood || '?'); if (e.driverSpeech) __b.words.add(e.driverSpeech.text || '?'); };
    window.__clean = () => { const free = () => { for (const t of e.traffic) t.y += 4000; for (const c of e.living) { c.x += 5000; } e.nitro = 100; }; const kmh = () => Math.hypot(e.pvx, e.pvy) / 5.9 * 3.6; const o = {};
      const put = (v) => { e.px = 40; e.py = 0; e.pz = e.pvz = 0; e.pAngle = 0; e.pvx = v; e.pvy = 0; e.streamChunks(true); free(); };
      const go = (inp, end, most) => { let t = 0; while (t < most && !end()) { e.input = { ...e.input, left: false, right: false, brake: false, handbrake: false, throttle: false, nitro: false, ...inp }; e.bust = 0; up(1 / 60); if (Math.round(t * 60) % 20 === 0) free(); t += 1 / 60; } return +t.toFixed(2); };
      put(0); o.sn100 = go({ throttle: true }, () => kmh() >= 100, 12); o.sn200nitro = go({ throttle: true, nitro: true }, () => kmh() >= 200, 12);
      put(100 / 3.6 * 5.9); let x = e.px; go({}, () => true, 1); go({ brake: true }, () => kmh() < 3, 8); o.durmaM = +((e.px - x) / 5.9).toFixed(1);
      put(110 / 3.6 * 5.9); const a = e.pAngle; go({ throttle: true, left: true, handbrake: true }, () => false, 0.7); o.drift07 = +(e.pAngle - a).toFixed(2); go({ throttle: true, right: true }, () => false, 0.8); o.kayma = +Math.abs(Math.sin(Math.atan2(e.pvy, e.pvx) - e.pAngle)).toFixed(2); o.sonHiz = Math.round(kmh()); return JSON.stringify(o); };
    window.__run = (steps) => { for (let i = 0; i < steps; i++) one(); return e.phase; };
    // One picture as a 60 fps screen would show it, blur included
    window.__pose = () => { one(); e.camera.updateMatrixWorld(); if (e.lastView) { e.lastView.multiplyMatrices(e.camera.projectionMatrix, e.camera.matrixWorldInverse); e.lastCam.copy(e.camera.position); } one(); shots = 1; }; })()`);
  const state = () => page(`(() => { const e = __engine, s = e.stats, m = __b.ms.sort((a, b) => a - b); const o = { puan: Math.round(e.score), ezilen: s.kills, yikilan: s.buildings, araba: s.cars, polisKO: s.policeKO, enCokPolis: __b.police, yildiz: s.maxStars, hizKmh: Math.round(__b.most / 5.9 * 3.6), havadaSn: +(__b.air / 60).toFixed(1), kaymaSn: +(__b.slide / 60).toFixed(1), cilgin: s.frenzies, adimMs: [m[m.length >> 1], m[Math.floor(m.length * 0.95)], m[m.length - 1]].map((x) => +x.toFixed(2)), hata: __b.errors.slice(0, 3) }; __b.ms = []; __b.most = __b.air = __b.slide = 0; return JSON.stringify(o); })()`);
  log('TEMIZ', await page('__clean()'));
  for (const part of (process.env.PARTS || 'people:20,building:20,drift:10,police:20').split(',')) {
    const [mode, sec] = part.split(':');
    await page(`__b.mode='${mode}'${mode === 'police' ? ';__engine.crime(240,true);__engine.policeSpawnTimer=0.1' : ''}`);
    for (let i = 0; i < 4; i++) {
      for (let k = 0; k < 4; k++) { const ph = await page(`__run(${Math.round((+sec * 60) / 16)})`); if (ph !== 'playing') log('tur bitti', ph); }
      await page('__pose()'); for (let k = 0; k < 100 && (await page('__left()')) > 0; k++) await wait(60); await wait(120); await shot(`${N}_${mode}_${i}`);
    }
    log(mode, await state());
  }
  log('yuz', await page('[...__b.faces].join(" ")')); log('soz', await page('[...__b.words].slice(-6).join(" | ")'));
};
