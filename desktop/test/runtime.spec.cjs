'use strict';
const {test}=require('node:test');
const {randomUUID}=require('node:crypto');
const assert=require('node:assert/strict');
const http=require('node:http');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {_electron:electron}=require('playwright');
const {portalPartition}=require('../src/security.cjs');
async function serve(handler){
  const server=http.createServer(handler);
  await new Promise((resolve,reject)=>server.listen(0,'127.0.0.1',resolve).once('error',reject));
  return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>server.close(resolve))};
}
async function launch(profile){
  return electron.launch({args:[path.resolve(__dirname,'..')],env:{...process.env,PROJECTHUB_DESKTOP_TEST:'1',PROJECTHUB_DESKTOP_TEST_PROFILE:profile},chromiumSandbox:true,timeout:60000});
}
async function connect(app,launcher,origin){
  await launcher.locator('#origin').fill(origin);
  const next=app.waitForEvent('window',{timeout:30000});
  await launcher.locator('#submit').click();
  return next;
}
test('native window uses sandboxed portal, isolates navigation and clears local session',{timeout:150000},async t=>{
  let outsideRequests=0;
  const outside=await serve((_req,res)=>{outsideRequests++;res.end('<h1>Outside</h1>')});t.after(()=>outside.close());
  const inside=await serve((req,res)=>{
    if(req.url==='/redirect'){res.writeHead(302,{location:outside.origin});return res.end()}
    res.writeHead(200,{'content-type':'text/html'});
    res.end('<h1>ProjectHub test portal</h1><a id="next" href="/next">Next</a><a id="redirect" href="/redirect">Redirect</a><a id="outside" href="'+outside.origin+'">Outside</a>');
  });t.after(()=>inside.close());
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'ph-native-'));t.after(()=>fs.rm(profile,{recursive:true,force:true}));
  const app=await launch(profile);
  try{
    const launcher=await app.firstWindow();
    await launcher.getByRole('heading',{name:'Connect your workspace'}).waitFor();
    const {encryptPacket,decryptPacket}=await import('../src/offline-packet.mjs');
    const draft={version:1,origin:inside.origin,companyId:randomUUID(),actorId:randomUUID(),projectId:randomUUID(),createdAt:new Date().toISOString(),tasks:[{id:randomUUID(),title:'Native offline task',baseStatus:'TODO',desiredStatus:'TODO',updatedAt:new Date().toISOString()}]};
    const pass=randomUUID(),encrypted=await encryptPacket(draft,pass),savePath=path.join(profile,'test-work.phwork');
    await launcher.locator('#offline-file').setInputFiles({name:'test-work.phwork',mimeType:'application/octet-stream',buffer:Buffer.from(encrypted)});
    await launcher.locator('#offline-password').fill(pass);
    await launcher.locator('#offline-open').click();
    await launcher.getByText('Offline drafts opened. No network requests were made.').waitFor();
    await launcher.locator('#offline-tasks select').selectOption('IN_PROGRESS');
    await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file})},savePath);
    await launcher.locator('#offline-save').click();
    await launcher.getByText('Encrypted drafts saved. Import this file on your project board after reconnecting.').waitFor();
    const saved=await decryptPacket(await fs.readFile(savePath,'utf8'),pass);assert.equal(saved.tasks[0].desiredStatus,'IN_PROGRESS');
    await launcher.locator('#offline-close').click();
    assert.equal(await launcher.locator('#offline-tasks select').count(),0);

    await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:0,checkboxChecked:false})});
    await launcher.locator('#origin').fill(inside.origin);await launcher.locator('#submit').click();
    await launcher.getByText('Connection cancelled.',{exact:true}).waitFor();
    await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1,checkboxChecked:false})});
    const page=await connect(app,launcher,inside.origin);
    await page.getByRole('heading',{name:'ProjectHub test portal'}).waitFor();
    assert.equal(await page.evaluate(()=>typeof require),'undefined');
    assert.equal(await page.evaluate(()=>typeof window.desktopSetup),'undefined');
    const prefs=await app.evaluate(({BrowserWindow})=>{const p=BrowserWindow.getAllWindows()[0].webContents.getLastWebPreferences();return {sandbox:p.sandbox,contextIsolation:p.contextIsolation,nodeIntegration:p.nodeIntegration,preload:p.preload||null}});
    assert.deepEqual(prefs,{sandbox:true,contextIsolation:true,nodeIntegration:false,preload:null});
    await page.locator('#next').click();await page.waitForURL(inside.origin+'/next');
    // A cancelled Electron navigation has no load event; do not ask
    // Playwright to wait for one. Make the DOM click and verify the guard.
    await page.evaluate(()=>{document.getElementById('outside').click()});
    await new Promise(r=>setTimeout(r,300));
    assert.equal(new URL(page.url()).origin,inside.origin);assert.equal(outsideRequests,0);
    await page.evaluate(()=>{window.open('/popup')});
    await page.waitForURL(inside.origin+'/popup');
    assert.equal(app.windows().length,1);
    // Cross-origin redirects cannot show foreign content inside the app. A failed
    // navigation may return to the trusted launcher depending on Chromium.
    await page.evaluate(()=>{document.getElementById('redirect').click()});
    await new Promise(r=>setTimeout(r,500));
    assert.ok(app.windows().every(w=>!w.url().startsWith(outside.origin)));
    assert.equal(outsideRequests,0);
    let current=app.windows()[0];
    if(current.url().startsWith('projecthub-app:'))current=await connect(app,current,inside.origin);
    await current.getByRole('heading',{name:'ProjectHub test portal'}).waitFor();
    await current.evaluate(()=>localStorage.setItem('test-token','synthetic'));
    assert.equal(await current.evaluate(()=>localStorage.getItem('test-token')),'synthetic');
    const replacement=app.waitForEvent('window',{timeout:30000});
    await app.evaluate(({Menu})=>Menu.getApplicationMenu().items.find(x=>x.label==='ProjectHub'&&x.submenu?.items.some(i=>i.label==='Clear local session…')).submenu.items.find(i=>i.label==='Clear local session…').click());
    const cleared=await replacement;
    await cleared.getByText('Local session cleared. Enter your trusted server to reconnect.',{exact:true}).waitFor();
    const reconnected=await connect(app,cleared,inside.origin);
    await reconnected.getByRole('heading',{name:'ProjectHub test portal'}).waitFor();
    assert.equal(await reconnected.evaluate(()=>localStorage.getItem('test-token')),null);
    assert.equal((await app.evaluate(({session},p)=>session.fromPartition(p).cookies.get({}),portalPartition(outside.origin))).length,0);
  }finally{await app.close()}
});
