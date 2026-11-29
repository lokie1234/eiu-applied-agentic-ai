const expectedSlides=JSON.parse(require('node:fs').readFileSync('course-content/ai-for-managers/reuploaded/build.json','utf8')).slideCount;
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
const code=fs.readFileSync('course-content/ai-for-managers/reuploaded/section1.js','utf8');
const out=path.resolve('.tmp/manager-note-qa');fs.mkdirSync(out,{recursive:true});
async function main(){
 const browser=await chromium.launch(browserOptions());
 try{
  for(const[width,height]of [[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of [undefined,'']){
   const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'}),page=await context.newPage();
   const {frame,show,total}=await createOfflinePlayer(page,code,template);assert.equal(total,expectedSlides);await show(2);
   if(width===1920){await page.evaluate(()=>{const button=document.createElement('button');button.textContent='Fullscreen QA';button.style='position:fixed;top:0;right:0;z-index:999';button.onclick=()=>{void document.documentElement.requestFullscreen();button.remove();};document.body.appendChild(button);});await page.getByRole('button',{name:'Fullscreen QA',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);}
   const trigger=frame.getByRole('button',{name:'Lưu ý!',exact:true});await trigger.waitFor();assert.equal(await frame.locator('[data-manager-orientation]').count(),0);
   assert.equal(await trigger.evaluate(el=>el.getAnimations().length),0,'reduced motion disables blinking');
   await frame.evaluate(()=>document.fonts.ready);await frame.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))));
   const outcomeFit=await frame.evaluate(()=>{const root=document.querySelector('[data-manager-outcomes]'),r=root.getBoundingClientRect(),b=root.querySelector('[data-note-trigger]').getBoundingClientRect(),range=document.createRange();range.selectNodeContents(root.querySelector('h1'));const title=range.getBoundingClientRect(),cards=[...root.querySelectorAll('[data-outcome-card]')];return b.right<=r.right&&b.left>r.left+r.width*.75&&!(b.left<title.right&&b.right>title.left&&b.top<title.bottom&&b.bottom>title.top)&&cards.length===3&&cards.at(-1).getBoundingClientRect().bottom<=r.bottom&&cards.every(card=>{const a=card.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(card.querySelector('strong'));const t=range.getBoundingClientRect();return t.left>=a.left&&t.right<=a.right;});});assert.equal(outcomeFit,true);
   if(width===960&&template===undefined)await page.screenshot({path:path.join(out,'outcomes.png')});
   await trigger.click();const dialog=frame.locator('[data-orientation-dialog]');await dialog.waitFor();await frame.locator('[data-orientation-phase="complete"]').waitFor();
   assert.equal(await dialog.getByRole('heading',{level:1}).innerText(),'Đây KHÔNG phải khóa học lập trình');
   assert.deepEqual(await dialog.locator('article strong').allTextContents(),['HTML','CSS','JavaScript','SQL','Framework']);
   assert.equal(await dialog.locator('[data-practical-goal] p').innerText(),'Hiểu được nhu cầu thực tế');assert.equal(await dialog.locator('[data-practical-goal] h2').innerText(),'Thiết kế sản phẩm cùng AI');
   const errors=await dialog.evaluate(dialog=>{
    const canvas=document.querySelector('[data-manager-outcomes]').getBoundingClientRect(),box=dialog.getBoundingClientRect(),errors=[];
    if(box.left<canvas.left||box.right>canvas.right||box.top<canvas.top||box.bottom>canvas.bottom)errors.push('dialog leaves canvas');
    for(const node of dialog.querySelectorAll('article,article>span,article strong,article p,article h2,h1')){const b=node.getBoundingClientRect(),card=node.closest('article'),limit=card&&node!==card?card.getBoundingClientRect():box;
     if(b.left<limit.left-1||b.right>limit.right+1||b.top<limit.top-1||b.bottom>limit.bottom+1)errors.push('content leaves note: '+node.textContent);
     if(node.scrollWidth>node.clientWidth+1||node.scrollHeight>node.clientHeight+1)errors.push('content overflow: '+node.textContent);
    }
    for(const label of dialog.querySelectorAll('article>span')){const a=label.getBoundingClientRect(),b=label.closest('article').getBoundingClientRect();if(Math.abs((a.left+a.right-b.left-b.right)/2)>1||parseFloat(getComputedStyle(label).fontSize)<17)errors.push('panel label is not readable and centered');}
    const range=document.createRange();range.selectNodeContents(dialog.querySelector('h1'));const rects=[...range.getClientRects()].filter(r=>r.width>0);if(Math.max(...rects.map(r=>r.top))-Math.min(...rects.map(r=>r.top))>2)errors.push('note heading wraps');
    return errors;
   });assert.deepEqual(errors,[]);
   if(width===960&&template===undefined)await page.screenshot({path:path.join(out,'note.png')});
   const close=frame.getByRole('button',{name:'Đóng lưu ý',exact:true});await close.press('Tab');assert.equal(await close.evaluate(el=>document.activeElement===el),true);await close.press('Escape');await dialog.waitFor({state:'detached'});assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
   await trigger.click();await frame.locator('[data-orientation-phase="complete"]').waitFor();await frame.locator('[data-note-backdrop]').click({position:{x:8,y:8}});await dialog.waitFor({state:'detached'});
   await show(3);await frame.locator('[data-manager-ideas]').waitFor();await show(4);await frame.locator('[data-manager-submission]').waitFor();if(width===1920)await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});await context.close();
   console.log(`Note popup ${width}x${height}, template ${template===undefined?'on':'off'}: ${expectedSlides} slides, complete preserved orientation, readable bounds and keyboard passed.`);
  }
  const context=await browser.newContext({viewport:{width:960,height:540},offline:true,reducedMotion:'no-preference'}),page=await context.newPage();const{frame,show}=await createOfflinePlayer(page,code);await show(2);
  const pulse=await frame.locator('[data-note-trigger]').evaluate(el=>{const a=el.getAnimations().find(a=>a.effect.getTiming().iterations===Infinity);if(!a)return null;a.pause();a.currentTime=0;const before=getComputedStyle(el).opacity;a.currentTime=800;return{before,after:getComputedStyle(el).opacity,duration:a.effect.getTiming().duration};});assert(pulse);assert.notEqual(pulse.before,pulse.after);assert(pulse.duration>=1000);await context.close();
  console.log('Notice button visibly pulses at a gentle frequency and honors reduced motion.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
