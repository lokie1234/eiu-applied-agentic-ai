const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
async function main(){
 fs.mkdirSync('.tmp/manager-recap-qa',{recursive:true});let browser=await chromium.launch(browserOptions());const results=[];
 try{for(const [width,height] of [[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of [undefined,'']){
  if(width===1920){await browser.close();browser=await chromium.launch(browserOptions());}
  const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  const {frame,total,show}=await createOfflinePlayer(page,fs.readFileSync('course-content/ai-for-managers/section2/section2.js','utf8'),template);assert.equal(total,18);
  await show(2);await frame.locator('[data-manager-recap]').waitFor();await page.waitForTimeout(800);assert.equal(await frame.locator('h1').innerText(),'Nhìn lại Section 1');assert.equal(await frame.locator('[data-recap-card]').count(),3);
  if(width===1920){await page.bringToFront();await page.evaluate(()=>{const b=document.createElement('button');b.textContent='Fullscreen QA';b.style='position:fixed;top:0;right:0;z-index:9999';b.onclick=()=>document.documentElement.requestFullscreen();document.body.append(b);});await page.getByRole('button',{name:'Fullscreen QA'}).click();await page.waitForFunction(()=>!!document.fullscreenElement);}
  const issues=await frame.locator('[data-manager-recap]').evaluate(root=>{const b=root.getBoundingClientRect(),issues=[];for(const el of root.querySelectorAll('h1,[data-recap-card],strong')){const r=el.getBoundingClientRect();if(r.left<b.left||r.right>b.right||r.top<b.top||r.bottom>b.bottom)issues.push('outside canvas');if(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+2)issues.push('overflow: '+el.tagName+' '+el.textContent);if(el.tagName==='STRONG'){const range=document.createRange();range.selectNodeContents(el);const lines=[...range.getClientRects()].filter(r=>r.width>0);if(lines.length!==1)issues.push('unexpected text wrapping');}}if(document.documentElement.scrollWidth>innerWidth+1||document.documentElement.scrollHeight>innerHeight+1)issues.push('outer scroll');if(document.querySelector('#root').classList.contains('eiu-template'))issues.push('duplicate template');return issues;});assert.deepEqual(issues,[]);
  if(width===960&&template===undefined)await page.screenshot({path:'.tmp/manager-recap-qa/recap.png'});
  await show(3);assert.equal(await frame.locator('h1').innerText(),'Từ yêu cầu đến prompt hoàn chỉnh');await show(1);assert.match(await frame.locator('h1').innerText(),/Web App/);await show(2);assert.equal(await frame.locator('[data-recap-card]').count(),3);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);if(width===1920)await page.evaluate(()=>document.exitFullscreen());await context.close();results.push({width,height,template:template===undefined?'on':'off'});
 }}finally{await browser.close();}
 fs.writeFileSync('.tmp/manager-recap-qa/report.json',JSON.stringify(results,null,2));console.log('Recap slide: 8 viewport/template runs passed; one-line text, adjacent navigation, fullscreen, offline.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
