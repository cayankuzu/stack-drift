// Smooth driving? Straight ahead at 65 m/s through 24 new blocks, one step of the game after another; the time of every step that builds streets.
module.exports = async ({ page, log, wait }) => {
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1500);
  log(process.env.DIST, await page(`(() => { const e = __engine; e.policeSpawnTimer = 9999; e.settings.autoOptimize = false; const up = e.update.bind(e), real = e.streamChunks.bind(e); e.update = () => {}; e.composer.render = () => {};
    let ms = 0; e.streamChunks = (i) => { const t = performance.now(); real(i); ms += performance.now() - t; };
    const W = {}; for (const k of ['mountCell', 'buildHouse', 'rebuildBuildingBatch', 'upgradeCellToFull', 'spawnLivingForCell']) { if (!e[k]) continue; const f = e[k].bind(e); W[k] = []; e[k] = (...x) => { const t = performance.now(), r = f(...x); W[k].push(performance.now() - t); return r; }; }
    const L = [], S = []; e.px = 60; e.py = 20; e.pz = 0; e.pAngle = 0; e.streamChunks(true); let missing = 0, worst = 1e9;
    for (let i = 0; i < 2000; i++) { e.py = 20; e.pAngle = 0; e.pvx = 384; e.pvy = 0; e.pz = 0; e.hp = e.maxHp; for (const t of e.traffic) if (Math.abs(t.y - 20) < 60) t.y += 3000; ms = 0; const t = performance.now(); up(1 / 60); S.push(performance.now() - t); L.push(ms);
      // The nearest street ahead that is not there yet
      const cx = Math.floor(e.px / 540), cy = Math.floor(e.py / 540); for (let d = 0; d <= 3; d++) for (let k = -2; k <= 2; k++) { const rt = e.cells.get((cx + d) + ',' + (cy + k)); if (!rt || rt.houses) worst = Math.min(worst, (cx + d) * 540 - e.px); } }
    const q = (l) => { const s = [...l].sort((a, b) => a - b); return [0.5, 0.95, 0.99, 0.998, 1].map((k) => +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(1)).join(' / '); };
    const parts = Object.fromEntries(Object.entries(W).map(([k, l]) => [k, l.length + 'x ' + q(l.slice(49))]));
    return JSON.stringify({ parts, blok: Math.round((e.px - 60) / 540), sokakMs: q(L), toplamSokakMs: Math.round(L.reduce((a, b) => a + b, 0)), adimMs: q(S), uzunSokak: L.filter((x) => x > 25).length, enYakinEksik: worst, hucre: e.cells.size, insan: e.living.length }); })()`));
};
