const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
const folder='course-content/ai-for-managers/reuploaded/';
const code=fs.readFileSync(folder+'section1.js','utf8');
const {sections}=JSON.parse(fs.readFileSync(folder+'prompt-data.json','utf8'));
const {topics,baseline}=JSON.parse(fs.readFileSync(folder+'prompt-topics.json','utf8'));
const out=path.resolve('.tmp/manager-prompt-topics-qa');fs.mkdirSync(out,{recursive:true});

async function fit(frame){
 await frame.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
 const problems=await frame.locator('[data-manager-prompt]').evaluate(root=>{
  const errors=[],canvas=root.getBoundingClientRect();
  for(const el of root.querySelectorAll('[data-prompt-topics],[role=tabpanel],[data-prompt-review],[data-prompt-review-page]')){
   if(el.closest('[inert]'))continue;
   const b=el.getBoundingClientRect();
   if(b.left<canvas.left-1||b.right>canvas.right+1||b.top<canvas.top-1||b.bottom>canvas.bottom+1)errors.push('region outside slide');
   if(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)errors.push('region overflow: '+el.textContent.slice(0,60));
   for(const text of el.querySelectorAll('pre,h3,label,select')){
    const range=document.createRange();range.selectNodeContents(text);
    for(const r of range.getClientRects())if(r.width&&(r.left<b.left-1||r.right>b.right+1||r.top<b.top-3*canvas.width/960||r.bottom>b.bottom+3*canvas.width/960))errors.push('text outside region: '+text.textContent.slice(0,45)+' delta '+JSON.stringify([r.left-b.left,r.right-b.right,r.top-b.top,r.bottom-b.bottom]));
   }
  }
  return errors;
 });assert.deepEqual(problems,[]);
}

