const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
const folder='course-content/ai-for-managers/reuploaded/',data=JSON.parse(fs.readFileSync(folder+'prompt-data.json','utf8')),catalog=JSON.parse(fs.readFileSync(folder+'prompt-topics.json','utf8'));
const sentence='setup_() tự tạo một spreadsheet trống thuộc chủ triển khai';
async function fit(frame,selector){
 await frame.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
 const problems=await frame.locator(selector).evaluate(root=>{
  const errors=[],box=root.getBoundingClientRect();if(root.scrollHeight>root.clientHeight+1||root.scrollWidth>root.clientWidth+1)errors.push('root overflow');
  for(const el of root.querySelectorAll('[role=tabpanel],[data-prompt-review-page],[data-script-region]')){
   const b=el.getBoundingClientRect();if(el.closest('[inert]'))continue;
   if(b.left<box.left-1||b.right>box.right+1||b.top<box.top-1||b.bottom>box.bottom+1)errors.push('region outside canvas');
   if(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)errors.push('region overflow');
  }
  const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);while(walk.nextNode()){const t=walk.currentNode,e=t.parentElement;if(!t.textContent.trim()||e.closest('style,svg,[inert],[aria-hidden=true]'))continue;let p=e,hidden=false;while(p&&p!==root){const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'){hidden=true;break;}p=p.parentElement;}if(hidden)continue;const range=document.createRange();range.selectNodeContents(t);for(const b of range.getClientRects())if(b.width&&(b.left<box.left-1||b.right>box.right+1||b.top<box.top-1||b.bottom>box.bottom+1))errors.push('text outside canvas: '+t.textContent.slice(0,40));}
  return errors;
 });assert.deepEqual(problems,[]);
}
async function main(){
 const {resolveTopicPrompt}=await import('../course-content/ai-for-managers/reuploaded/prompt-topics.mjs');
 const browser=await chromium.launch(browserOptions());
 try{for(const[width,height]of[[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of[undefined,'']){
  const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[],requests=[];
  await context.route('https://script.google.com/home',route=>route.fulfill({status:200,contentType:'text/html',body:'<title>Official-link QA</title>'}));
  page.on('pageerror',e=>errors.push(e.message));context.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  const{frame,total,show}=await createOfflinePlayer(page,fs.readFileSync(folder+'section1.js','utf8'),template);assert.equal(total,JSON.parse(fs.readFileSync('course-content/ai-for-managers/reuploaded/build.json','utf8')).slideCount);await show(13);assert.equal(await frame.locator('h1').textContent(),'Ví dụ Prompt');
  if(width===1920){await page.bringToFront();await page.evaluate(()=>{const b=document.createElement('button');b.textContent='Fullscreen QA';b.style='position:fixed;top:0;right:0;z-index:999';b.onclick=()=>{void document.documentElement.requestFullscreen();b.remove();};document.body.appendChild(b);});await page.getByRole('button',{name:'Fullscreen QA',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);}
  await frame.getByRole('tab').nth(3).click();assert.equal(await frame.locator('[data-prompt-important]').textContent(),sentence);assert.equal(await frame.locator('[data-prompt-important]').evaluate(el=>getComputedStyle(el).color),'rgb(179, 64, 57)');assert.equal(await frame.locator('[data-prompt-text]').textContent(),resolveTopicPrompt(data.sections[3].prompt,catalog.topics[0].values,catalog.baseline));await fit(frame,'[data-manager-prompt]');
  if(width===960&&template===undefined){fs.mkdirSync('.tmp/manager-apps-script-qa',{recursive:true});await page.screenshot({path:'.tmp/manager-apps-script-qa/prompt-red.png'});}
  await frame.locator('[data-copy-prompt=preview]').click();const review=frame.locator('[data-prompt-review]');for(let i=0;i<3;i++)await review.locator('[data-review-next]').click();assert.equal(await review.locator('[data-prompt-important]').textContent(),sentence);assert.equal(await review.locator('[data-prompt-important]').evaluate(el=>getComputedStyle(el).color),'rgb(179, 64, 57)');
  await frame.evaluate(()=>{window.qaCopied=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.qaCopied.push(text)}});});await review.locator('[data-copy-prompt=all]').click();const expected=data.sections.map((s,i)=>`${i+1}. ${s.label.toLocaleUpperCase('vi')}\n${resolveTopicPrompt(s.prompt,catalog.topics[0].values,catalog.baseline)}`).join('\n\n');assert.equal(await frame.evaluate(()=>window.qaCopied.at(-1)),expected);await review.locator('header button[aria-label]').click();
  await show(14);assert.equal(await frame.locator('[data-title-page]').getAttribute('data-title-page'),'25');assert.equal(await frame.locator('h1').textContent(),'Google Apps Script (GAS)');assert.equal(await frame.locator('[data-manager-apps-script]').count(),1);assert(!/nghỉ phép|Bước 3/i.test(await frame.locator('[data-manager-apps-script]').textContent()));
  const link=frame.locator('[data-apps-script-link]');assert.equal(await link.getAttribute('href'),'https://script.google.com/home');assert.equal(await link.getAttribute('target'),'_blank');assert.equal(await link.getAttribute('rel'),'noopener noreferrer');assert.equal(await frame.locator('[data-manager-apps-script] img').evaluateAll(images=>images.every(i=>i.complete&&i.naturalWidth>0)),true);await fit(frame,'[data-manager-apps-script]');
  await page.emulateMedia({reducedMotion:'no-preference'});const pulse=await link.evaluate(el=>{const a=el.getAnimations()[0];a.pause();a.currentTime=0;const first=getComputedStyle(el).opacity;a.currentTime=900;return{first,second:getComputedStyle(el).opacity,duration:a.effect.getTiming().duration};});assert.equal(pulse.duration,1800);assert.notEqual(pulse.first,pulse.second);await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await link.evaluate(el=>el.getAnimations().length),0);
  if(width===960&&template===undefined){await page.screenshot({path:'.tmp/manager-apps-script-qa/apps-script.png'});const[popup]=await Promise.all([context.waitForEvent('page'),link.click()]);await popup.waitForLoadState();assert.equal(popup.url(),'https://script.google.com/home');assert.equal(await frame.locator('h1').textContent(),'Google Apps Script (GAS)');await popup.close();await page.bringToFront();}
  await show(15);assert.equal(await frame.locator('[data-title-page]').getAttribute('data-title-page'),'26');assert.equal(await frame.locator('h1').textContent(),'Tạo các file theo đúng hướng dẫn');assert.equal(await frame.locator('[data-file-help]').count(),2);await show(14);assert.equal(await frame.locator('h1').textContent(),'Google Apps Script (GAS)');
  assert.deepEqual(errors,[]);assert(requests.every(url=>url==='https://script.google.com/home'));console.log(`Slides 13–15 ${width}x${height}, template ${template===undefined?'on':'off'}: red setup sentence, exact prompt copy, general standalone flow, official popup link, pulse, order and bounds passed.`);
  if(width===1920)await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});await context.close();
 }}finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
