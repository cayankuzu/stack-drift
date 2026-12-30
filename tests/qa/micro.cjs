// The small things: money torn from its stack, a window that bursts, metal along a wall, the cut into the street, a menu button.
module.exports = async ({ page, shot, log }) => {
  const wait = (n) => page(`new Promise((ok) => { let n = ${n}; const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok(0)); f(); })`);
  // The game runs by hand: every step is a sixtieth of a second, however slow the computer is
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'${process.env.SKY || 'neon'}', qualityPreset:'${process.env.Q || 'high'}', autoOptimize:false, clips:'off'})`);
  await wait(6);
  await page(`document.head.insertAdjacentHTML('beforeend', '<style id="dur">.cut i, .cut b { animation-play-state: paused !important; animation-delay: -0.34s !important; } .cut i { animation-delay: -0.29s !important; }</style>'); [...document.querySelectorAll('button.play')][0].click(); 0`);
  await wait(3); await shot('gecis'); await page('document.getElementById("dur").remove(); 0');
  await page(`(() => { const e = __engine, up = e.update.bind(e); e.policeSpawnTimer = 9999; e.update = () => {}; window.__step = (n) => { for (let i = 0; i < n; i++) up(1 / 60); };
    window.__put = (x, y, a, v) => { e.px = x; e.py = y; e.pAngle = a; e.pvx = Math.cos(a) * v; e.pvy = Math.sin(a) * v; e.pz = e.pvz = 0; e.streamChunks(true); e.snapCameraImmediate(); for (const t of e.traffic) t.y += 4000; }; })()`);
  log('para', await page(`(() => { const e = __engine; let best = null; for (const rt of e.cells.values()) for (const c of rt.cell.coins) if (!e.collectedIds.has(c.id)) { const d = Math.hypot(c.x - 270, c.y); if (!best || d < best.d) best = { d, x: c.x, y: c.y }; }
    __put(best.x - 60, best.y, 0, 210); const before = e.runCoins; e.input = { ...e.input, throttle: true }; let n = 0; while (e.runCoins === before && n++ < 60) __step(1); __step(9); return JSON.stringify({ n, alinan: e.runCoins - before, havada: e.flyers.mesh.visible }); })()`));
  await wait(4); await shot('para');
  await page('__step(16); 0'); await wait(3); await shot('para2');
  log('cam', await page(`(() => { const e = __engine; __put(300, 0, 0, 260); const t = e.traffic[0]; Object.assign(t, { x: 345, y: 5, angle: Math.PI, vx: -90, vy: 0 }); let n = 0; const hp = e.hp; while (e.hp === hp && n++ < 60) { t.y = 5; __step(1); } __step(5); return JSON.stringify({ n, can: hp - e.hp, havada: e.flyers.mesh.visible, zirh: e.hp }); })()`));
  await wait(4); await shot('cam');
  await page('__step(60); 0'); await wait(3); await shot('cam2');
  log('surtme', await page(`(() => { const e = __engine; const B = []; for (const rt of e.cells.values()) for (const b of rt.cell.buildings) if (!b.destroyed && !b.isContainer && !b.isBarn && b.halfW > 25) B.push(b); B.sort((a, b) => Math.hypot(a.x - 300, a.y) - Math.hypot(b.x - 300, b.y)); const b = B[0];
    __put(b.x - b.halfW - 10, b.y - b.halfH - 8, 0.05, 230); e.input = { ...e.input, throttle: true, right: true }; let k = 0; const real = e.scrape.bind(e); e.scrape = (...a) => { k++; real(...a); }; for (let i = 0; i < 26; i++) { e.pvy = Math.max(e.pvy, 14); __step(1); } return JSON.stringify({ temas: k, hiz: Math.round(Math.hypot(e.pvx, e.pvy)) }); })()`));
  await wait(4); await shot('surtme');
  log('ses', await page(`(() => { try { document.querySelector('button.icon-btn')?.click(); return 'tamam'; } catch (x) { return String(x); } })()`));
};
