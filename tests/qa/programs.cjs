// Which shader programs are made in the middle of a run? Everything listed here should have been warmed up while loading.
// Drives through every district and weather event; prints each late program with what differs from its nearest relative.
module.exports = async ({ page, log, wait }) => {
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'${process.env.SKY || 'sunset'}', muted:true, clips:'off'${process.env.Q ? `, qualityPreset:'${process.env.Q}'` : ''}})`);
  await wait(400);
  await page(`(() => { const e = __engine, R = e.renderer; window.__late = []; window.__seen = new Map(R.info.programs.map((p) => [p.cacheKey, p])); window.__start = __seen.size; let step = 'menu'; window.__step = (s) => { step = s; };
    const check = () => { for (const p of R.info.programs) if (!__seen.has(p.cacheKey)) { let best = null, n = 1e9; const a = p.cacheKey.split(','); for (const [k, q] of __seen) { if (q.name !== p.name) continue; const b = k.split(','); if (b.length !== a.length) continue; const d = []; a.forEach((x, i) => { if (x !== b[i]) d.push(i + ':' + String(b[i]).slice(0, 24) + '>' + x.slice(0, 24)); }); if (d.length < n) { n = d.length; best = d; } }
        let who = ''; e.scene.traverse((o) => { if (who || !o.material) return; for (const m of [].concat(o.material)) { const pr = R.properties.get(m); if (pr.programs && [...pr.programs.values()].includes(p)) { const par = []; for (let q = o; q && par.length < 4; q = q.parent) par.push(q.name || q.type); who = m.type + ' ' + (m.name || '') + ' map' + !!m.map + ' vc' + m.vertexColors + ' tr' + m.transparent + ' side' + m.side + ' [' + par.join('<') + ']' + (o.isSkinnedMesh ? ' skinned' : '') + (o.isInstancedMesh ? ' inst' : ''); break; } } });
        __late.push({ step, name: p.name, who, near: best ? best.slice(0, 8) : 'yok' }); __seen.set(p.cacheKey, p); } requestAnimationFrame(check); }; requestAnimationFrame(check); })()`);
  await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(900);
  await page(`(() => { const e = __engine; setInterval(() => { if (e.hp < 40) e.hp = e.maxHp; }, 100); window.__go = (x, y, a, v) => { e.px = x; e.py = y; e.pAngle = a; e.pvx = Math.cos(a) * v; e.pvy = Math.sin(a) * v; e.pz = 0; e.pvz = 0; e.streamChunks(true); e.input = { ...e.input, throttle: true, nitro: true }; }; })()`);
  for (let i = 0; i < 12; i++) { await page(`__step('mahalle${i}');__go(${(i % 4) * 540 * 2 - 1600},${Math.floor(i / 4) * 540 * 3 - 1600},${i * 0.8},300)`); await wait(1100); }
  await page("__step('ez');(()=>{const e=__engine,L=e.living.filter((c)=>c.alive),c=L[0];if(!c)return;const a=Math.atan2(c.y-e.py,c.x-e.px);__go(c.x-Math.cos(a)*90,c.y-Math.sin(a)*90,a,300)})()"); await wait(1500);
  await page("__step('yik');(()=>{const e=__engine;for(const rt of e.cells.values())for(const b of rt.cell.buildings)if(!b.destroyed&&Math.hypot(b.x-e.px,b.y-e.py)<500)e.demolishBuilding(rt,b,200,0)})()"); await wait(1500);
  await page("__step('polis');__engine.crime(240,true);__engine.policeSpawnTimer=0.1"); await wait(5000);
  const L = JSON.parse(await page('JSON.stringify(__late)')); log('BASTA', await page('__start'), 'SONRADAN', L.length);
  for (const x of L) log(x.step, '|', x.name, '|', x.who, '|', JSON.stringify(x.near));
};
