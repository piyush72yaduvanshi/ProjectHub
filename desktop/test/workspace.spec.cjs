'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {_electron:electron}=require('playwright');
test('desktop signs into the isolated real ProjectHub workspace with tenant scope',{timeout:120000},async t=>{
  if(process.env.PROJECTHUB_CI_ACCEPTANCE!=='true'||!process.env.ACCEPTANCE_FIXTURE)throw Error('Isolated acceptance fixture required');
  const {admins}=JSON.parse(await fs.readFile(process.env.ACCEPTANCE_FIXTURE,'utf8'));
  const [owner,foreign]=admins;
  const origin='http://127.0.0.1:4173';
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'ph-workspace-'));t.after(()=>fs.rm(profile,{recursive:true,force:true}));
  const app=await electron.launch({args:[path.resolve(__dirname,'..')],env:{...process.env,PROJECTHUB_DESKTOP_TEST:'1',PROJECTHUB_DESKTOP_TEST_PROFILE:profile},chromiumSandbox:true,timeout:60000});
  try{
    const launcher=await app.firstWindow();
    await launcher.getByRole('heading',{name:'Connect your workspace'}).waitFor();
    await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1,checkboxChecked:false})});
    await launcher.locator('#origin').fill(origin);
    const next=app.waitForEvent('window',{timeout:30000});await launcher.locator('#submit').click();
    const page=await next;page.setDefaultTimeout(30000);
    // A window event precedes the initial app-managed loadURL. Wait for the
    // landing screen before initiating navigation to avoid racing that load.
    await page.waitForURL(origin+'/',{waitUntil:'load'});
    await page.locator('h1').first().waitFor();
    await page.goto(origin+'/workspace/my-work');
    await page.locator('#email').fill(owner.email);await page.locator('#password').fill(owner.password);
    await page.getByRole('button',{name:'Sign In',exact:true}).click();
    await page.getByRole('heading',{name:'My role workspace'}).waitFor();
    await page.getByRole('heading',{name:owner.projectName}).waitFor();
    assert.equal(await page.getByRole('heading',{name:foreign.projectName}).count(),0);
    await page.getByRole('link',{name:'Board & project assistant'}).click();
    await page.getByRole('heading',{name:owner.projectName}).waitFor();
    assert.equal(await page.evaluate(()=>typeof window.desktopSetup),'undefined');
    const token=await page.evaluate(()=>localStorage.getItem('projecthub_token'));
    assert.ok(token);
    const response=await page.request.get('http://127.0.0.1:5000/api/v1/tenant/workspaces/'+foreign.projectId,{headers:{Authorization:'Bearer '+token}});
    assert.ok([403,404].includes(response.status()),'foreign workspace must be denied');
  }finally{await app.close()}
});
