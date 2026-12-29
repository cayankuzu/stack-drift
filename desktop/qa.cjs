// Test driver: electron desktop/qa.cjs <scenario.cjs> <out dir> [width] [height] [--touch]
// The scenario is an async function (page, shot, log) that plays the real game in its own window and takes pictures.
const { app, BrowserWindow, protocol, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const [scenario, out, w = '1600', h = '900'] = args;
const touch = process.argv.includes('--touch');
const ROOT = path.join(__dirname, '..', process.env.DIST || 'dist-qa');
app.setPath('userData', path.join(app.getPath('temp'), `stackdrift-qa-${process.pid}`));
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
if (process.argv.includes('--free')) { app.commandLine.appendSwitch('disable-frame-rate-limit'); app.commandLine.appendSwitch('disable-gpu-vsync'); }
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
fs.mkdirSync(out, { recursive: true });
const log = (...a) => console.log('QA', ...a);
setTimeout(() => { log('ZAMAN DOLDU'); app.exit(2); }, (+process.env.T || 100) * 1000);
app.whenReady().then(async () => {
  protocol.handle('game', (r) => net.fetch(pathToFileURL(path.join(ROOT, decodeURIComponent(new URL(r.url).pathname) === '/' ? 'index.html' : decodeURIComponent(new URL(r.url).pathname))).toString()).catch(() => new Response('', { status: 404 })));
  const win = new BrowserWindow({ width: +w, height: +h, useContentSize: true, x: 0, y: 0, show: false, frame: false, skipTaskbar: true, focusable: false, webPreferences: { backgroundThrottling: false, contextIsolation: false } });
  win.webContents.audioMuted = true;
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || (e.level === 'warning' && !/Autofill|No target node found/.test(e.message))) log('KONSOL', e.level, e.message.slice(0, 400)); });
  win.webContents.on('render-process-gone', (_e, d) => { log('COKTU', d.reason); app.exit(3); });
  if (touch) { await win.loadURL('about:blank'); win.webContents.debugger.attach('1.3'); await win.webContents.debugger.sendCommand('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); }
  win.showInactive();
  // SET='{"qualityPreset":"low"}': settings as if the player had saved them; the menu undoes what is only told to the engine
  if (process.env.SET) { await win.loadURL('game://app/manifest.webmanifest'); await win.webContents.executeJavaScript(`localStorage.setItem('stack_drift_settings_v8', ${JSON.stringify(process.env.SET)})`); }
  await win.loadURL('game://app/index.html');
  const page = (code) => win.webContents.executeJavaScript(typeof code === 'function' ? `(${code})()` : code, true);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const shot = async (name) => { const i = await win.webContents.capturePage(); fs.writeFileSync(path.join(out, `${name}.jpg`), i.toJPEG(88)); log('resim', name); };
  const key = (type, keyCode) => win.webContents.sendInputEvent({ type, keyCode });
  try {
    for (let i = 0; i < 600 && !(await page('!!document.querySelector(".menu")')); i++) await wait(100);
    // The weather is chosen like a player does: the menu owns it and would undo a change made behind its back
    if (process.env.SKY) await page(`document.querySelectorAll('.skies button')[${['sunset', 'neon', 'rain', 'fog'].indexOf(process.env.SKY)}].click()`);
    await require(path.resolve(scenario))({ page, shot, log, wait, key, win });
    log('BITTI'); setTimeout(() => process.kill(process.pid, 'SIGKILL'), 1500); app.exit(0);   // a busy graphics driver can hold the exit for minutes
  } catch (e) { log('HATA', e.stack || e); app.exit(1); }
});
