// Cars of the garage in the street and from the driver's seat. CARS=5,11,12 (index in the car list)
module.exports = async ({ page, shot, log, wait }) => {
  await wait(800); await page('[...document.querySelectorAll("button.play")][0].click()'); await wait(1500);
  await page('__engine.policeSpawnTimer=9999; __engine.maxHp=9999; __engine.hp=9999');
  const cam = () => page('window.dispatchEvent(new KeyboardEvent("keydown",{key:"c",code:"KeyC"}))');
  for (const i of (process.env.CARS || '0,5,11,12').split(',')) {
    await page(`__engine.setCar(__cars[${i}])`); await wait(1500); await shot(`arac_${i}_takip`);
    if (i === '0' || i === '12') { await cam(); await wait(900); await shot(`arac_${i}_kokpit`); log('kamera', await page('__engine.settings.cameraMode')); await cam(); await wait(700); await shot(`arac_${i}_kus`); await cam(); await wait(400); }
    log(i, await page(`__cars[${i}].id+" "+__engine.settings.cameraMode`));
  }
};
