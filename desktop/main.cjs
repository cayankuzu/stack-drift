// STACK DRIFT for Windows: the game runs from its own files in its own window, no browser and no internet needed.
const { app, BrowserWindow, protocol, net, shell, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.join(__dirname, '..', 'dist-app');
const windowed = process.argv.includes('--windowed');

app.setName('STACK DRIFT');
app.setPath('userData', path.join(app.getPath('appData'), 'MeMoDe', 'STACK DRIFT'));
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

let win = null;

function serve(request) {
  const rel = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '') || 'index.html';
  const file = path.normalize(path.join(ROOT, rel));
  if (!file.startsWith(ROOT + path.sep)) return new Response('', { status: 403 });
  return net.fetch(pathToFileURL(file).toString()).catch(() => new Response('', { status: 404 }));
}

// Shown at once, dark: Windows gives a hidden window so little of a busy processor that the page may never load
function open() {
  win = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 540,
    fullscreen: !windowed,
    backgroundColor: '#12060a',
    title: 'STACK DRIFT',
    icon: path.join(ROOT, 'icon-512.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false, devTools: !app.isPackaged },
  });
  win.webContents.on('before-input-event', (e, k) => {
    if (k.type !== 'keyDown') return;
    if (k.key === 'F11' || (k.alt && k.key === 'Enter')) {
      win.setFullScreen(!win.isFullScreen());
      e.preventDefault();
    }
    // Browser habits that would end a run by accident
    if (k.control && ['r', 'w', '+', '-', '0', '='].includes(k.key.toLowerCase())) e.preventDefault();
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('game://')) e.preventDefault();
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url);
    return url.startsWith('game://') ? { action: 'allow', overrideBrowserWindowOptions: { width: 900, height: 700, autoHideMenuBar: true, fullscreen: false } } : { action: 'deny' };
  });
  void win.loadURL('game://app/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    protocol.handle('game', serve);
    open();
  });
}
