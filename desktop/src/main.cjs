'use strict';
const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, session, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { normalizeOrigin, samePortal, safeExternal, allowedDownload, portalPartition, clipboardWriteOnly } = require('./security.cjs');
const { configFrom,fetchManifest,downloadVerified } = require('./updates.cjs');
const { readSettings, writeSettings, deleteSettings } = require('./settings.cjs');

const launcherURL = 'projecthub-app://launcher/index.html';
const testMode = !app.isPackaged && process.env.PROJECTHUB_DESKTOP_TEST === '1';
const options = { allowTestLoopback: testMode };
if (testMode && process.env.PROJECTHUB_DESKTOP_TEST_PROFILE && path.isAbsolute(process.env.PROJECTHUB_DESKTOP_TEST_PROFILE)) app.setPath('userData', process.env.PROJECTHUB_DESKTOP_TEST_PROFILE);
app.enableSandbox();
protocol.registerSchemesAsPrivileged([{ scheme: 'projecthub-app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

let launcher = null, portal = null, currentOrigin = null, statusMessage = '', busy = false, externalDialog = false, quitting = false;
const securedSessions = new Set();
const preferences = { sandbox: true, contextIsolation: true, nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false, spellcheck: false, devTools: testMode };
const userData = () => app.getPath('userData');
const active = w => w && !w.isDestroyed();
function destroyWindow(w) { if (active(w)) w.destroy(); }
function setTitle(w, title) {
  if (!active(w)) return;
  w.setTitle(title);
  w.on('page-title-updated', event => { event.preventDefault(); if (active(w)) w.setTitle(title); });
}
app.on('web-contents-created', (_event, contents) => {
  contents.on('will-attach-webview', event => event.preventDefault());
});
function restrictSession(ses, origin = null) {
  ses.setPermissionCheckHandler((wc, permission, requestOrigin) =>
    Boolean(origin && wc && active(portal) && wc === portal.webContents && clipboardWriteOnly(permission, requestOrigin, origin)));
  ses.setPermissionRequestHandler((wc, permission, callback, details) =>
    callback(Boolean(origin && wc && active(portal) && wc === portal.webContents && details.isMainFrame && clipboardWriteOnly(permission, details.requestingUrl, origin))));
  ses.setDevicePermissionHandler(() => false);
  ses.on('will-download', (event, item, contents) => {
    const trusted = origin && active(portal) && contents === portal.webContents &&
      samePortal(contents.getURL(), origin) && item.getURLChain().every(u => allowedDownload(u, origin)) && allowedDownload(item.getURL(), origin);
    if (!trusted) event.preventDefault();
    // Do not set an automatic output path or open the file: Chromium's normal save dialog is used.
  });
}
function portalSession(origin) {
  const partition = portalPartition(origin);
  const ses = session.fromPartition(partition);
  if (!securedSessions.has(partition)) { restrictSession(ses, origin); securedSessions.add(partition); }
  return ses;
}
async function clearPortalData(origin) {
  if (!origin) return;
  const ses = portalSession(origin);
  await ses.clearStorageData();
  await ses.clearCache();
  await ses.clearAuthCache();
}
function targetOf(event, arg) { return typeof arg === 'string' ? arg : typeof arg?.url === 'string' ? arg.url : event.url; }
function protectNavigation(contents, allows) {
  const guard = (event, details) => { if (!allows(targetOf(event, details))) event.preventDefault(); };
  contents.on('will-navigate', guard);
  contents.on('will-frame-navigate', guard);
  contents.on('will-redirect', guard);
}
async function askExternal(window, url) {
  const href = safeExternal(url);
  if (!href || externalDialog || !active(window) || window !== portal) return;
  externalDialog = true;
  try {
    const result = await dialog.showMessageBox(window, { type: 'question', title: 'Open external website?', message: 'Open this website in your default browser?', detail: new URL(href).origin + '\nThis leaves ProjectHub. Verify the destination before continuing.', buttons: ['Cancel', 'Open browser'], defaultId: 0, cancelId: 0, noLink: true });
    if (result.response === 1 && active(window) && window === portal) await shell.openExternal(href);
  } catch { /* do not log sensitive URLs */ } finally { externalDialog = false; }
}
function openRoute(route) {
  if (active(portal) && currentOrigin) portal.loadURL(new URL(route, currentOrigin).href).catch(() => {});
}
let updateBusy=false;
async function checkForUpdate(manual=false){
 if(updateBusy||quitting)return;
 updateBusy=true;
 try{
  const cfg=configFrom(await fs.readFile(path.join(__dirname,'update-channel.json'),'utf8'));
  if(!cfg){if(manual)await dialog.showMessageBox({message:'Signed update channel is not configured for this build.'});return}
  const update=await fetchManifest(cfg,{currentVersion:app.getVersion(),platform:process.platform,arch:process.arch});
  if(!update){if(manual)await dialog.showMessageBox({message:'No newer signed update is available for this platform.'});return}
  if(quitting)return;
  const consent=await dialog.showMessageBox({type:'question',message:'Verified release '+update.version+' is available',detail:'Download the signed artifact for manual installation? Use only the official OS-signed installer.',buttons:['Later','Download verified update'],defaultId:0,cancelId:0,noLink:true});
  if(consent.response!==1||quitting)return;
  const file=await downloadVerified(update.artifact,cfg,userData());
  const result=await dialog.showMessageBox({type:'info',message:'Update downloaded and integrity verified',detail:'Install only after confirming your operating system trusts the publisher. ProjectHub will not execute the downloaded installer.',buttons:['Close','Show downloaded file'],defaultId:0,cancelId:0});
  if(result.response===1)shell.showItemInFolder(file);
 }catch{if(manual&&!quitting)await dialog.showMessageBox({type:'warning',message:'Update check failed. No unverified update was installed.'})}
 finally{updateBusy=false}
}
function buildMenu() {
  const isMac = process.platform === 'darwin';
  const menu = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { label: 'ProjectHub', submenu: [
      { label: 'Home', click: () => openRoute('/') },
      { label: 'Team sign in', click: () => openRoute('/login') },
      { label: 'Platform admin', click: () => openRoute('/admin/login') },
      { label: 'Customer portal', click: () => openRoute('/customer') },
      { type: 'separator' },
      { label: 'Check for signed update…', click: () => { void checkForUpdate(true); } },
      { label: 'Offline task work…', click: () => { if (!busy) void showLauncher(); } },
      { label: 'Change server…', click: () => { if (!busy) void showLauncher(); } },
      { label: 'Clear local session…', click: () => { void confirmClear(); } },
      { type: 'separator' }, { role: isMac ? 'close' : 'quit' }
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'forceReload' }, { type: 'separator' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'resetZoom' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' }
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(menu));
}
const localFiles = new Map([
  ['/index.html', ['launcher.html', 'text/html; charset=utf-8']],
  ['/launcher.css', ['launcher.css', 'text/css; charset=utf-8']],
  ['/launcher.js', ['launcher.js', 'text/javascript; charset=utf-8']],
  ['/offline-packet.mjs', ['offline-packet.mjs', 'text/javascript; charset=utf-8']],
  ['/offline-editor.mjs', ['offline-editor.mjs', 'text/javascript; charset=utf-8']]
]);
function registerLauncherProtocol(ses) {
  ses.protocol.handle('projecthub-app', async request => {
    const url = new URL(request.url);
    const asset = url.hostname === 'launcher' && !url.username && !url.password && !url.port && !url.search && !url.hash && localFiles.get(url.pathname);
    if (!asset || request.method !== 'GET') return new Response('Not found', { status: 404 });
    const [name, type] = asset;
    return new Response(await fs.readFile(path.join(__dirname, name)), { headers: {
      'Content-Type': type, 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      'Cache-Control': 'no-store'
    } });
  });
}
let launcherSession;
async function showLauncher(message = '') {
  if (quitting) return;
  statusMessage = message;
  if (active(launcher)) { launcher.focus(); return; }
  const oldPortal = portal;
  portal = null;
  if (!launcherSession) {
    launcherSession = session.fromPartition('projecthub-launcher');
    restrictSession(launcherSession);
    registerLauncherProtocol(launcherSession);
  }
  const w = launcher = new BrowserWindow({ width: 740, height: 560, minWidth: 490, minHeight: 470, backgroundColor: '#111b2b', title: 'ProjectHub — Connect', webPreferences: { ...preferences, session: launcherSession, preload: path.join(__dirname, 'preload.cjs') } });
  setTitle(w, 'ProjectHub — Connect');
  protectNavigation(w.webContents, url => url === launcherURL);
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.on('closed', () => { if (launcher === w) launcher = null; });
  // Create the replacement first so closing the old window cannot quit the app.
  destroyWindow(oldPortal);
  await w.loadURL(launcherURL).catch(() => {});
}
async function showPortal(origin) {
  if (quitting) return;
  const oldLauncher = launcher;
  const oldPortal = portal;
  launcher = null;
  const w = portal = new BrowserWindow({ width: 1440, height: 920, minWidth: 900, minHeight: 600, backgroundColor: '#0f172a', title: 'ProjectHub — ' + new URL(origin).host, webPreferences: { ...preferences, session: portalSession(origin) } });
  setTitle(w, 'ProjectHub — ' + new URL(origin).host);
  protectNavigation(w.webContents, url => samePortal(url, origin));
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (samePortal(url, origin)) setImmediate(() => { if (active(w) && w === portal) w.loadURL(url).catch(() => {}); });
    else setImmediate(() => { void askExternal(w, url); });
    return { action: 'deny' };
  });
  w.webContents.on('did-fail-load', (_event, code, _description, _url, mainFrame) => {
    if (mainFrame && code !== -3 && w === portal && !quitting) void showLauncher('Could not connect securely. Check your network, server address, and TLS certificate, then try again.');
  });
  w.webContents.on('render-process-gone', () => {
    if (w === portal && !quitting) void showLauncher('The workspace closed unexpectedly. Reconnect to try again.');
  });
  w.on('closed', () => { if (portal === w) portal = null; });
  destroyWindow(oldPortal); destroyWindow(oldLauncher);
  await w.loadURL(origin + '/').catch(() => {
    if (portal === w && !quitting) void showLauncher('Could not connect securely. Check your network and server address.');
  });
}
function assertLauncher(event) {
  if (!active(launcher) || event.sender !== launcher.webContents || event.senderFrame !== launcher.webContents.mainFrame || event.senderFrame.url !== launcherURL) throw Error('Unauthorized desktop request.');
}
ipcMain.handle('desktop:settings', event => {
  assertLauncher(event);
  return { origin: currentOrigin || '', message: statusMessage, testMode };
});
ipcMain.handle('desktop:save-packet',async (event,data)=>{
 assertLauncher(event);
 if(busy||typeof data!=='string'||Buffer.byteLength(data)>131072)return {ok:false,message:'Invalid or oversized encrypted packet.'};
 try{
  const envelope=JSON.parse(data);
  if(!envelope||Object.keys(envelope).sort().join(',')!=='ciphertext,format,iv,salt'||envelope.format!=='projecthub-offline-v1'||![envelope.ciphertext,envelope.iv,envelope.salt].every(v=>typeof v==='string'&&/^[A-Za-z0-9+/]+={0,2}$/.test(v)))return {ok:false,message:'Only encrypted packets can be saved.'};
  busy=true;
  const file=await dialog.showSaveDialog(launcher,{title:'Save encrypted work packet',defaultPath:'projecthub-work.phwork',filters:[{name:'Encrypted ProjectHub work',extensions:['phwork']}]});
  if(file.canceled||!file.filePath)return {ok:false,message:'Save cancelled.'};
  // Exclusive creation prevents accidentally replacing another offline draft.
  await fs.writeFile(file.filePath,data,{mode:0o600,flag:'wx'});
  return {ok:true};
 }catch{return {ok:false,message:'Could not save packet. Choose a new filename.'}}finally{busy=false}
});
ipcMain.handle('desktop:connect', async (event, address) => {
  assertLauncher(event);
  if (busy) return { ok: false, message: 'A connection is already in progress.' };
  busy = true;
  try {
    const origin = normalizeOrigin(address, options);
    const change = currentOrigin !== origin;
    if (change) {
      const answer = await dialog.showMessageBox(launcher, { type: 'question', title: 'Trust this ProjectHub server?', message: 'Connect to ' + origin + '?', detail: 'Use only your organization’s verified ProjectHub address. Sign-in information is sent to that server. Changing servers clears the previous server’s local session.', buttons: ['Cancel', 'Connect'], defaultId: 0, cancelId: 0, noLink: true });
      if (answer.response !== 1) return { ok: false, message: 'Connection cancelled.' };
      await clearPortalData(currentOrigin);
      await writeSettings(userData(), origin, options);
      currentOrigin = origin;
    }
    // Reply before replacing the launcher window.
    setImmediate(() => { void showPortal(origin); });
    return { ok: true };
  } catch (e) {
    return { ok: false, message: e.message || 'Connection failed.' };
  } finally { busy = false; }
});
async function confirmClear() {
  if (busy || !currentOrigin) return;
  busy = true;
  try {
    const parent = active(portal) ? portal : launcher;
    if (!active(parent)) return;
    const answer = await dialog.showMessageBox(parent, { type: 'warning', title: 'Clear local session?', message: 'Remove ProjectHub data from this device?', detail: 'This clears local cookies, stored tokens and cached data. It does not revoke remote sessions; use the portal’s sign-out or session-management page for revocation.', buttons: ['Cancel', 'Clear local data'], defaultId: 0, cancelId: 0, noLink: true });
    if (answer.response !== 1) return;
    const origin = currentOrigin;
    await showLauncher('Clearing local session…');
    await clearPortalData(origin);
    await deleteSettings(userData());
    currentOrigin = null;
    statusMessage = 'Local session cleared. Enter your trusted server to reconnect.';
    if (active(launcher)) await launcher.loadURL(launcherURL);
  } catch {
    statusMessage = 'Local session could not be cleared. Try again before using a shared device.';
    if (active(launcher)) await launcher.loadURL(launcherURL).catch(() => {});
  } finally { busy = false; }
}
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
app.on('activate', () => {
  if (!active(portal) && !active(launcher)) void (currentOrigin ? showPortal(currentOrigin) : showLauncher());
});
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { const w = active(portal) ? portal : launcher; if (active(w)) { if (w.isMinimized()) w.restore(); w.focus(); } });
  app.whenReady().then(async () => {
    buildMenu();
    try { const settings = await readSettings(userData(), options); currentOrigin = settings?.origin || null; }
    catch (error) { statusMessage = error.message; }
    if (currentOrigin) await showPortal(currentOrigin); else await showLauncher(statusMessage);
    if(app.isPackaged)setTimeout(()=>void checkForUpdate(),10000).unref();
  }).catch(() => app.quit());
}
