// The phone version played with real fingers: npx electron desktop/qa.cjs tests/qa/touch.cjs <out> 844 390 --touch
module.exports = async ({ page, shot, log, wait, win }) => {
  const send = (type, pts) => win.webContents.debugger.sendCommand('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const mid = (sel, i = 0) => page(`(()=>{const e=document.querySelectorAll(${JSON.stringify(sel)})[${i}];if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,w:Math.round(r.width),h:Math.round(r.height)}})()`);
  const tap = async (sel, i) => { const p = await mid(sel, i); if (!p) { log('YOK', sel); return false; } await send('touchStart', [{ x: p.x, y: p.y, id: 1 }]); await wait(60); await send('touchEnd', []); await wait(120); return true; };
  const st = () => page('(()=>{const e=__engine;return JSON.stringify({hiz:Math.round(Math.hypot(e.pvx,e.pvy)/5.9*3.6),aci:+e.pAngle.toFixed(2),girdi:e.input,ezilen:e.stats.kills,fps:(window.__stackDriftPerf||{}).fps,kalite:e.settings.qualityPreset,kamera:e.settings.cameraMode})})()');
  await wait(1200); await shot('tel_menu');
  log('OYNA', await tap('button.play')); await wait(1500); await page('__engine.policeSpawnTimer=9999'); await shot('tel_oyun'); log('GAZ', await st());
  const pad = await mid('.steer-cluster'); log('DIREKSIYON', JSON.stringify(pad));
  if (pad) {
    await send('touchStart', [{ x: pad.x, y: pad.y, id: 1 }]); await send('touchMove', [{ x: pad.x + pad.w * 0.35, y: pad.y, id: 1 }]); await wait(900); await shot('tel_saga'); log('SAGA', await st());
    // second finger on the drift pad while the first one steers
    const hb = await mid('.hb-pad'); await send('touchStart', [{ x: pad.x + pad.w * 0.35, y: pad.y, id: 1 }, { x: hb.x, y: hb.y, id: 2 }]); await wait(700); await shot('tel_drift'); log('DRIFT', await st());
    await send('touchMove', [{ x: pad.x - pad.w * 0.35, y: pad.y, id: 1 }, { x: hb.x, y: hb.y, id: 2 }]); await wait(500); log('SOLA', await st()); await send('touchEnd', []);
  }
  for (const s of ['.nitro-pad, [class*=nitro]', '.pedal-brake']) { const p = await mid(`.action-cluster ${s.split(', ').join(', .action-cluster ')}`); if (!p) { log('YOK', s); continue; } await send('touchStart', [{ x: p.x, y: p.y, id: 3 }]); await wait(500); log(s, JSON.stringify(p), await st()); await send('touchEnd', []); await wait(200); }
  log('BIRAKINCA', await st());
  log('BOYUTLAR', await page(`JSON.stringify([...document.querySelectorAll('.action-cluster button, .touch-dock button, .hud button')].map(b=>{const r=b.getBoundingClientRect();return (b.getAttribute('aria-label')||b.textContent).slice(0,12)+' '+Math.round(r.width)+'x'+Math.round(r.height)+(r.right>innerWidth||r.bottom>innerHeight||r.x<0||r.y<0?' TASIYOR':'')}))`));
  await page('window.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",code:"Escape"}))'); await wait(500); await shot('tel_dur');
};
