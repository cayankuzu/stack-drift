// The police helicopter and its light, seen from behind the car and from the yard between two houses.
module.exports = async ({ page, shot, log, wait }) => {
  await wait(500); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(900);
  const f = (n) => page(`new Promise((ok) => { let n = ${n}; const g = () => (n-- > 0 ? requestAnimationFrame(g) : ok(0)); g(); })`);
  await page(`(() => { const e = __engine; ${process.env.CAR ? `e.setCar(__cars[${process.env.CAR}]);` : ''} const up = e.update.bind(e); e.update = () => {}; window.__s = (n) => { for (let i = 0; i < n; i++) { e.hp = e.maxHp; e.bust = 0; e.input = { ...e.input, throttle: i % 90 < 50, left: i % 200 > 150 }; up(1 / 60); } }; e.crime(400, true); __s(420); })()`);
  for (let i = 0; i < 3; i++) { await page('__s(70); 0'); await f(4); await shot('heli_' + i); }
  log('heli', await page('Boolean(__engine.heli) + " yildiz " + __engine.wantedStars'));
  await page(`__engine.setCameraMode('cockpit'); __s(20); 0`); await f(5); await shot('heli_kokpit');
};
