// The systems the game is about, one by one, through the real collision code: crowd, building, police, rage, wreck.
// PARTS=ez,yik,polis,ofke  SKY  Q (quality)  NAME
module.exports = async ({ page, shot, log, wait }) => {
  const N = process.env.NAME || 'sistem';
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'${process.env.SKY || 'sunset'}', muted:true, clips:'off', cameraMode:'${process.env.CAM || 'chase'}'${process.env.Q ? `, qualityPreset:'${process.env.Q}'` : ''}})`);
  await wait(600); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(900);
  await page(`(() => { const e = __engine;
    window.__go = (x, y, a, v) => { e.px = x; e.py = y; e.pAngle = a; e.pvx = Math.cos(a) * v; e.pvy = Math.sin(a) * v; e.pz = 0; e.pvz = 0; e.hp = e.maxHp; e.streamChunks(true); e.snapCameraImmediate && e.snapCameraImmediate(); e.input = { ...e.input, throttle: true, nitro: true, left: false, right: false, brake: false, handbrake: false }; };
    window.__yuz = new Set(); window.__soz = new Set(); window.__fps = []; window.__gap = 0; let last = performance.now(); const tick = (t) => { __gap = Math.max(__gap, t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    setInterval(() => { const f = e.faceEvent, d = e.driverSpeech, p = window.__stackDriftPerf; if (f) __yuz.add(f.kind || f.mood || JSON.stringify(f).slice(0, 50)); if (d) __soz.add(d.text || JSON.stringify(d).slice(0, 80)); if (p) __fps.push(p.fps); if (e.hp < 40) e.hp = e.maxHp; }, 100);
    window.__crowd = () => { const L = e.living.filter((c) => c.alive); let best = L[0], n = -1; for (const c of L) { const k = L.reduce((s, o) => s + (Math.hypot(o.x - c.x, o.y - c.y) < 40 ? 1 : 0), 0); if (k > n && Math.hypot(c.x - e.px, c.y - e.py) > 60) { n = k; best = c; } } return { x: best.x, y: best.y, n }; };
    window.__house = (i) => { const B = []; for (const rt of e.cells.values()) for (const b of rt.cell.buildings) if (!b.destroyed && !b.isContainer && !b.isBarn) B.push(b); B.sort((a, b) => Math.hypot(a.x - e.px, a.y - e.py) - Math.hypot(b.x - e.px, b.y - e.py)); return B[i]; };
  })()`);
  const st = () => page('(()=>{const g=Math.round(__gap);__gap=0;const e=__engine,p=window.__stackDriftPerf||{},s=e.stats,f=__fps.slice(-60);return JSON.stringify({enUzunKareMs:g,puan:Math.round(e.score),kombo:e.combo,ezilen:s.kills,polis:(e.police||[]).length,yildiz:e.wantedStars,polisKO:e.wreckedPolice,yikilan:p.buildingsDestroyed,kir:e.fx&&e.shards?e.shards.length:undefined,camKan:p.screenBlood,camEt:p.lensGore,leke:p.splats,ofke:e.rage.frenzy>0?"ACIK":"kapali",cilgin:s.frenzies,fps:Math.round(f.reduce((a,b)=>a+b,0)/Math.max(1,f.length)),cizim:p.drawCalls,ucgen:p.triangles})})()');
  const parts = (process.env.PARTS || 'ez,yik,polis,ofke').split(',');
  await wait(1500); log('BASLANGIC', await st());
  if (parts.includes('ez')) {
    for (let i = 0; i < 3; i++) {
      await page('(()=>{const c=__crowd(),e=__engine,a=Math.atan2(c.y-e.py,c.x-e.px);__go(c.x-Math.cos(a)*95,c.y-Math.sin(a)*95,a,300)})()');
      await wait(330); await shot(`${N}_ez_${i}a`); await wait(500); await shot(`${N}_ez_${i}b`);
    }
    log('EZME', await st());
  }
  if (parts.includes('yik')) {
    for (let i = 0; i < 2; i++) {
      await page(`(()=>{const b=__house(${i}),e=__engine,w=(b.w||b.width||60)/2;__go(b.x-w-150,b.y,0,560)})()`);
      await wait(450); await shot(`${N}_yik_${i}a`); await wait(900); await shot(`${N}_yik_${i}b`); log('yikim', i, await st());
    }
    log('YIKIM', await st());
  }
  if (parts.includes('polis')) {
    await page('(()=>{const e=__engine;e.crime(240,true);e.policeSpawnTimer=0.1;e.input={...e.input,throttle:true,nitro:false}})()');
    for (let i = 0; i < 3; i++) { await wait(2300); await shot(`${N}_polis_${i}`); }
    log('POLIS', await st());
    // Ram the nearest cruiser again and again until it burns
    for (let i = 0; i < 9 && !(await page('__engine.wreckedPolice>0')); i++) {
      await page('(()=>{const e=__engine,p=[...e.police].sort((a,b)=>Math.hypot(a.x-e.px,a.y-e.py)-Math.hypot(b.x-e.px,b.y-e.py))[0];if(!p)return;const a=Math.atan2(p.y-e.py,p.x-e.px);__go(p.x-Math.cos(a)*70,p.y-Math.sin(a)*70,a,560)})()');
      await wait(260); if (i === 1) await shot(`${N}_polis_carp`); await wait(500);
    }
    await shot(`${N}_polis_ko`); log('POLIS CARPMA', await st());
  }
  if (parts.includes('ofke')) {
    for (let i = 0; i < 6 && !(await page('__engine.rage.frenzy>0')); i++) { await page('(()=>{const c=__crowd(),e=__engine,a=Math.atan2(c.y-e.py,c.x-e.px);__go(c.x-Math.cos(a)*80,c.y-Math.sin(a)*80,a,320)})()'); await wait(700); }
    await shot(`${N}_ofke`); log('OFKE', await st());
  }
  log('yuz', await page('[...__yuz].join(" ")')); log('soz', await page('[...__soz].join(" | ")'));
};
