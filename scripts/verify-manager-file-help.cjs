const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
const code=fs.readFileSync('course-content/ai-for-managers/reuploaded/section1.js','utf8');
async function fit(frame){
 await frame.evaluate(async()=>{await document.fonts.ready;if(!document.querySelector('[data-file-example]'))await Promise.all(document.getAnimations().filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
 const errors=await frame.locator('[data-title-page="26"]').evaluate(root=>{
  const canvas=root.getBoundingClientRect(),errors=[];
  for(const el of root.querySelectorAll('[data-file-help],[data-file-example],[data-example-browser]')){
   const b=el.getBoundingClientRect();if(!b.width)continue;
   if(b.left<canvas.left-1||b.right>canvas.right+1||b.top<canvas.top-1||b.bottom>canvas.bottom+1)errors.push('outside canvas: '+el.tagName);
   if(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)errors.push('region overflow: '+el.tagName+' '+el.className+' '+el.scrollWidth+'/'+el.clientWidth+' '+el.scrollHeight+'/'+el.clientHeight+' '+JSON.stringify([...el.querySelectorAll('*')].map(n=>({t:n.tagName,c:n.className,l:n.getBoundingClientRect().left-b.left,r:n.getBoundingClientRect().right-b.right})).filter(n=>n.l<0||n.r>1)));
   if(el.hasAttribute('data-file-help')){const card=el.parentElement.getBoundingClientRect();if(b.left<card.left||b.right>card.right||b.top<card.top||b.bottom>card.bottom)errors.push('question outside file card');}
  }
  const dialog=root.querySelector('[data-file-example]');
  if(!dialog){
   if(root.scrollWidth>root.clientWidth+1||root.scrollHeight>root.clientHeight+1)errors.push('outer scrolling');
   const cards=[...root.querySelectorAll('[data-file-help]')].map(button=>button.parentElement.getBoundingClientRect());
   if(cards.length!==2||Math.abs(cards[0].top-cards[1].top)>1||Math.abs(cards[0].width-cards[1].width)>1||cards[0].right>=cards[1].left)errors.push('file cards are not two equal columns');
   const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);while(walk.nextNode()){const t=walk.currentNode,e=t.parentElement;if(!t.textContent.trim()||e.closest('style,script,svg,[aria-hidden=true]'))continue;let p=e,hidden=false;while(p&&p!==root){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'){hidden=true;break;}p=p.parentElement;}if(hidden)continue;const r=document.createRange();r.selectNodeContents(t);for(const b of r.getClientRects())if(b.width&&(b.left<canvas.left-1||b.right>canvas.right+1||b.top<canvas.top-1||b.bottom>canvas.bottom+1))errors.push('base text outside canvas: '+t.textContent);}
  }
  if(dialog){const box=dialog.getBoundingClientRect(),walk=document.createTreeWalker(dialog,NodeFilter.SHOW_TEXT);while(walk.nextNode()){const t=walk.currentNode;if(!t.textContent.trim()||t.parentElement.closest('[aria-hidden=true]'))continue;const r=document.createRange();r.selectNodeContents(t);for(const b of r.getClientRects())if(b.width&&(b.left<box.left-1||b.right>box.right+1||b.top<box.top-1||b.bottom>box.bottom+1))errors.push('text outside dialog: '+t.textContent);}}
  return errors;
 });assert.deepEqual(errors,[]);
}
async function main(){
 const browser=await chromium.launch(browserOptions());
 try{for(const[width,height]of(process.env.FILE_HELP_QA_VIEWPORTS?JSON.parse(process.env.FILE_HELP_QA_VIEWPORTS):[[960,540],[1280,720],[1428,804],[1920,1080]]))for(const template of[undefined,'']){
  const context=await browser.newContext({viewport:{width,height},offline:true}),page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});await page.clock.install();
  const{frame,total,show}=await createOfflinePlayer(page,code,template);assert.equal(total,JSON.parse(fs.readFileSync('course-content/ai-for-managers/reuploaded/build.json','utf8')).slideCount);await show(15);await frame.locator('[data-file-help=gs]').waitFor();await page.clock.runFor(800);
  assert.equal(await frame.locator('h1').textContent(),'Tạo các file theo đúng hướng dẫn');assert.equal(await frame.locator('[data-file-help]').count(),2);await fit(frame);
  if(width===960&&template===undefined){fs.mkdirSync('.tmp/manager-file-help-qa',{recursive:true});await frame.locator('[data-title-page]').evaluate(async el=>{await Promise.all(el.getAnimations({subtree:true}).filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});await page.screenshot({path:'.tmp/manager-file-help-qa/questions.png'});}
  if(width===1920){await page.bringToFront();await page.evaluate(()=>{const b=document.createElement('button');b.textContent='Fullscreen QA';b.style='position:fixed;top:0;right:0;z-index:999';b.onclick=()=>{void document.documentElement.requestFullscreen();b.remove();};document.body.appendChild(b);});await page.getByRole('button',{name:'Fullscreen QA',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);}
  for(const kind of['gs','html']){
   const trigger=frame.locator(`[data-file-help=${kind}]`);const point=await trigger.boundingBox();await page.mouse.click(point.x+point.width/2,point.y+point.height/2);const dialog=frame.locator('[data-file-example]');await dialog.waitFor({timeout:4000});assert.equal(await dialog.getAttribute('data-file-example'),kind);assert.equal(await dialog.getAttribute('data-example-phase'),'0');assert.equal(await dialog.locator('button').count(),1);assert.equal(await dialog.locator('input,form,textarea').count(),0);assert.equal(await dialog.locator('aside,footer').count(),0);assert(!/Google Sheets|MINH HỌA|Tự chạy|1 \/ 4|createHtmlOutput/.test(await dialog.textContent()));await fit(frame);
   const close=dialog.getByRole('button',{name:'Đóng ví dụ'});assert.equal(await close.evaluate(el=>el===document.activeElement),true);await page.keyboard.press('Tab');assert.equal(await close.evaluate(el=>el===document.activeElement),true);await page.keyboard.press('Shift+Tab');assert.equal(await close.evaluate(el=>el===document.activeElement),true);
   await page.clock.runFor(1700);assert.equal(await dialog.getAttribute('data-example-phase'),'1');if(kind==='html')assert.equal(await dialog.locator('[data-example-field]').textContent(),'Yêu cầu hỗ trợ nội bộ');await fit(frame);
   await show(14);await page.clock.runFor(15000);await show(15);assert.equal(await dialog.getAttribute('data-example-phase'),'1','animation pauses on adjacent navigation');
   await page.clock.runFor(1900);assert.equal(await dialog.getAttribute('data-example-phase'),'2');await fit(frame);
   if(kind==='gs'){assert.equal(await dialog.getByText('Không thể mở trang',{exact:true}).count(),1);assert.equal(await dialog.locator('[data-example-browser] p').count(),0);}else{assert.equal(await dialog.locator('[data-example-error]').count(),1);}
   await page.clock.runFor(2100);assert.equal(await dialog.getAttribute('data-example-phase'),'3');await fit(frame);if(kind==='html')assert.equal(await dialog.locator('[data-example-saved]').textContent(),'0 yêu cầu');
   if(width===960&&template===undefined){fs.mkdirSync('.tmp/manager-file-help-qa',{recursive:true});await dialog.evaluate(async el=>{await Promise.all(el.getAnimations({subtree:true}).filter(a=>a.effect?.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});await page.screenshot({path:`.tmp/manager-file-help-qa/${kind}.png`});}
   await page.clock.runFor(3500);assert.equal(await dialog.getAttribute('data-example-phase'),'0','loops without user input');
   await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
  }
  await page.emulateMedia({reducedMotion:'reduce'});for(const kind of['gs','html']){await frame.locator(`[data-file-help=${kind}]`).click();const dialog=frame.locator('[data-file-example]');await frame.waitForFunction(()=>document.querySelector('[data-file-example]')?.dataset.examplePhase==='3');assert.equal(await dialog.getAttribute('data-example-phase'),'3');await page.clock.runFor(20000);assert.equal(await dialog.getAttribute('data-example-phase'),'3');assert.equal(await dialog.evaluate(el=>el.getAnimations({subtree:true}).length),0);await fit(frame);await frame.locator('[data-file-help-backdrop]').click({position:{x:4,y:4}});assert.equal(await dialog.count(),0);}
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);console.log(`Slide 15 ${width}x${height}, template ${template===undefined?'on':'off'}: both question dialogs, automatic phases, cache pause, focus, reduced motion and bounds passed. Only adjacent slide 14 visited.`);
  if(width===1920)await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});await context.close();
 }}finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
