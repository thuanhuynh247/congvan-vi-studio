// electron/main.mjs — Công Văn VI Studio Desktop Shell
// Kiến trúc giống pdf-layout-vi: main process spawn 1 server Node local
// (ELECTRON_RUN_AS_NODE=1), rồi load UI qua http://127.0.0.1:PORT.
import { app, BrowserWindow, shell, dialog, Menu, ipcMain, Notification } from 'electron';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mainWindow = null;
let serverProc = null;

function resolvePaths() {
  if (app.isPackaged) {
    // asar: false => code nằm ở resources/app/** (electron-builder convention).
    // UI tĩnh + vendor (tessdata/wasm) nằm ở resources/ui và resources/vendor
    // (extraResources), tách khỏi resources/app để tránh đụng tên.
    return {
      serverEntry: path.join(process.resourcesPath, 'app', 'server', 'index.mjs'),
      uiDir: path.join(process.resourcesPath, 'ui'),
      dataDir: path.join(app.getPath('userData'), 'data'),
      iconPath: path.join(process.resourcesPath, 'ui', 'icon.png'),
    };
  }
  const desktopRoot = path.resolve(__dirname, '..');
  return {
    serverEntry: path.join(desktopRoot, 'server', 'index.mjs'),
    uiDir: path.join(desktopRoot, 'app'),
    dataDir: path.join(desktopRoot, 'data'),
    iconPath: path.join(desktopRoot, 'build', 'icon.png'),
  };
}

function readEdition() {
  const file = app.isPackaged
    ? path.join(process.resourcesPath, 'edition.json')
    : path.resolve(__dirname, '..', 'editions', `${(process.env.CONGVAN_EDITION || 'standard').replace(/[^a-z-]/g, '')}.json`);
  try {
    const e = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { file, name: String(e.name || 'Công Văn VI Studio') };
  } catch {
    return { file: '', name: 'Công Văn VI Studio' };
  }
}

const EDITION = readEdition();

function startEmbeddedServer() {
  return new Promise((resolve, reject) => {
    const { serverEntry, uiDir, dataDir } = resolvePaths();
    const env = {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      PORT: process.env.PORT || '47124',
      HOST: '127.0.0.1',
      CONGVAN_DESKTOP_UI_DIR: uiDir,
      CONGVAN_DATA_DIR: dataDir,
    };

    const child = spawn(process.execPath, [serverEntry], {
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    serverProc = child;

    let buf = '';
    let settled = false;
    const timeout = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Local bridge server timed out while starting.'));
      }
    }, 15000);

    child.stdout.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      const m = /CONGVAN_VI_LISTENING=(http:\/\/[^\s]+)/.exec(buf);
      if (m && !settled) {
        settled = true;
        clearTimeout(timeout);
        resolve(m[1]);
      }
    });

    child.stderr.on('data', (chunk) => {
      const msg = chunk.toString('utf8');
      if (/EADDRINUSE/i.test(msg) && !settled) {
        settled = true;
        clearTimeout(timeout);
        const fallback = spawn(process.execPath, [serverEntry], {
          env: { ...env, PORT: '0' },
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        serverProc = fallback;
        let fbuf = '';
        fallback.stdout.on('data', (c) => {
          fbuf += c.toString('utf8');
          const fm = /CONGVAN_VI_LISTENING=(http:\/\/[^\s]+)/.exec(fbuf);
          if (fm) resolve(fm[1]);
        });
        fallback.on('error', reject);
      }
    });

    child.on('error', (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(err);
      }
    });
  });
}

function registerIpc() {
  ipcMain.handle('shell:openExternal', async (_ev, url) => {
    if (url && /^https?:\/\//i.test(String(url))) await shell.openExternal(String(url));
    return true;
  });

  ipcMain.handle('app:notify', (_ev, title, body) => {
    try {
      if (Notification && Notification.isSupported()) {
        new Notification({ title: String(title || EDITION.name), body: String(body || ''), silent: false }).show();
        return true;
      }
    } catch { /* ignore */ }
    return false;
  });
}

function createWindow(baseUrl) {
  const { iconPath } = resolvePaths();
  const isWin = process.platform === 'win32';
  const winOpts = {
    width: 1280,
    height: 840,
    minWidth: 980,
    minHeight: 640,
    title: EDITION.name,
    autoHideMenuBar: true,
    backgroundColor: '#0c1117',
    ...(isWin
      ? { titleBarStyle: 'hidden', titleBarOverlay: { color: '#0c1117', symbolColor: '#cbd5e1', height: 44 } }
      : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  };
  if (fs.existsSync(iconPath)) winOpts.icon = iconPath;

  mainWindow = new BrowserWindow(winOpts);
  Menu.setApplicationMenu(null);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!url.startsWith(baseUrl)) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWindow.loadURL(`${baseUrl}/`);
  mainWindow.on('closed', () => { mainWindow = null; });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    try {
      registerIpc();
      const url = await startEmbeddedServer();
      createWindow(url);
    } catch (err) {
      dialog.showErrorBox('Công Văn VI Studio — Lỗi', err?.message || String(err));
      app.quit();
    }
  });

  app.on('before-quit', () => {
    if (serverProc && !serverProc.killed) {
      try { serverProc.kill(); } catch { /* ignore */ }
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
