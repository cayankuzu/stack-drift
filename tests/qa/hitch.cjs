// Which textures and programs are made while playing (they should all be ready before)? Drives fast through many blocks. CAM  CAR
module.exports = async ({ page, log, wait }) => {
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1500);
  await page(`(() => { const e = __engine, gl = e.renderer.getContext(); e.settings.autoOptimize = false; ${process.env.CAR ? `e.setCar(__cars[${process.env.CAR}]);` : ''} ${process.env.CAM ? `e.setCameraMode('${process.env.CAM}');` : ''}
    window.__h = { step: [], draw: [], tex: [], prog: [], up: 0 }; let cause = '';
    const wrap = (o, k, f) => { const real = o[k].bind(o); o[k] = (...a) => f(real, a); };
    for (const k of ['texSubImage2D', 'texImage2D', 'compressedTexSubImage2D']) wrap(gl, k, (r, a) => { const t = performance.now(), x = r(...a), ms = performance.now() - t; const im = a[a.length - 1]; __h.up += ms; if (ms > 3) __h.tex.push([Math.round(ms), im && (im.src || im.currentSrc || (im.width ? im.constructor.name + im.width + 'x' + im.height : im.constructor?.name + (im.length || ''))) || '?'].join(' ').slice(-60)); return x; });
    wrap(gl, 'linkProgram', (r, a) => { __h.prog.push(e.renderer.info.programs.length); return r(...a); });
    const up = e.update.bind(e), draw = e.composer.render.bind(e.composer); e.update = () => {}; e.composer.render = () => {};
    window.__go1 = (n) => { for (let i = 0; i < n; i++) { let t = performance.now(); e.hp = e.maxHp; up(1 / 60); __h.step.push([performance.now() - t, Math.round(e.px / 540) + ',' + Math.round(e.py / 540)]); t = performance.now(); draw(1 / 60); gl.finish?.(); __h.draw.push(performance.now() - t); } }; })()`);
  const say = async (name) => log(name, await page(`(() => { const q = (l) => { const s = [...l].sort((a, b) => a - b); return [0.5, 0.95, 0.99, 1].map((k) => +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(1)).join('/'); }; const h = __h; const o = { adim: q(h.step.map((x) => x[0])), enUzun: h.step.sort((a, b) => b[0] - a[0]).slice(0, 4).map((x) => Math.round(x[0]) + '@' + x[1]), cizim: q(h.draw), doku: h.tex.length, dokuMs: Math.round(h.up), hangi: h.tex.slice(0, 8), program: h.prog.length }; h.step = []; h.draw = []; h.tex = []; h.prog = []; h.up = 0; return JSON.stringify(o); })()`));
  await page('__go1(30)'); await say('basla');
  // Down the middle of the road at 60 m/s: a new block every second and a half
  for (let k = 0; k < 5; k++) { await page(`(() => { const e = __engine; for (let i = 0; i < 9; i++) { e.py = ${k % 2 ? 540 * 3 : 0}; e.pz = 0; e.pAngle = 0; e.pvx = 354; e.pvy = 0; e.traffic.forEach((t) => { if (Math.abs(t.y - e.py) < 60) t.y += 3000; }); e.input = { ...e.input, throttle: true }; __go1(10); } })()`); }
  await say('yol');
  await page(`(() => { const e = __engine; const L = e.living.filter((c) => c.alive).slice(0, 12); for (const c of L) { e.px = c.x - 40; e.py = c.y; e.pAngle = 0; e.pvx = 300; e.pvy = 0; __go1(8); } })()`); await say('ezme');
  await page(`(() => { const e = __engine; for (let q = 0; q < 6; q++) { const B = []; for (const rt of e.cells.values()) for (const b of rt.cell.buildings) if (!b.destroyed && !b.isContainer && !b.isBarn && b.halfW) B.push(b); B.sort((a, b) => Math.hypot(a.x - e.px, a.y - e.py) - Math.hypot(b.x - e.px, b.y - e.py)); const b = B[0]; b.hp = 1; e.px = b.x - b.halfW - 40; e.py = b.y; e.pAngle = 0; e.pvx = 500; e.pvy = 0; __go1(24); } })()`); await say('yikma');
};
