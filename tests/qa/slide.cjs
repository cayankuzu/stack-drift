// One long handbrake slide on an empty road, always the same: looks at tyre smoke, tyre marks and sparks. Pictures from the game's own camera and from the side.
module.exports = async ({ page, log, wait, shot }) => {
  const N = process.env.NAME || 'kayma';
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(700);
  await page(`(() => { const e = __engine; e.settings.autoOptimize = false; const up = e.update.bind(e), draw = e.composer.render.bind(e.composer); let shots = 0, eye = null;
    e.update = () => {}; if (e.aimSpeedBlur) { const b = e.aimSpeedBlur.bind(e); e.aimSpeedBlur = () => (eye ? b(1e9) : b(1 / 60)); }
    e.composer.render = (dt) => { if (shots <= 0) return; if (eye) { e.camera.position.set(e.px + eye[0], e.pGround + eye[1], e.py + eye[2]); e.camera.lookAt(e.px + eye[3], e.pGround + 3, e.py + eye[4]); e.camera.updateMatrixWorld(); } draw(dt); shots--; };
    window.__left = () => shots; const free = () => { for (const t of e.traffic) t.y += 4000; for (const c of e.living) c.x += 5000; };
    window.__start = () => { eye = null; e.px = 40; e.py = 0; e.pz = e.pvz = 0; e.pAngle = 0; e.pvx = 120 / 3.6 * 5.9; e.pvy = 0; e.streamChunks(true); free(); };
    window.__go = (steps, inp) => { for (let i = 0; i < steps; i++) { e.input = { ...e.input, left: false, right: false, brake: false, handbrake: false, throttle: false, nitro: false, ...inp }; e.bust = 0; up(1 / 60); if (i % 20 === 0) free(); } return JSON.stringify({ hiz: Math.round(Math.hypot(e.pvx, e.pvy) / 5.9 * 3.6), x: Math.round(e.px), y: Math.round(e.py) }); };
    window.__look = (v) => { eye = v; shots = 2; };
    window.__spark = () => { const c = e.camera.position; for (let i = 0; i < 40; i++) e.fx.sprite('spark', e.px, e.py + 4, e.pGround + 4, (Math.random() - 0.5) * 160, (Math.random() - 0.5) * 160, 30 + Math.random() * 90, 1.6, 0.7, 0xffc060); }; })()`);
  const pic = async (name, eye) => { await page(`__look(${JSON.stringify(eye)})`); for (let k = 0; k < 150 && (await page('__left()')) > 0; k++) await wait(60); await wait(700); await shot(`${N}_${name}`); };
  await page('__start()');
  log('kayis', await page('__go(38, { throttle: true, left: true, handbrake: true })')); await pic('arka', null);
  log('kayis', await page('__go(40, { throttle: true, left: true })')); await pic('arka2', null); await pic('yan', [-46, 9, 46, 0, 0]); await pic('ust', [-70, 60, 40, -20, 0]);
  await page('__spark(); __go(7, { throttle: true, right: true })'); await pic('kivilcim', [-30, 8, 30, 0, 0]);
};
