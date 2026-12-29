// Where do long frames come from? Plays (people, houses, police) with the CPU profiler on and lists what ran in the longest frames.
module.exports = async ({ page, log, wait, win }) => {
  const d = win.webContents.debugger; if (!d.isAttached()) d.attach('1.3');
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'${process.env.SKY || 'sunset'}', muted:true, clips:'off'${process.env.Q ? `, qualityPreset:'${process.env.Q}'` : ''}})`);
  log('YUKLEME', await page('Math.round(performance.now())'), 'ms');
  await wait(500); await d.sendCommand('Profiler.enable'); await d.sendCommand('Profiler.setSamplingInterval', { interval: 1000 }); await d.sendCommand('Profiler.start');
  await page(`(() => { window.__f = []; let l = performance.now(); const t = (n) => { __f.push([Math.round(n), Math.round(n - l)]); l = n; requestAnimationFrame(t); }; requestAnimationFrame(t); })()`);
  await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1500);
  await page(`(() => { const e = __engine; window.__mark = []; setInterval(() => { if (e.hp < 40) e.hp = e.maxHp; }, 100);
    window.__go = (x, y, a, v) => { e.px = x; e.py = y; e.pAngle = a; e.pvx = Math.cos(a) * v; e.pvy = Math.sin(a) * v; e.pz = 0; e.pvz = 0; e.streamChunks(true); e.input = { ...e.input, throttle: true, nitro: true }; }; })()`);
  const step = async (name, code, ms) => { await page(`__mark.push(['${name}', Math.round(performance.now())]);${code}`); await wait(ms); };
  for (let i = 0; i < 4; i++) await step('ez' + i, "(()=>{const e=__engine,L=e.living.filter((c)=>c.alive),c=L[Math.floor(L.length*0.4)];if(!c)return;const a=Math.atan2(c.y-e.py,c.x-e.px);__go(c.x-Math.cos(a)*90,c.y-Math.sin(a)*90,a,300)})()", 1800);
  for (let i = 0; i < 3; i++) await step('yik' + i, "(()=>{const e=__engine,B=[];for(const rt of e.cells.values())for(const b of rt.cell.buildings)if(!b.destroyed&&!b.isContainer&&!b.isBarn&&b.halfW)B.push(b);B.sort((a,b)=>Math.hypot(a.x-e.px,a.y-e.py)-Math.hypot(b.x-e.px,b.y-e.py));const b=B[0];b.hp=1;__go(b.x-b.halfW-110,b.y,0,560)})()", 2200);
  await step('polis', "(()=>{const e=__engine;e.crime(240,true);e.policeSpawnTimer=0.1})()", 5000);
  const { profile } = await d.sendCommand('Profiler.stop');
  const f = JSON.parse(await page('JSON.stringify(__f)')); const marks = JSON.parse(await page('JSON.stringify(__mark)'));
  const dt = f.slice(5).map((x) => x[1]).sort((a, b) => a - b); log('KARE', 'adet', dt.length, 'orta', dt[dt.length >> 1], '%99', dt[Math.floor(dt.length * 0.99)], 'en uzun', dt.slice(-6).join(' '), 'yikilan', await page('__engine.buildingsDestroyed'), 'ezilen', await page('__engine.stats.kills'));
  log('ADIMLAR', JSON.stringify(marks));
  const byId = new Map(profile.nodes.map((n) => [n.id, n])); for (const n of profile.nodes) for (const c of n.children || []) byId.get(c).parent = n;
  let t = profile.startTime; const times = profile.timeDeltas.map((x) => (t += x)); const off = profile.startTime / 1000 - (f[0][0] - 60);
  const all = new Map(); profile.samples.forEach((id, i) => { const k = byId.get(id).callFrame.functionName || '?'; all.set(k, (all.get(k) || 0) + profile.timeDeltas[i] / 1000); });
  const sum = [...all.values()].reduce((a, b) => a + b, 0); log('GENEL', [...all].sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => `${k}:%${(v / sum * 100).toFixed(1)}`).join(' '));
  // Who calls the busiest function, with its place in the file
  const parent = new Map(); for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const self = new Map(); profile.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + profile.timeDeltas[i] / 1000));
  for (const [id, ms] of [...self].filter(([id]) => !/idle|program|garbage/.test(byId.get(id).callFrame.functionName)).sort((a, b) => b[1] - a[1]).slice(0, 4)) {
    const way = []; for (let k = id; k && way.length < 9; k = parent.get(k)) { const c = byId.get(k).callFrame; way.push(`${c.functionName || '?'}@${c.lineNumber}:${c.columnNumber}`); }
    log('YOL', Math.round(ms), 'ms', way.join(' < '));
  }
  log('EKRAN KARTI', await page(`(() => { const g = __engine.renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : '?'; })()`), await page('__engine.settings.qualityPreset'), await page('JSON.stringify(window.__stackDriftPerf || {})'));
  for (const [at, ms] of f.slice(5).sort((a, b) => b[1] - a[1]).slice(0, 5)) {
    const self = new Map(), incl = new Map(); profile.samples.forEach((id, i) => { const T = times[i] / 1000 - off; if (T < at - ms - 30 || T > at + 60) return; const w = profile.timeDeltas[i] / 1000; let n = byId.get(id); const k = n.callFrame.functionName || '?'; self.set(k, (self.get(k) || 0) + w); const seen = new Set(); for (; n; n = n.parent) { const q = n.callFrame.functionName; if (q && !seen.has(q)) { seen.add(q); incl.set(q, (incl.get(q) || 0) + w); } } });
    const top = (m) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 9).map(([k, v]) => `${k}:${Math.round(v)}`).join(' '); log('UZUN KARE', at, ms, 'ms | kendi', top(self), '| toplam', top(incl));
  }
};
