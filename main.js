/* SCIENTA — приложение для компьютера: открывает сайт scienta.uz в собственном окне.
   Вся логика и данные на сервере, поэтому приложение обновляется вместе с сайтом.
   Если scienta.uz пока не отвечает (домен ещё не подключён) — открывается запасной адрес. */
'use strict';
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('path');

const SITES = [process.env.SCIENTA_URL || 'https://scienta.uz/', 'https://scienta-v4sp.onrender.com/'];
let site = 0;
const origin = () => new URL(SITES[site]).origin;
const ours = url => SITES.some(s => String(url || '').startsWith(new URL(s).origin));

const OFFLINE = () => 'data:text/html;charset=utf-8,' + encodeURIComponent(
  '<meta charset="utf-8"><title>SCIENTA — нет связи</title><body style="font-family:Segoe UI,-apple-system,sans-serif;background:#0b0b0c;color:#f1e7d0;display:grid;place-items:center;height:100vh;margin:0;text-align:center">' +
  '<div><h2>Нет связи с сервером</h2><p>Internet yoʻq · No connection</p><p>Проверьте интернет и повторите.</p>' +
  '<button onclick="location.href=\'' + SITES[0] + '\'" style="padding:10px 24px;border-radius:999px;border:0;background:#d8b46a;color:#1b1407;font-size:16px;cursor:pointer">Повторить</button></div></body>');

if (!app.requestSingleInstanceLock()) app.quit();

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1400, height: 880, minWidth: 900, minHeight: 600, backgroundColor: '#0b0b0c', title: 'SCIENTA',
    icon: path.join(__dirname, 'build', 'icon.png'), autoHideMenuBar: true,
    webPreferences: { partition: 'persist:scienta', contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  win.webContents.setUserAgent(win.webContents.getUserAgent() + ' SCIENTA-Desktop/1.0');
  // камера и микрофон (экзамены с наблюдением), полный экран — только для своего сайта
  const ses = win.webContents.session;
  const okPerm = p => ['media', 'fullscreen', 'clipboard-sanitized-write', 'notifications'].includes(p);
  ses.setPermissionRequestHandler((wc, p, cb, d) => cb(okPerm(p) && ours((d && d.requestingUrl) || wc.getURL())));
  ses.setPermissionCheckHandler((wc, p, o) => okPerm(p) && ours(o));
  win.loadURL(SITES[site]);
  win.webContents.on('did-fail-load', (e, code, desc, url, isMain) => {
    if (!isMain || code === -3) return;
    if (site < SITES.length - 1) { site++; win.loadURL(SITES[site]); } else win.loadURL(OFFLINE());
  });
  // свои окна (PDF договора, сертификат) — внутри приложения, чужие ссылки (Telegram, YouTube) — в браузере
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url === 'about:blank' || ours(url)) return { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, backgroundColor: '#0b0b0c' } };
    if (/^(https?|mailto|tg):/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (ours(url) || url.startsWith('data:')) return;
    e.preventDefault(); if (/^(https?|mailto|tg):/i.test(url)) shell.openExternal(url);
  });
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(() => {
  const mac = process.platform === 'darwin';
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    ...(mac ? [{ role: 'appMenu', label: 'SCIENTA' }, { role: 'editMenu', label: 'Правка' }] : []),
    { label: 'Вид', submenu: [{ role: 'reload', label: 'Обновить' }, { role: 'forceReload', label: 'Обновить полностью' }, { type: 'separator' },
      { label: 'Назад', accelerator: 'Alt+Left', click: () => win && win.webContents.navigationHistory.canGoBack() && win.webContents.navigationHistory.goBack() },
      { role: 'zoomIn', label: 'Увеличить' }, { role: 'zoomOut', label: 'Уменьшить' }, { role: 'resetZoom', label: 'Масштаб 100%' }, { type: 'separator' }, { role: 'togglefullscreen', label: 'Полный экран' }] }
  ]));
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
