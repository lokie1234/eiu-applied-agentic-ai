const expectedSlides=JSON.parse(require('node:fs').readFileSync('course-content/ai-for-managers/reuploaded/build.json','utf8')).slideCount;
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
const code=fs.readFileSync('course-content/ai-for-managers/reuploaded/section1.js','utf8');
const parts=['Frontend','Business Logic','Database','Integrations'];
const out=path.resolve('.tmp/manager-architecture-qa');fs.mkdirSync(out,{recursive:true});
async function fit(frame){
 const errors=await frame.evaluate(()=>{
  const root=document.querySelector('[data-manager-architecture]'),canvas=root.getBoundingClientRect(),errors=[];
  for(const dialog of root.querySelectorAll('[role=dialog]')){
   const b=dialog.getBoundingClientRect();if(b.left<canvas.left-1||b.top<canvas.top-1||b.right>canvas.right+1||b.bottom>canvas.bottom+1)errors.push('dialog leaves canvas');
   for(const node of dialog.querySelectorAll('h2,h3,button,p,label,table')){const r=node.getBoundingClientRect();if(r.width&&r.height&&(r.left<canvas.left-1||r.right>canvas.right+1||r.top<canvas.top-1||r.bottom>canvas.bottom+1))errors.push('content leaves canvas: '+node.textContent.slice(0,50));}
   if(dialog.scrollWidth>dialog.clientWidth+1||dialog.scrollHeight>dialog.clientHeight+1)errors.push('dialog content clips or scrolls');
  }
  const example=root.querySelector('[data-architecture-example]');if(example){const title=example.querySelector(':scope>header h2'),range=document.createRange();range.selectNodeContents(title);if(range.getClientRects().length!==1||parseFloat(getComputedStyle(title).fontSize)<30)errors.push('example title not large on one line');}
  return errors;
 });assert.deepEqual(errors,[]);
}
async function main(){
 const browser=await chromium.launch(browserOptions());
 try{
  for(const[width,height]of [[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of [undefined,'']){
   const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[],requests=[];
   page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
   const {frame,show,total}=await createOfflinePlayer(page,code,template);assert.equal(total,expectedSlides);await show(7);
   if(width===1920){await page.evaluate(()=>{const button=document.createElement('button');button.textContent='Fullscreen QA';button.style='position:fixed;top:0;right:0;z-index:999';button.onclick=()=>{void document.documentElement.requestFullscreen();button.remove();};document.body.appendChild(button);});await page.getByRole('button',{name:'Fullscreen QA',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);}
   await frame.locator('[data-manager-architecture]').waitFor();assert.equal(await frame.locator('[data-architecture-base] h1').innerText(),'Một phần mềm gồm những gì?');
   const launch=frame.locator('[data-example-trigger]');assert.equal(await launch.innerText(),'↗\nVí dụ minh họa');
   if(width===960&&template===undefined)await page.screenshot({path:path.join(out,'architecture.png')});
   await launch.click();const example=frame.locator('[data-architecture-example]');await example.waitFor();
   assert.equal(await example.locator(':scope>header h2').innerText(),'Phần mềm quản lý xin nghỉ phép');
   assert.deepEqual(await example.locator(':scope>div>div:first-child h2').allTextContents(),parts);await fit(frame);
   if(width===960&&template===undefined)await page.screenshot({path:path.join(out,'example.png')});
   await frame.getByRole('button',{name:'Đóng ví dụ minh họa'}).press('Shift+Tab');assert.equal(await example.getByRole('button',{name:/Integrations/}).evaluate(el=>document.activeElement===el),true);
   for(const part of parts){
    const trigger=example.getByRole('button',{name:new RegExp(part)});await trigger.click();const nested=example.locator('[role=dialog]');await nested.waitFor();
    assert.equal(await nested.getByRole('heading',{level:2}).innerText(),part);await frame.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0));await fit(frame);
    if(width===960&&template===undefined)await page.screenshot({path:path.join(out,part.replace(/ /g,'-')+'.png')});
    await nested.getByRole('button',{name:/Close/}).press('Escape');await nested.waitFor({state:'detached'});assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);assert.equal(await example.count(),1);
   }
   await frame.getByRole('button',{name:'Đóng ví dụ minh họa'}).press('Escape');await example.waitFor({state:'detached'});assert.equal(await launch.evaluate(el=>document.activeElement===el),true);
   await frame.getByRole('button',{name:/Business Logic/}).click();assert.equal(await frame.locator('[data-architecture-base] h3').innerText(),'Business Logic');
   await show(8);assert.equal(await frame.getByRole('heading',{level:1}).innerText(),'XÂY DỰNG WEB APP NỘI BỘ');
   await show(7);assert.equal(await frame.locator('[data-architecture-base] h3').innerText(),'Business Logic');
   assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);if(width===1920)await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});await context.close();
   console.log(`Merged architecture ${width}x${height}, template ${template===undefined?'on':'off'}: ${expectedSlides} slides, four compact cards and nested demos fit.`);
  }
  const context=await browser.newContext({viewport:{width:960,height:540},offline:true,reducedMotion:'no-preference'}),page=await context.newPage();
  const {frame,show}=await createOfflinePlayer(page,code);await show(7);const launch=frame.locator('[data-example-trigger]');assert.equal(await launch.evaluate(el=>el.getAnimations().some(a=>a.effect.getTiming().iterations===Infinity)),true);await launch.hover({force:true});await launch.click();const example=frame.locator('[data-architecture-example]');
  for(const part of ['Business Logic','Database','Integrations']){
   await example.getByRole('button',{name:new RegExp(part)}).click();const nested=example.locator('[role=dialog]');await nested.waitFor();
   const before=await nested.evaluate(el=>el.innerHTML);await frame.waitForFunction(before=>document.querySelector('#architecture-demo-title')?.closest('[role=dialog]').innerHTML!==before,before);await fit(frame);
   if(part==='Business Logic'){
    const handle=await nested.elementHandle(),text=await nested.textContent();await show(6);await page.waitForTimeout(1600);assert.equal(await handle.textContent(),text,'cached demo timers pause');await show(7);assert.equal(await example.locator('[role=dialog]').textContent(),text,'cached demo retains its presentation state');await frame.waitForFunction(()=>document.querySelector('#architecture-demo-title')?.closest('[role=dialog]').querySelector('button')===document.activeElement);
   }
   await example.locator('[role=dialog]').getByRole('button',{name:/Close/}).click();
  }
  await frame.getByRole('button',{name:'Đóng ví dụ minh họa'}).click();await context.close();
  console.log('Floating launcher, nested Escape/Tab/focus, original workflow/table/mail animations and paused cached demo state passed.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
