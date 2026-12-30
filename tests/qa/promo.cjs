// Pictures for the store pages: real play through the game's own code, stopped at a good moment. PARTS  SKY  CAR
module.exports = async ({ page, shot, log, wait }) => {
  const want = (process.env.PARTS || 'drift,kokpit,ofke,polis,yikim').split(',');
  await page(`document.querySelector('[aria-label="Switch to English"]')?.click()`); await wait(900);
  if (want.includes('garaj')) await shot('garaj');
  await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1200);
  await page(`(() => { const e = __engine; const st = document.createElement('style'); st.textContent = '[class*=hint],[class*=quest],[class*=keys],.toast{visibility:hidden!important}'; document.head.append(st);
    const up = e.update.bind(e); e.update = () => {}; window.__put = (x, y, a, v = 0) => { e.policeSpawnTimer = 9999; e.px = x; e.py = y; e.pAngle = a; e.pvx = Math.cos(a) * v; e.pvy = Math.sin(a) * v; e.pz = e.pvz = 0; e.streamChunks(true); e.snapCameraImmediate(); };
    window.__go = (n, inp = {}) => { for (let i = 0; i < n; i++) { e.hp = Math.max(e.hp, e.maxHp * 0.8); e.bust = 0; e.input = { ...e.input, left: false, right: false, throttle: false, brake: false, handbrake: false, nitro: false, ...inp }; up(1 / 60); } return 0; }; })()`);
  const f = (n) => page(`new Promise((ok) => { let n = ${n}; const g = () => (n-- > 0 ? requestAnimationFrame(g) : ok(0)); g(); })`);
  const snap = async (name) => { await f(5); await shot(name); };
  const series = async (name, n, step, inp) => { for (let i = 0; i < n; i++) { await page(`__go(${step}, ${JSON.stringify(inp)})`); await snap(`${name}_${i}`); } };
  const car = (i) => page(`__engine.setCar(__cars[${i}])`);
  if (want.includes('drift')) { await page(`__put(-1500, 20, 0, 0); __go(170, { throttle: true })`); await page(`__go(16, { throttle: true, right: true, handbrake: true })`); await series('drift', 5, 14, { throttle: true, right: true }); }
  if (want.includes('kokpit')) { await page(`__put(-1080, 560, 0, 0); __engine.setCameraMode('cockpit'); __go(150, { throttle: true })`); await series('kokpit', 4, 26, { throttle: true, left: true }); await page(`__engine.setCameraMode('chase'); 0`); }
  if (want.includes('ofke')) { await page(`__put(-1080, 60, 0, 0); __go(90, { throttle: true })`); await series('ofke', 6, 40, { throttle: true, nitro: true }); }
  // Cover art: the same play without the display on top
  if (want.includes('kapak')) {
    await page(`document.body.classList.add('foto'); (() => { const st = document.createElement('style'); st.textContent = '.foto #root > * > :not(canvas):not(:has(canvas)){visibility:hidden!important}.foto .hud,.foto .hud *,.foto [class*=face],.foto [class*=face] *,.foto [class*=driver],.foto [class*=driver] *{visibility:hidden!important}'; document.head.append(st); })()`);
    for (const [k, [x, y, a]] of [[-1500, 20, 0], [-420, 0, 0]].entries()) { await page(`__put(${x}, ${y}, ${a}, 0); __go(130, { throttle: true }); __go(16, { throttle: true, right: true, handbrake: true })`); await series('kapak' + k, 4, 13, { throttle: true, right: true }); }
    await page(`document.body.classList.remove('foto')`);
  }
  // The squad pulls level with the car instead of staying behind the camera
  if (want.includes('ekip')) {
    await page(`__put(-420, 0, 0, 0); __engine.crime(400, true); __go(60, { throttle: true }); __engine.policeSpawnTimer = 0; __go(420, { throttle: true }); window.__ekip = () => { const e = __engine, v = Math.hypot(e.pvx, e.pvy), c = Math.cos(e.pAngle), s = Math.sin(e.pAngle); e.police.slice(0, 3).forEach((p, i) => { const f = [95, 60, 150][i], l = [42, -46, -20][i]; p.x = e.px + c * f - s * l; p.y = e.py + s * f + c * l; p.angle = e.pAngle; p.vx = c * v; p.vy = s * v; }); return e.police.length; }; 0`);
    for (let i = 0; i < 4; i++) { log('ekip', await page(`__put(-300 + ${i} * 540, ${i % 2} * 540, 0, 260); __ekip()`)); await series('ekip' + i, 2, 12, { throttle: true }); }
  }
  if (want.includes('polis')) { await page(`__put(540, 0, 0, 0); __engine.policeSpawnTimer = 0; __engine.crime(400, true); __go(420, { throttle: true })`); await series('polis', 7, 55, { throttle: true }); }
  if (want.includes('yikim')) { await page(`(() => { const e = __engine; __put(0, 0, 0, 0); let best = null; for (const r of e.cells.values()) for (const b of r.cell.buildings) { const d = Math.abs(b.x - e.px) + Math.abs(b.y - e.py); if (!b.destroyed && b.halfW < 40 && b.height > 60 && (!best || d < best.d)) best = { b, d }; } const b = best.b; __put(b.x - b.halfW - 260, b.y, 0, 520); })()`); await series('yikim', 6, 9, { throttle: true, nitro: true }); }
  log('hatalar', await page('JSON.stringify(window.__hatalar || [])'));
};
