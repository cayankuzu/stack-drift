// Which things cost a draw call? Counts one frame by the place an object has in the scene and by its material.
module.exports = async ({ page, log }) => {
  const wait = (n) => page(`new Promise((ok) => { let n = ${n}; const f = () => (n-- > 0 ? requestAnimationFrame(f) : ok(0)); f(); })`);
  await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(10);
  const spots = JSON.parse(process.env.SPOTS || '[[0,0,0],[2,1,0.6],[1,-2,1.6]]');
  for (const [i, [cx, cy, a]] of spots.entries()) {
    await page(`(() => { const e = __engine; e.policeSpawnTimer = 9999; e.px = ${cx} * 540; e.py = ${cy} * 540; e.pvx = e.pvy = 0; e.pAngle = ${a}; e.streamChunks(true); e.snapCameraImmediate(); })()`); await wait(12);
    const r = await page(`new Promise((ok) => { const e = __engine, R = e.renderer, real = R.renderBufferDirect, n = new Map(), tri = new Map(); let all = 0;
      const top = (o) => { const w = []; for (let p = o; p && p !== e.scene; p = p.parent) w.push(p.name || p.userData?.kind || p.type); return w.slice(-3).reverse().join('>'); };
      R.renderBufferDirect = (c, s, g, m, o, gr) => { const key = top(o) + ' | ' + (m.name || m.type.replace('Mesh', '').replace('Material', '')) + (m.map ? '+' + String(m.map.image?.currentSrc || m.map.image?.src || m.map.name || 'tuval').split('/').pop().slice(0, 24) : '') + (m.transparent ? '+saydam' : '') + (o.isInstancedMesh ? '+cok' : ''); all++; n.set(key, (n.get(key) || 0) + 1); tri.set(key, (tri.get(key) || 0) + (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1)); return real.call(R, c, s, g, m, o, gr); };
      const up = e.onFrame; e.onFrame = (c) => { up?.(c); e.onFrame = up; R.renderBufferDirect = real; ok(JSON.stringify([all, [...n].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => k + ': ' + v + ' (' + Math.round(tri.get(k) / 1000) + 'k)')])); }; })`);
    const [all, list] = JSON.parse(r); log(process.env.DIST || 'dist-qa', 'yer', i, 'cizim', all); for (const l of list) log('   ', l);
  }
};
