// What a hit into a crowd looks like on the strongest gore level of a build. Stores with stricter rules allow blood, but no torn bodies.
module.exports = async ({ page, shot, log, wait }) => {
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1200);
  const f = (n) => page(`new Promise((ok) => { let n = ${n}; const g = () => (n-- > 0 ? requestAnimationFrame(g) : ok(0)); g(); })`);
  await page(`(() => { const e = __engine, up = e.update.bind(e); e.update = () => {}; window.__s = (n) => { for (let i = 0; i < n; i++) { e.hp = e.maxHp; e.bust = 0; e.policeSpawnTimer = 9999; e.input = { ...e.input, throttle: true }; up(1 / 60); } return 0; }; })()`);
  log('seviye', await page('__engine.settings.violence'));
  for (let i = 0; i < 4; i++) {
    log('kisi', await page(`(() => { const e = __engine; __s(1); e.px = ${i % 2} * 540; e.py = ${i > 1 ? 540 : 0}; e.pAngle = 0; e.streamChunks(true); __s(6); const p = e.living.filter((c) => c.alive); let b = null; for (const a of p) { const n = p.filter((c) => Math.hypot(c.x - a.x, c.y - a.y) < 45).length; if (!b || n > b.n) b = { a, n }; } if (!b) return 'yok'; e.px = b.a.x - 130; e.py = b.a.y; e.pvx = 330; e.pvy = 0; e.snapCameraImmediate(); return b.n; })()`));
    await page('__s(22)'); await f(3); await shot('gore_' + i + 'a'); await page('__s(16)'); await f(3); await shot('gore_' + i + 'b');
    log('kopan', await page('__engine.living.filter((c) => c.severed && c.severed.size).length'), 'ezilen', await page('__engine.living.filter((c) => !c.alive).length'));
  }
};
