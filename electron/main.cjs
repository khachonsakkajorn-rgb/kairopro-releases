const { app, BrowserWindow, Menu, ipcMain, shell, session, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');

let autoUpdater = null;
try {
  ({ autoUpdater } = require('electron-updater'));
} catch {
  autoUpdater = null;
}

const DEFAULT_RELEASE_FEED_URL =
  'https://github.com/khachonsakkajorn-rgb/kairopro-releases/releases/latest/download';

let mainWindow = null;
let staticServer = null;
let configuredFeedUrl = DEFAULT_RELEASE_FEED_URL;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.wasm': 'application/wasm',
};

function getUpdaterConfigPath() {
  return path.join(app.getPath('userData'), 'kairopro-updater.json');
}

function loadSavedFeedUrl() {
  try {
    const raw = fs.readFileSync(getUpdaterConfigPath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed?.feedUrl && /^https?:\/\//i.test(parsed.feedUrl)) {
      configuredFeedUrl = String(parsed.feedUrl).trim().replace(/\/+$/, '');
    }
  } catch {
    configuredFeedUrl = DEFAULT_RELEASE_FEED_URL;
  }
}

function saveFeedUrl(url) {
  try {
    fs.writeFileSync(
      getUpdaterConfigPath(),
      JSON.stringify({ feedUrl: url, updatedAt: new Date().toISOString() }, null, 2),
      'utf8'
    );
  } catch {
    // ignore
  }
}

function sendUpdateStatus(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('kairo:updateStatus', payload);
  }
}

/**
 * Serves the built Vite `dist/` bundle over localhost so IndexedDB, localStorage,
 * Tesseract WASM OCR, and SPA routing work identically to web without `file://` issues.
 */
function startStaticDistServer(distDir) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const reqUrl = (req.url || '/').split('?')[0];
      let relPath = decodeURIComponent(reqUrl);
      if (relPath === '/' || relPath === '') relPath = '/index.html';

      let filePath = path.join(distDir, relPath);
      if (
        !filePath.startsWith(distDir) ||
        !fs.existsSync(filePath) ||
        fs.statSync(filePath).isDirectory()
      ) {
        filePath = path.join(distDir, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control':
          ext === '.html' || ext === '.json' ? 'no-cache' : 'public, max-age=31536000',
      });
      fs.createReadStream(filePath).pipe(res);
    });

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

/**
 * Enable direct real-time market data, news, dividends, and company profile fetches
 * inside the standalone Desktop App without needing any external proxy server.
 */
function configureMarketCorsBypass() {
  const allowedHosts = [
    'scanner.tradingview.com',
    's3-symbol-logo.tradingview.com',
    'news-headlines.tradingview.com',
    'query1.finance.yahoo.com',
    'query2.finance.yahoo.com',
    'api.nasdaq.com',
    'www.bing.com',
    'bing.com',
    'news.google.com',
    'translate.googleapis.com',
    'en.wikipedia.org',
    'th.wikipedia.org',
    'assets.parqet.com',
    'github.com',
    'objects.githubusercontent.com',
    'raw.githubusercontent.com',
  ];

  session.defaultSession.webRequest.onBeforeSendHeaders((details, callback) => {
    try {
      const host = new URL(details.url).hostname;
      if (allowedHosts.some((h) => host === h || host.endsWith('.' + h))) {
        details.requestHeaders['User-Agent'] =
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
        delete details.requestHeaders['Origin'];
        delete details.requestHeaders['Referer'];
      }
    } catch {
      // ignore invalid url
    }
    callback({ requestHeaders: details.requestHeaders });
  });

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    try {
      const host = new URL(details.url).hostname;
      if (allowedHosts.some((h) => host === h || host.endsWith('.' + h))) {
        const headers = Object.assign({}, details.responseHeaders);
        delete headers['access-control-allow-origin'];
        delete headers['Access-Control-Allow-Origin'];
        delete headers['access-control-allow-headers'];
        delete headers['Access-Control-Allow-Headers'];
        headers['Access-Control-Allow-Origin'] = ['*'];
        headers['Access-Control-Allow-Headers'] = ['*'];
        headers['Access-Control-Allow-Methods'] = ['GET, POST, OPTIONS'];
        callback({ responseHeaders: headers });
        return;
      }
    } catch {
      // ignore
    }
    callback({ responseHeaders: details.responseHeaders });
  });
}