async function main(){
 const {resolveTopicPrompt,topicPromptParts}=await import('../course-content/ai-for-managers/reuploaded/prompt-topics.mjs');
 const browser=await chromium.launch(browserOptions());
 try{for(const [width,height]of[[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of[undefined,'']){
  const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  const {frame,total,show}=await createOfflinePlayer(page,code,template);assert.equal(total,JSON.parse(fs.readFileSync('course-content/ai-for-managers/reuploaded/build.json','utf8')).slideCount);await show(13);
  if(width===1920){await page.bringToFront();await page.evaluate(()=>{const b=document.createElement('button');b.textContent='Fullscreen QA';b.style='position:fixed;top:0;right:0;z-index:999';b.onclick=()=>{void document.documentElement.requestFullscreen();b.remove();};document.body.appendChild(b);});await page.getByRole('button',{name:'Fullscreen QA',exact:true}).click();await page.waitForFunction(()=>!!document.fullscreenElement);}
  await frame.evaluate(()=>{window.qaCopied=[];Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>window.qaCopied.push(text)}});});
  const selector=frame.locator('[data-topic-trigger]');
  assert.equal(await frame.locator('[data-copy-prompt=preview]').textContent(),'Toàn bộ prompt');
  await selector.click();
  const options=frame.getByRole('listbox');assert.deepEqual(await options.getByRole('option').allTextContents(),topics.map(t=>t.label));
  assert.equal(await options.evaluate(el=>el===document.activeElement),true);
  const menuFits=await options.evaluate(el=>{const b=el.getBoundingClientRect(),canvas=el.closest('[data-manager-prompt]').getBoundingClientRect();return b.left>=canvas.left&&b.right<=canvas.right&&b.top>=canvas.top&&b.bottom<=canvas.bottom&&el.scrollHeight<=el.clientHeight+1&&[...el.children].every(item=>item.scrollWidth<=item.clientWidth+1);});assert.equal(menuFits,true);
  if(width===960&&template===undefined)await page.screenshot({path:path.join(out,'dropdown.png')});
  await page.keyboard.press('End');await page.keyboard.press('Enter');assert.equal(await selector.getAttribute('data-topic-value'),'results');assert.equal(await selector.evaluate(el=>el===document.activeElement),true);
  await selector.click();await page.keyboard.press('Home');await page.keyboard.press('Escape');assert.equal(await selector.getAttribute('data-topic-value'),'results');assert.equal(await options.count(),0);
  await selector.click();await frame.locator('h1').click();assert.equal(await options.count(),0);
  await selector.focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('Home');await page.keyboard.press('Enter');assert.equal(await selector.getAttribute('data-topic-value'),'leave');
  async function chooseTopic(id){await selector.click();await frame.locator(`[data-topic-option="${id}"]`).click();assert.equal(await options.count(),0);}
  for(const topic of topics){
   await chooseTopic(topic.id);assert.equal(await frame.locator('[data-prompt-topic]').getAttribute('data-prompt-topic'),topic.id);
   const expected=sections.map(s=>resolveTopicPrompt(s.prompt,topic.values,baseline));
   for(let index=0;index<sections.length;index++){
    await frame.getByRole('tab').nth(index).click();
    const text=frame.locator('[data-prompt-text]');assert.equal(await text.textContent(),expected[index]);
    const changed=topicPromptParts(sections[index].prompt,topic.values,baseline).filter(p=>p.changed).map(p=>p.text);
    assert.deepEqual(await text.locator('mark[data-topic-change]').allTextContents(),changed);
    await fit(frame);
   }
   await frame.getByRole('tab').first().click();
   if(width===960&&template===undefined)await page.screenshot({path:path.join(out,topic.id+'.png')});
   const before=await frame.evaluate(()=>window.qaCopied.length);
   await frame.locator('[data-copy-prompt=preview]').click();assert.equal(await frame.evaluate(()=>window.qaCopied.length),before);
   const review=frame.locator('[data-prompt-review]'),inside=review.locator('[data-topic-trigger]');
   assert.equal(await inside.getAttribute('data-topic-value'),topic.id);
   const alternate=topics[(topics.findIndex(item=>item.id===topic.id)+1)%topics.length];
   await inside.click();assert.deepEqual(await review.getByRole('option').allTextContents(),topics.map(item=>item.label));
   const menuBounds=await review.locator('[data-topic-options]').evaluate(el=>{const b=el.getBoundingClientRect(),r=el.closest('[data-prompt-review]').getBoundingClientRect();return b.left>=r.left&&b.right<=r.right&&b.top>=r.top&&b.bottom<=r.bottom&&el.scrollHeight<=el.clientHeight+1;});assert.equal(menuBounds,true);
   if(width===960&&template===undefined&&topic.id==='leave')await page.screenshot({path:path.join(out,'review-dropdown.png')});
   await page.keyboard.press('Escape');assert.equal(await review.count(),1);assert.equal(await review.getByRole('listbox').count(),0);
   await inside.click();await review.locator(`[data-topic-option="${alternate.id}"]`).click();
   assert.equal(await frame.locator('[data-prompt-topics] [data-topic-trigger]').getAttribute('data-topic-value'),alternate.id);
   assert.equal(await review.locator('[data-full-prompt-page]').textContent(),resolveTopicPrompt(sections[0].prompt,alternate.values,baseline));
   await review.locator('[data-copy-prompt=all]').click();
   assert.equal(await frame.evaluate(()=>window.qaCopied.at(-1)),sections.map((s,i)=>`${i+1}. ${s.label.toLocaleUpperCase('vi')}\n${resolveTopicPrompt(s.prompt,alternate.values,baseline)}`).join('\n\n'));
   await inside.click();await review.locator(`[data-topic-option="${topic.id}"]`).click();
   for(let index=0;index<sections.length;index++){
    assert.equal(await frame.locator('[data-full-prompt-page]').textContent(),expected[index]);
    assert.deepEqual(await frame.locator('[data-full-prompt-page] mark').allTextContents(),topicPromptParts(sections[index].prompt,topic.values,baseline).filter(p=>p.changed).map(p=>p.text));
    await fit(frame);if(index<sections.length-1)await frame.locator('[data-review-next]').click();
   }
   await frame.locator('[data-copy-prompt=all]').click();
   const full=sections.map((s,i)=>`${i+1}. ${s.label.toLocaleUpperCase('vi')}\n${expected[i]}`).join('\n\n');
   assert.equal(await frame.evaluate(()=>window.qaCopied.at(-1)),full);
   assert(!full.includes('{{'));assert(!full.includes('<mark'));
   await inside.click();await review.locator(`[data-topic-option="${alternate.id}"]`).click();assert.equal(await review.locator('[data-prompt-review-page]').getAttribute('data-prompt-review-page'),'7');
   await inside.click();await review.locator(`[data-topic-option="${topic.id}"]`).click();
   await page.keyboard.press('Escape');
   assert.equal(await selector.getAttribute('data-topic-value'),topic.id);
  }
  await show(14);await show(13);assert.equal(await selector.getAttribute('data-topic-value'),'results');
  for(let n=15;n<=23;n++)await show(n);await show(13);assert.equal(await selector.getAttribute('data-topic-value'),'results');
  await frame.getByRole('tab').first().click();assert.equal(await frame.locator('[data-topic-change]').count(),2);
  await chooseTopic('leave');assert.equal(await frame.locator('[data-topic-change]').count(),2);assert.equal(await frame.getByText('Tô vàng: nội dung đổi theo chủ đề · Logic giữ nguyên',{exact:true}).count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  console.log(`Prompt topics ${width}x${height}, template ${template===undefined?'on':'off'}: all eight topics/eight parts, exact highlights, full copy, no overflow, cached/evicted state passed.`);
  if(width===1920)await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen();});await context.close();
 }}finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
