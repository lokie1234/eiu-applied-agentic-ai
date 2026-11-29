const expectedSlides=JSON.parse(require('node:fs').readFileSync('course-content/ai-for-managers/reuploaded/build.json','utf8')).slideCount;
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
const code=fs.readFileSync('course-content/ai-for-managers/reuploaded/section1.js','utf8');
const out=path.resolve('.tmp/manager-lab-qa');fs.mkdirSync(out,{recursive:true});
async function fit(frame){
 await frame.evaluate(async()=>{await document.fonts.ready;await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
 const errors=await frame.locator('[data-manager-lab]').evaluate(root=>{
  const errors=[],canvas=root.getBoundingClientRect(),boxes=[];
  for(const el of root.querySelectorAll('header,.hub,[data-workspace-toggle],[data-workspace-tool]')){const b=el.getBoundingClientRect();if(b.width&&b.height){if(b.left<canvas.left-1||b.right>canvas.right+1||b.top<canvas.top-1||b.bottom>canvas.bottom+1)errors.push('outside slide');boxes.push(b);}}
  for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];if(a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)errors.push('overlapping regions');}
  for(const el of root.querySelectorAll('h1,h2,p')){const range=document.createRange();range.selectNodeContents(el);const b=range.getBoundingClientRect(),container=el.parentElement.getBoundingClientRect();if(range.getClientRects().length!==1||b.left<container.left||b.right>container.right)errors.push('text wraps or leaves card: '+el.textContent);}
  if(root.scrollHeight>root.clientHeight+1||root.scrollWidth>root.clientWidth+1)errors.push('outer overflow');
  return errors;
 });assert.deepEqual(errors,[]);
 assert.equal(await frame.locator('img').evaluateAll(images=>images.every(img=>img.complete&&img.naturalWidth>0)),true);
}
async function main(){
 const browser=await chromium.launch(browserOptions());
 try{
  for(const [width,height]of [[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of [undefined,'']){
   const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'no-preference'}),page=await context.newPage(),errors=[],requests=[];
   page.on('pageerror',error=>errors.push(error.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
   const {frame,total,show}=await createOfflinePlayer(page,code,template);assert.equal(total,expectedSlides);await show(8);
   if(width===1920){await page.bringToFront();await page.evaluate(()=>{const b=document.createElement('button');b.textContent='Fullscreen QA';b.style='position:fixed;top:0;right:0;z-index:999';b.onclick=()=>{void document.documentElement.requestFullscreen();b.remove();};document.body.appendChild(b);});await page.getByRole('button',{name:'Fullscreen QA',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);}
   const toggle=frame.locator('[data-workspace-toggle]');assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await frame.locator('[data-workspace-tool]').count(),0);await fit(frame);
   if(width===960&&template===undefined)await page.screenshot({path:path.join(out,'collapsed.png')});
   await toggle.focus();await page.keyboard.press('Enter');assert.equal(await toggle.getAttribute('aria-expanded'),'true');await frame.locator('[data-workspace-tool]').last().waitFor();await fit(frame);
   assert.deepEqual(await frame.locator('[data-workspace-tool] h2').allTextContents(),['Google Sheets','Google Calendar','Gmail','Google Forms','Google Drive','Google Docs','Google Slides','Google Chat','Google Tasks','Google Contacts']);
   if(width===960&&template===undefined)await page.screenshot({path:path.join(out,'expanded.png')});
   for(const tool of await frame.locator('[data-workspace-tool]').all()){
    await tool.locator('button').hover();const tip=tool.getByRole('tooltip');await tip.waitFor();assert.equal(await tip.locator('li').count(),3);
    const bounds=await tip.evaluate(el=>{const b=el.getBoundingClientRect(),r=el.closest('[data-manager-lab]').getBoundingClientRect();return b.left>=r.left&&b.right<=r.right&&b.top>=r.top&&b.bottom<=r.bottom;});assert(bounds,'tooltip stays inside slide');
    if(width===960&&template===undefined&&await tool.getAttribute('data-workspace-tool')==='contacts')await page.screenshot({path:path.join(out,'tooltip.png')});
    await tool.locator('button').focus();await page.keyboard.press('Escape');assert.equal(await tool.getByRole('tooltip').count(),0);
   }
   await toggle.focus();
   await show(9);await show(8);assert.equal(await toggle.getAttribute('aria-expanded'),'true');await fit(frame);
   for(let n=10;n<=18;n++)await show(n);await show(8);assert.equal(await toggle.getAttribute('aria-expanded'),'true');await fit(frame);
   await toggle.focus();await page.keyboard.press('Space');assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.equal(await frame.locator('[data-workspace-tool]').count(),0);
   await page.emulateMedia({reducedMotion:'reduce'});await toggle.click();await fit(frame);assert.equal(await frame.locator('[data-manager-lab]').evaluate(el=>el.getAnimations({subtree:true}).length),0);
   assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
   console.log(`Lab ${width}x${height}, template ${template===undefined?'on':'off'}: ten tools, bounds, keyboard, cache/eviction, images and reduced motion passed; no network.`);
   if(width===1920)await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});await context.close();
  }
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