function setupAutoUpdater() {
  if (!autoUpdater) return;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  if (configuredFeedUrl && configuredFeedUrl !== DEFAULT_RELEASE_FEED_URL) {
    try {
      autoUpdater.setFeedURL({ provider: 'generic', url: configuredFeedUrl });
    } catch {
      // ignore invalid custom URL
    }
  }

  autoUpdater.on('checking-for-update', () => {
    sendUpdateStatus({ state: 'checking', message: 'กำลังตรวจสอบเวอร์ชันล่าสุด...' });
  });

  autoUpdater.on('update-available', (info) => {
    const notes = Array.isArray(info?.releaseNotes)
      ? info.releaseNotes.map((n) => String(n?.note || n))
      : typeof info?.releaseNotes === 'string'
      ? info.releaseNotes.split('\n').filter(Boolean)
      : [];
    sendUpdateStatus({
      state: 'available',
      version: info?.version,
      releaseNotes: notes,
      message: `พบ KairoPro เวอร์ชันใหม่ v${info?.version}`,
    });
  });

  autoUpdater.on('update-not-available', (info) => {
    sendUpdateStatus({
      state: 'not-available',
      version: info?.version || app.getVersion(),
      message: 'คุณกำลังใช้งาน KairoPro เวอร์ชันล่าสุดแล้ว',
    });
  });

  autoUpdater.on('download-progress', (progress) => {
    sendUpdateStatus({
      state: 'downloading',
      percent: Math.round(progress.percent || 0),
      bytesPerSecond: progress.bytesPerSecond,
      transferred: progress.transferred,
      total: progress.total,
      message: `กำลังดาวน์โหลดอัปเดต ${Math.round(progress.percent || 0)}%`,
    });
  });

  autoUpdater.on('update-downloaded', (info) => {
    sendUpdateStatus({
      state: 'downloaded',
      version: info?.version,
      percent: 100,
      message: `ดาวน์โหลด v${info?.version} เสร็จสิ้น พร้อมติดตั้งและรีสตาร์ต`,
    });
  });

  autoUpdater.on('error', (err) => {
    sendUpdateStatus({
      state: 'error',
      message: err?.message || 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์อัปเดตได้',
    });
  });
}

function buildNativeMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac
      ? [
          {
            label: 'KairoPro',
            submenu: [
              {
                label: 'เกี่ยวกับ KairoPro',
                click: () => {
                  dialog.showMessageBox(mainWindow, {
                    type: 'info',
                    title: 'เกี่ยวกับ KairoPro',
                    message: `KairoPro v${app.getVersion()}`,
                    detail:
                      'Real-Time Multi-Market & AI Wealth Terminal\nลิขสิทธิ์โดย Mr.KAJORN (© Mr.KAJORN)\nรองรับหุ้นสหรัฐฯ หุ้นไทย ทองคำ แร่ธาตุ โภคภัณฑ์ คริปโต 24/7 และฟอเร็กซ์แบบเรียลไทม์',
                  });
                },
              },
              {
                label: 'ตรวจสอบอัปเดตซอฟต์แวร์...',
                click: () => {
                  if (autoUpdater && app.isPackaged) {
                    autoUpdater.checkForUpdates().catch(() => {});
                  }
                },
              },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit', label: 'ออกจาก KairoPro' },
            ],
          },
        ]
      : []),
    {
      label: 'แก้ไข',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
      ],
    },
    {
      label: 'มุมมอง',
      submenu: [
        { role: 'reload', label: 'รีเฟรชหน้าจอ' },
        { role: 'forceReload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'หน้าต่าง',
      submenu: [{ role: 'minimize' }, { role: 'zoom' }, { role: 'close' }],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 960,
    minHeight: 680,
    show: false,
    title: 'KairoPro — Real-Time Market & AI Wealth Terminal © Mr.KAJORN',
    backgroundColor: '#F6F8FB',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  const devUrl = process.env.KAIRO_DEV_URL;
  if (devUrl) {
    await mainWindow.loadURL(devUrl);
  } else {
    const distDir = path.join(__dirname, '..', 'dist');
    const started = await startStaticDistServer(distDir);
    staticServer = started.server;
    await mainWindow.loadURL(started.url);
  }
}

ipcMain.handle('kairo:getVersion', () => ({
  version: app.getVersion(),
  platform: process.platform,
  isPackaged: app.isPackaged,
  feedUrl: configuredFeedUrl,
}));

ipcMain.handle('kairo:setFeedUrl', (_event, url) => {
  const clean = String(url || '').trim().replace(/\/+$/, '');
  configuredFeedUrl = clean || DEFAULT_RELEASE_FEED_URL;
  saveFeedUrl(configuredFeedUrl);
  if (autoUpdater && configuredFeedUrl) {
    try {
      autoUpdater.setFeedURL({ provider: 'generic', url: configuredFeedUrl });
      return { ok: true, message: 'บันทึกช่องทางอัปเดตเรียบร้อยแล้ว' };
    } catch (err) {
      return { ok: false, message: err?.message || 'URL ไม่ถูกต้อง' };
    }
  }
  return { ok: true };
});

ipcMain.handle('kairo:checkUpdate', async (_event, customFeedUrl) => {
  if (!autoUpdater) {
    return { ok: false, message: 'ยังไม่ได้ติดตั้ง electron-updater ในชุดบิลด์นี้' };
  }
  if (!app.isPackaged) {
    sendUpdateStatus({
      state: 'not-available',
      version: app.getVersion(),
      message:
        'โหมดพัฒนา (Dev) — ระบบ Auto-Update จะทำงานเต็มรูปแบบเมื่อเปิดใช้งานผ่านตัวติดตั้ง .dmg / .exe',
    });
    return { ok: true, message: 'dev-mode' };
  }
  try {
    const target = String(customFeedUrl || configuredFeedUrl || '').trim().replace(/\/+$/, '');
    if (target) {
      configuredFeedUrl = target;
      saveFeedUrl(target);
      autoUpdater.setFeedURL({ provider: 'generic', url: target });
    }
    await autoUpdater.checkForUpdates();
    return { ok: true };
  } catch (err) {
    const msg = err?.message || 'ตรวจสอบอัปเดตไม่สำเร็จ';
    sendUpdateStatus({ state: 'error', message: msg });
    return { ok: false, message: msg };
  }
});

ipcMain.handle('kairo:downloadUpdate', async () => {
  if (!autoUpdater || !app.isPackaged) {
    return { ok: false, message: 'พร้อมใช้งานในเวอร์ชันติดตั้ง (.dmg / .exe)' };
  }
  try {
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (err) {
    return { ok: false, message: err?.message || 'ดาวน์โหลดไม่สำเร็จ' };
  }
});

ipcMain.handle('kairo:installUpdate', () => {
  if (autoUpdater && app.isPackaged) {
    autoUpdater.quitAndInstall(false, true);
  }
});

ipcMain.handle('kairo:openExternal', (_event, url) => {
  if (url && /^https?:\/\//i.test(url)) {
    return shell.openExternal(url);
  }
});

app.whenReady().then(async () => {
  app.setName('KairoPro');
  loadSavedFeedUrl();
  buildNativeMenu();
  configureMarketCorsBypass();
  setupAutoUpdater();
  await createWindow();

  // Quietly check for updates 6 seconds after packaged desktop launch
  if (app.isPackaged && autoUpdater) {
    setTimeout(() => {
      autoUpdater.checkForUpdates().catch(() => {});
    }, 6000);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (staticServer) {
    try {
      staticServer.close();
    } catch {
      // ignore
    }
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
