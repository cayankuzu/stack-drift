// Close looks at what a drive only passes: cloth on the houses, paint of the car, people in the headlights.
// SKY, Q, PARTS=tente,bayrak,flama,camasir,boya,far
module.exports = async ({ page, shot, log, wait }) => {
  const sky = process.env.SKY || 'neon';
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'${sky}', qualityPreset:'${process.env.Q || 'ultra'}', autoOptimize:false, muted:true, clips:'off'})`);
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(700);
  await page(`(() => { const e = __engine; e.policeSpawnTimer = 9999; e.updateCamera = () => { const c = window.__cam; if (!c) return; e.camera.position.set(...c.at); e.camera.lookAt(...c.to); e.camera.fov = c.fov || 40; e.camera.updateProjectionMatrix(); };
    window.__find = (n) => { let best = null, bd = 1e9; const p = e.camera.position.constructor; e.worldGroup.traverse((o) => { if (o.isMesh && o.geometry.attributes.position.count === n && o.geometry.attributes.uv && o.geometry.attributes.color && o.geometry.boundingSphere && o.geometry.attributes.position.usage === 35048) { const v = new p(); o.getWorldPosition(v); const d = Math.hypot(v.x - e.px, v.z - e.py); if (d < bd) { bd = d; best = { x: v.x, y: v.y, z: v.z, r: o.rotation.y }; } } }); return best; };
    window.__go = (x, y, a) => { e.px = x; e.py = y; e.pvx = e.pvy = 0; e.pz = e.pvz = 0; e.pAngle = a; e.streamChunks(true); }; })()`);
  const parts = (process.env.PARTS || 'tente,bayrak,flama,camasir,boya,far').split(',');
  const cloth = { tente: ['awning', 0, 8, 42, 14], bayrak: ['flag', 6, -4, 34, -4], flama: ['banner', 26, -6, 20, -8], camasir: ['washing', 0, -4, 34, -3] };
  for (const [name, [kind, dx, dy, dz, ty]] of Object.entries(cloth)) {
    if (!parts.includes(name)) continue;
    // Every block is built at once inside the page: waiting for each one took longer than the whole test
    const f = await page(`(()=>{const e=__engine;for(let r=0;r<7;r++)for(let q=0;q<7;q++){__go((q-3)*1080,(r-3)*1080,0);let hit=null;e.worldGroup.traverse((o)=>{if(!hit&&o.userData.cloth==='${kind}'){o.updateWorldMatrix(true,false);const m=o.matrixWorld.elements;hit=[m[12],m[13],m[14]];}});if(hit){__go(hit[0],hit[2]+60,0);return hit;}}return null})()`);
    if (!f) { log(name, 'bulunamadi'); continue; }
    await page(`window.__cam={at:[${f[0] + dx + 10},${f[1] + dy},${f[2] + dz}],to:[${f[0] + (name === 'bayrak' ? 6 : 0)},${f[1] + ty},${f[2]}],fov:46}`);
    await wait(900); await shot(`${sky}_${name}`); const y = await page(`(()=>{let g;__engine.worldGroup.traverse((o)=>{if(o.userData.cloth==='${kind}')g=o.geometry});window.__p=g.attributes.position.array.slice();const f0=__engine.renderer.info.render.frame,t0=performance.now();return new Promise((r)=>{const look=()=>{const n=__engine.renderer.info.render.frame-f0;if(n<60&&performance.now()-t0<6000)return setTimeout(look,30);let m=0;const p=g.attributes.position.array;for(let i=0;i<p.length;i++)m=Math.max(m,Math.abs(p[i]-__p[i]));r(m.toFixed(2)+' ('+n+' cizim)');};look();})})()`); log(name, 'hareket', y, JSON.stringify(f.map(Math.round)));
  }
  if (parts.includes('boya')) {
    for (const [i, x] of [40, 90, 150].entries()) { await page(`__go(${x},0,0);__cam={at:[${x + 26},9,-24],to:[${x},4,0],fov:42}`); await wait(500); await shot(`${sky}_boya_${i}`); }
  }
  if (parts.includes('far')) {
    await page(`__go(300,0,0);(()=>{const e=__engine;e.living.filter((c)=>c.alive).slice(0,6).forEach((c,i)=>{c.x=360+i*16;c.y=(i%2?1:-1)*(4+i*3);c.vx=c.vy=0;});__cam={at:[256,21,0],to:[350,6,0],fov:54}})()`);
    await wait(350); await shot(`${sky}_far`);
  }
  log('KUMAS', await page(`(()=>{const n={};let all=0;__engine.scene.traverseVisible((o)=>{if(o.isMesh)all++;if(o.userData.cloth)n[o.userData.cloth]=(n[o.userData.cloth]||0)+1});return JSON.stringify(n)+' toplam nesne '+all})()`));
  log('PROGRAM HATASI', await page('__engine.renderer.info.programs.filter((p)=>p.diagnostics&&!p.diagnostics.runnable).length'));
};
