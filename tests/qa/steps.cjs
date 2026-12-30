// Which part of the engine's own step costs what: every method of the engine timed without the ones it calls.
module.exports = async ({ page, log, wait }) => {
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(900);
  const out = await page(`(() => {
    const e = __engine, up0 = e.update, own = {}, stack = [];
    const wrap = (o, k) => { const f = o[k]; o[k] = function (...a) { const t = performance.now(); stack.push(0); try { return f.apply(this, a); } finally { const d = performance.now() - t, inner = stack.pop(); own[k] = (own[k] || 0) + d - inner; if (stack.length) stack[stack.length - 1] += d; } }; };
    const P = Object.getPrototypeOf(e);
    for (const k of Object.getOwnPropertyNames(P)) { const d = Object.getOwnPropertyDescriptor(P, k); if (k !== 'constructor' && typeof d.value === 'function') { const o = { [k]: d.value }; wrap(o, k); e[k] = o[k]; } }
    const run = e.update.bind(e); e.update = () => {};
    e.policeSpawnTimer = 9999; e.px = 270 * 0; e.py = 0; e.pAngle = 0; e.streamChunks(true);
    for (let i = 0; i < 60; i++) run(1 / 60);
    for (const k in own) own[k] = 0;
    const L = []; const N = 700;
    for (let i = 0; i < N; i++) { e.hp = e.maxHp; e.bust = 0; e.input = { ...e.input, throttle: i % 80 < 40 }; const t = performance.now(); run(1 / 60); L.push(performance.now() - t); }
    L.sort((a, b) => a - b);
    const top = Object.entries(own).sort((a, b) => b[1] - a[1]).slice(0, 16).map(([k, v]) => k + ' ' + (v / N).toFixed(2)).join(', ');
    return 'orta ' + L[N >> 1].toFixed(2) + ' en hizli %10 ' + L[N / 10 | 0].toFixed(2) + ' | ' + top;
  })()`);
  log(process.env.DIST, out);
};
