const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
async function main(){
 const browser=await chromium.launch(browserOptions());
 try{for(const [width,height]of[[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of[undefined,'']){
  const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  const {frame,total,show}=await createOfflinePlayer(page,fs.readFileSync('course-content/ai-for-managers/reuploaded/section1.js','utf8'),template);assert.equal(total,JSON.parse(fs.readFileSync('course-content/ai-for-managers/reuploaded/build.json','utf8')).slideCount);
  if(width===1920){await page.bringToFront();await page.evaluate(()=>{const b=document.createElement('button');b.textContent='Fullscreen QA';b.style='position:fixed;top:0;right:0;z-index:999';b.onclick=()=>{void document.documentElement.requestFullscreen();b.remove();};document.body.appendChild(b);});await page.getByRole('button',{name:'Fullscreen QA',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);}
  await show(15);assert.equal(await frame.locator('[data-title-page]').getAttribute('data-title-page'),'26');
  assert.equal(await frame.locator('h1').textContent(),'Tạo các file theo đúng hướng dẫn');
  const emphasis=frame.locator('[data-file-instruction-emphasis]');assert.equal(await emphasis.evaluate(el=>getComputedStyle(el).fontSize),'46px');assert.equal(await emphasis.evaluate(el=>getComputedStyle(el).textTransform),'none');assert.equal(await emphasis.textContent(),'đúng hướng dẫn');assert.equal(await emphasis.evaluate(el=>getComputedStyle(el).animationName),'none');
  await frame.evaluate(()=>document.fonts.ready);
  const fits=await frame.locator('h1').evaluate(el=>{const root=el.closest('[data-manager-titles]').getBoundingClientRect(),r=el.getBoundingClientRect();return r.height/(root.width/960)<70&&r.right<=root.right&&el.scrollWidth<=el.clientWidth+1;});assert.equal(fits,true);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const pulse=await emphasis.evaluate(el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=0;const first=getComputedStyle(el).backgroundColor;a.currentTime=1000;const second=getComputedStyle(el).backgroundColor;return{first,second,duration:a.effect.getTiming().duration};});assert.equal(pulse.duration,2000);assert.notEqual(pulse.first,pulse.second);
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await emphasis.evaluate(el=>el.getAnimations().length),0);
  if(width===960&&template===undefined){fs.mkdirSync('.tmp/manager-files-qa',{recursive:true});await frame.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});await page.screenshot({path:'.tmp/manager-files-qa/files-slide.png'});}
  await show(14);assert.equal(await frame.locator('[data-title-page]').getAttribute('data-title-page'),'25');assert.equal(await frame.locator('h1').textContent(),'Google Apps Script (GAS)');
  await show(15);assert.equal(await frame.locator('h1').textContent(),'Tạo các file theo đúng hướng dẫn');assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log(`Files ${width}x${height}, template ${template===undefined?'on':'off'}: swapped order, single-line title, emphasis animation and reduced motion passed.`);
  if(width===1920)await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});await context.close();
 }}finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
