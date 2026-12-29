// A bot plays the real game: runs people over, shakes the police awake, rams buildings and checks rage and the face.
// MODE=people|building|both, SEC=seconds per part, SKY, CAR
module.exports = async ({ page, shot, log, wait }) => {
  const S = +process.env.SEC || 14;
  await page(`__engine.applySettings({...__engine.settings, atmosphere:'${process.env.SKY || 'sunset'}', muted:true, clips:'off', cameraMode:'${process.env.CAM || 'chase'}'${process.env.Q ? `, ...{qualityPreset:'${process.env.Q}'}` : ''}})`);
  await wait(800);
  await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1200);
  await page(`(() => {
    const e = __engine; window.__bot = { mode: 'people', yuz: new Set(), soz: new Set(), minFps: 999, maxPolis: 0 };
    const pick = () => {
      let best = null, bd = 1e9;
      const tryIt = (x, y, k = 1) => { const d = Math.hypot(x - e.px, y - e.py) * k; if (d < bd) { bd = d; best = { x, y }; } };
      if (__bot.mode === 'people') for (const c of e.living) { if (c.dead || c.hp <= 0 || c.state === 'dead') continue; const f = Math.cos(Math.atan2(c.y - e.py, c.x - e.px) - e.pAngle); tryIt(c.x, c.y, f > 0 ? 1 : 2.4); }
      else for (const rt of e.cells.values()) for (const b of rt.cell.buildings) if (!b.destroyed) tryIt(b.x, b.y);
      return best;
    };
    setInterval(() => {
      if (e.phase !== 'playing') return;
      const t = pick(); if (!t) return;
      let d = Math.atan2(t.y - e.py, t.x - e.px) - e.pAngle; d = Math.atan2(Math.sin(d), Math.cos(d));
      const stuck = Math.hypot(e.pvx, e.pvy) < 12; __bot.s = stuck ? (__bot.s || 0) + 1 : 0; const back = __bot.s > 25 && __bot.s % 60 < 34;
      e.input = { ...e.input, left: back ? d > 0 : d < -0.06, right: back ? d < 0 : d > 0.06, throttle: !back, brake: back, nitro: Math.abs(d) < 0.3 && e.nitro > 15, handbrake: Math.abs(d) > 1.4 && !stuck };
      if (e.hp < 40) e.hp = e.maxHp;
      const p = window.__stackDriftPerf || {}; __bot.minFps = Math.min(__bot.minFps, p.fps ?? 999); __bot.maxPolis = Math.max(__bot.maxPolis, (e.police || []).length);
      if (e.faceEvent) __bot.yuz.add(e.faceEvent.kind || e.faceEvent.type || JSON.stringify(e.faceEvent).slice(0, 40)); if (e.driverSpeech) __bot.soz.add(e.driverSpeech.text || JSON.stringify(e.driverSpeech).slice(0, 80));
    }, 50);
  })()`);
  const st = () => page('(()=>{const e=__engine,p=window.__stackDriftPerf||{};return JSON.stringify({puan:Math.round(e.score),yildiz:e.wantedStars,polis:(e.police||[]).length,enCokPolis:__bot.maxPolis,parcalananPolis:e.wreckedPolice,yikilan:p.buildingsDestroyed,ofke:e.rage.frenzy>0?"DELI":Math.round((e.rage.value??e.rage.level??0)*100)/100,istatistik:e.stats,fps:p.fps,enDusukFps:__bot.minFps,cizim:p.drawCalls,ucgen:p.triangles,yuz:[...__bot.yuz],soz:[...__bot.soz].slice(-4)})})()');
  for (const mode of (process.env.MODE || 'people,building').split(',')) {
    await page(`__bot.mode='${mode}'`);
    for (let i = 0; i < 4; i++) { await wait((S * 1000) / 4); await shot(`${process.env.NAME || 'oyun'}_${mode}_${i}`); }
    log(mode, await st());
  }
};
