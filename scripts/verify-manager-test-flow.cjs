const fs=require('node:fs'),assert=require('node:assert/strict');
const{chromium}=require('playwright');
const{browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
async function fit(frame){
 await frame.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
 const issues=await frame.locator('[data-manager-test-flow]').evaluate(root=>{
  const errors=[],canvas=root.getBoundingClientRect();
  for(const el of [root,...root.querySelectorAll('ol,li,section,h1,h2,h3,p,kbd,strong,[data-os]')]){
   const b=el.getBoundingClientRect();if(!b.width)continue;
   if(b.left<canvas.left-1||b.right>canvas.right+1||b.top<canvas.top-1||b.bottom>canvas.bottom+1)errors.push('outside slide: '+el.tagName);
   if((el===root||el.matches('section,[data-os]'))&&(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1))errors.push('overflow: '+el.tagName+' '+el.textContent.slice(0,45));
   if(['H1','H2','H3','P','KBD','STRONG'].includes(el.tagName)){
    const range=document.createRange();range.selectNodeContents(el);
    const box=(el.closest('li,[data-os],[data-test-success],[data-test-failure]')||root).getBoundingClientRect();
    for(const r of range.getClientRects())if(r.width&&(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1))errors.push('text outside containing card: '+el.tagName);
   }
  }
  const success=root.querySelector('[data-test-success]').getBoundingClientRect(),failure=root.querySelector('[data-test-failure]').getBoundingClientRect();
  if(success.right>=failure.left)errors.push('branches overlap');
  return errors;
 });assert.deepEqual(issues,[]);
}
async function main(){const browser=await chromium.launch(browserOptions());try{
 for(const[width,height]of[[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of[undefined,'']){
  const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  const{frame,total,show}=await createOfflinePlayer(page,fs.readFileSync('course-content/ai-for-managers/reuploaded/section1.js','utf8'),template);
  assert.equal(total,JSON.parse(fs.readFileSync('course-content/ai-for-managers/reuploaded/build.json','utf8')).slideCount);await show(18);await frame.locator('[data-manager-test-flow]').waitFor();assert.equal(await frame.locator('h1').textContent(),'Kiểm thử');
  if(width===1920){await page.bringToFront();await page.evaluate(()=>{const b=document.createElement('button');b.textContent='Fullscreen QA';b.style='position:fixed;top:0;right:0;z-index:999';b.onclick=()=>{void document.documentElement.requestFullscreen();b.remove();};document.body.appendChild(b);});await page.getByRole('button',{name:'Fullscreen QA',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);}
  await fit(frame);
  const layout=await frame.locator('[data-manager-test-flow] ol').evaluate(list=>{
   const scale=list.closest('[data-manager-test-flow]').getBoundingClientRect().width/960,items=[...list.children];
   return items.map((el,i)=>{const box=el.getBoundingClientRect(),text=el.querySelector('strong').getBoundingClientRect(),badge=el.querySelector('span').getBoundingClientRect();return{height:box.height/scale,extra:(box.width-text.width-badge.width)/scale,gap:i<3?(items[i+1].getBoundingClientRect().left-box.right)/scale:null};});
  });for(const card of layout){assert.equal(card.height,60);assert(card.extra<32,'card fits label and badge');if(card.gap!==null)assert(card.gap>=44,'room for clear animated arrows');}
  assert.equal(await frame.locator('[data-test-arrow]').count(),3);
  assert.equal(await frame.locator('[data-manager-test-flow] ol li').count(),4);
  assert.equal(await frame.locator('[data-test-success] h2').textContent(),'Thành công');
  assert.equal(await frame.locator('[data-test-failure] h2').textContent(),'Vấn đề kỹ thuật');
  assert.equal(await frame.locator('[data-os=windows] kbd').textContent(),'Win + Shift + S');
  assert.equal(await frame.locator('[data-os=macos] kbd').textContent(),'Control + Shift + ⌘ + 4');
  assert.equal(await frame.locator('[data-os] svg').count(),2);
  assert(!(await frame.locator('[data-manager-test-flow]').textContent()).includes('nghỉ phép'));
  const issue=frame.locator('[data-technical-issue]');assert.equal(await issue.evaluate(el=>el.getAnimations().length),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  const arrows=await frame.locator('[data-test-arrow]').evaluateAll(elements=>elements.map(el=>{const path=el.querySelectorAll('path')[1],a=path.getAnimations()[0];a.pause();a.currentTime=0;const first=getComputedStyle(path).strokeDashoffset;a.currentTime=800;return{first,last:getComputedStyle(path).strokeDashoffset,duration:a.effect.getTiming().duration};}));
  for(const arrow of arrows){assert.equal(arrow.duration,1600);assert.notEqual(arrow.first,arrow.last);}
  const pulse=await issue.evaluate(el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=0;const first=getComputedStyle(el).color;a.currentTime=900;return{first,last:getComputedStyle(el).color,duration:a.effect.getTiming().duration};});
  assert.equal(pulse.duration,1800);assert.notEqual(pulse.first,pulse.last);
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.deepEqual(await frame.locator('[data-test-arrow]').evaluateAll(elements=>elements.map(el=>el.getAnimations({subtree:true}).length)),[0,0,0]);
  if(width===960&&template===undefined){fs.mkdirSync('.tmp/manager-test-flow-qa',{recursive:true});await frame.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});await page.screenshot({path:'.tmp/manager-test-flow-qa/slide18.png'});}
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log(`Slide 18 ${width}x${height}, template ${template===undefined?'on':'off'}: success/failure branches, OS icons/keys, red pulse, reduced motion, offline and bounds passed.`);
  if(width===1920)await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});await context.close();
 }
}finally{await browser.close();}}
main().catch(e=>{console.error(e);process.exitCode=1;});
