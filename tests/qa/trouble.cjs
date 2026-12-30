// What the player sees when something breaks: a stream of errors, and a graphics card that lets go twice.
module.exports = async ({ page, shot, log, wait }) => {
  const text = () => page('document.querySelector(".trouble")?.innerText ?? "yok"');
  await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1500);
  await page('(() => { const e = __engine; let n = 0; const up = e.update.bind(e); e.update = (dt) => { if (n++ === 3) throw new Error("tek hata"); up(dt); }; })()');
  await wait(4000); log('tek hatadan sonra', await page('__engine.phase'), await text());
  await page('__engine.update = () => { throw new Error("deneme hatasi"); }; 0');
  for (let i = 0; i < 40 && (await text()) === 'yok'; i++) await wait(500);
  log('surekli hata', JSON.stringify(await text())); await shot('hata_ekrani');
  await page('sessionStorage.setItem("stack_drift_card_lost", String(Date.now())); document.querySelector(".trouble").remove(); 0');
  log('dugme', await page('localStorage.length'));
};
