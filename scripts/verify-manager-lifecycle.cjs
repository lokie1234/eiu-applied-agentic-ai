const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),esbuild=require('esbuild');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
const code=fs.readFileSync('course-content/ai-for-managers/reuploaded/section1.js','utf8');
const out=path.resolve('.tmp/manager-lifecycle-qa');fs.mkdirSync(out,{recursive:true});
async function complete(frame){
 await frame.locator('[data-lifecycle-phase="complete"]').waitFor();
 const motion=await frame.locator('[data-manager-lifecycle]').evaluate(async el=>{await Promise.all(el.getAnimations({subtree:true}).filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{})));const animations=el.getAnimations({subtree:true});return{finite:animations.filter(a=>a instanceof CSSAnimation&&a.effect.getTiming().iterations!==Infinity).length,infinite:animations.filter(a=>a.effect.getTiming().iterations===Infinity).length,expected:el.dataset.aiClassified==='true'&&!matchMedia('(prefers-reduced-motion:reduce)').matches?6:0};});
 assert.equal(motion.finite,0,'entrance animation never replays');assert.equal(motion.infinite,motion.expected,'only classified AI borders pulse');
 assert.equal(await frame.locator('[data-lifecycle-step]').evaluateAll(nodes=>nodes.every(el=>getComputedStyle(el).opacity==='1')),true);
}
async function fit(frame){
 const errors=await frame.locator('[data-manager-lifecycle]').evaluate(root=>{
  const canvas=root.getBoundingClientRect(),errors=[];
  for(const card of root.querySelectorAll('[data-lifecycle-step]')){
   const b=card.getBoundingClientRect(),number=card.querySelector('span').getBoundingClientRect(),title=card.querySelector('h2'),range=document.createRange();range.selectNodeContents(title);const t=range.getBoundingClientRect();
   if(b.left<canvas.left||b.right>canvas.right||b.top<canvas.top||b.bottom>canvas.bottom)errors.push('card leaves canvas');
   if(Math.abs((number.left+number.right-b.left-b.right)/2)>1||number.bottom>t.top)errors.push('number not centered above title');
   if(range.getClientRects().length!==1||t.left<b.left+4||t.right>b.right-4||parseFloat(getComputedStyle(title).fontSize)<16)errors.push('title does not fit one readable line: '+title.textContent);
   if(card.scrollHeight>card.clientHeight+1||card.scrollWidth>card.clientWidth+1)errors.push('card content overflow');
  }
  const heading=root.querySelector('h1'),range=document.createRange();range.selectNodeContents(heading);if(range.getClientRects().length!==1)errors.push('heading wraps');
  const button=root.querySelector('[data-lifecycle-classify]');if(button){const b=button.getBoundingClientRect();if(b.right>canvas.right||b.top<canvas.top||b.bottom>heading.getBoundingClientRect().top)errors.push('classification control overlaps title');}
  return errors;
 });assert.deepEqual(errors,[]);
}
async function main(){
 const browser=await chromium.launch(browserOptions());
 try{
  for(const [width,height]of [[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of [undefined,'']){
   const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'}),page=await context.newPage();
   const {frame,show}=await createOfflinePlayer(page,code,template);await show(6);await complete(frame);await fit(frame);
   assert.equal(await frame.locator('button').count(),0);assert.equal(await frame.locator('[data-lifecycle-step]').count(),8);
   if(width===960&&template===undefined)await page.screenshot({path:path.join(out,'offline.png')});
   await context.close();
  }
  for(const interrupt of [false,true]){
   const context=await browser.newContext({viewport:{width:960,height:540},offline:true,reducedMotion:'no-preference'}),page=await context.newPage();
   const {frame,show}=await createOfflinePlayer(page,code);await show(6);await frame.locator('[data-lifecycle-phase="playing"]').waitFor();
   const stagger=await frame.locator('[data-manager-lifecycle]').evaluate(root=>{const animations=[...root.querySelectorAll('[data-lifecycle-step]')].flatMap(card=>card.getAnimations());return{count:animations.length,finite:animations.every(a=>a.effect.getTiming().iterations===1),delays:animations.map(a=>a.effect.getTiming().delay)};});
   assert.equal(stagger.count,8);assert.equal(stagger.finite,true);assert(stagger.delays.every((delay,i)=>i===0||delay>stagger.delays[i-1]));
   if(!interrupt)await complete(frame);
   await show(7);await show(6);await complete(frame);
   for(let n=8;n<=15;n++)await show(n);await show(6);await complete(frame);await context.close();
  }
  const doc={exports:{}};new Function('module','exports',esbuild.transformSync(fs.readFileSync('lib/tsxDocument.ts','utf8'),{loader:'ts',format:'cjs'}).code)(doc,doc.exports);
  const id='98694749-2879-46e2-82bd-03fd27f23c5e';
  for(const role of ['learner','teaching','admin']){
   const docs=Object.fromEntries([6,7].map(n=>[n,doc.exports.createTsxDocument(code,n,'','',`${id}:${n}`,role!=='learner')]));
   const compiled=await esbuild.build({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`import React,{useRef,useState}from'react';import{createRoot}from'react-dom/client';import{useLessonRevealBridge}from'./components/deck/useLessonRevealBridge';import{clearLessonRevealState}from'./lib/lessonRevealState';const docs=${JSON.stringify(docs).replace(/</g,'\\u003c')},id=${JSON.stringify(id)};function Host(){const frame=useRef(null),[page,setPage]=useState(6);useLessonRevealBridge(id,frame,${role==='admin'});return <><iframe key={page} name="web" ref={frame} data-request-id={id+':'+page} sandbox="allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox" srcDoc={docs[page]}/><nav><button onClick={()=>setPage(7)}>Next</button><button onClick={()=>setPage(6)}>Back</button><button onClick={()=>clearLessonRevealState(id)}>End</button></nav></>;}function App(){const[visit,setVisit]=useState(0);return <><Host key={visit}/><button onClick={()=>setVisit(visit+1)}>New visit</button></>;}createRoot(document.getElementById('app')).render(<App/>);`},bundle:true,write:false,format:'iife',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},minify:true});
   const html=`<style>html,body{margin:0}iframe{display:block;width:100vw;height:56.25vw;border:0}</style><div id="app"></div><script>${compiled.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')}</script>`;
   const context=await browser.newContext({viewport:{width:960,height:620},offline:true,reducedMotion:'no-preference'}),page=await context.newPage();
   await page.route('http://localhost:33119/',route=>route.fulfill({contentType:'text/html',body:html}));await page.goto('http://localhost:33119/');const frame=page.frameLocator('iframe');
   await frame.locator('[data-lifecycle-phase="playing"]').waitFor();await complete(frame);await fit(frame);
   assert.equal(await frame.locator('[data-lifecycle-classify]').count(),role==='admin'?1:0);
   if(role==='admin'){
    const compact=await frame.locator('[data-lifecycle-step]').first().evaluate(el=>el.getBoundingClientRect().height);
    await page.screenshot({path:path.join(out,'admin-compact.png')});
    await frame.locator('[data-lifecycle-classify]').click();assert.equal(await frame.locator('[data-manager-lifecycle]').getAttribute('data-ai-classified'),'true');
    await complete(frame);const expanded=await frame.locator('[data-lifecycle-step]').first().evaluate(el=>el.getBoundingClientRect().height);assert(expanded>compact+10,'classification expands the compact cards');
    assert.equal(await frame.locator('[data-lifecycle-step][data-ai-capable="true"]').count(),6);
    assert.deepEqual(await frame.locator('[data-lifecycle-step][data-ai-capable="false"] h2').allTextContents(),['Vấn đề doanh nghiệp','Quyết định hướng xử lý']);
    const titles=await frame.locator('[data-lifecycle-step] h2').allTextContents();assert.equal(titles.indexOf('Quyết định hướng xử lý'),titles.indexOf('Thu thập phản hồi')+1);
    assert.equal(await frame.locator('[data-lifecycle-step][data-ai-capable="false"]').evaluateAll(nodes=>nodes.every(el=>el.getAnimations({subtree:true}).length===0)),true,'human-owned stages do not pulse');
    const pulse=await frame.locator('[data-lifecycle-step][data-ai-capable="true"]').first().evaluate(el=>{const a=el.getAnimations({subtree:true}).find(a=>a.effect.getTiming().iterations===Infinity);a.pause();a.currentTime=0;const before=getComputedStyle(el,'::after').opacity;a.currentTime=900;const after=getComputedStyle(el,'::after').opacity;a.play();return{before,after};});assert.notEqual(pulse.before,pulse.after,'AI border brightness pulses');
    await fit(frame);await page.screenshot({path:path.join(out,'admin-classified.png')});
    await page.emulateMedia({reducedMotion:'reduce'});await complete(frame);assert.equal(await frame.locator('[data-lifecycle-step][data-ai-capable="true"]').first().evaluate(el=>getComputedStyle(el,'::after').opacity),'1');await page.emulateMedia({reducedMotion:'no-preference'});
    for(const [width,height]of [[1280,720],[1428,804],[1920,1080]]){await page.setViewportSize({width,height:height+80});await fit(frame);await complete(frame);}
    await page.setViewportSize({width:960,height:620});
   }
   await page.getByRole('button',{name:'Next',exact:true}).click();await page.getByRole('button',{name:'Back',exact:true}).click();await complete(frame);
   assert.equal(await frame.locator('[data-manager-lifecycle]').getAttribute('data-ai-classified'),role==='admin'?'true':'false');
   if(role==='admin'){await frame.locator('[data-lifecycle-classify]').click();assert.equal(await frame.locator('[data-manager-lifecycle]').getAttribute('data-ai-classified'),'false');await complete(frame);const collapsed=await frame.locator('[data-lifecycle-step]').first().evaluate(el=>el.getBoundingClientRect().height);assert(collapsed<160,'turning classification off restores compact cards');}
   await page.getByRole('button',{name:'End',exact:true}).click();await frame.getByText('This section session has ended.').waitFor();
   await page.getByRole('button',{name:'New visit',exact:true}).click();await frame.locator('[data-lifecycle-phase="playing"]').waitFor();await context.close();
  }
  console.log('Lifecycle: eight readable one-line cards; one automatic reveal; cached, interrupted and evicted revisits stay static; only actual Admin can classify six AI-assisted stages; new visits and termination passed.');
 }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
