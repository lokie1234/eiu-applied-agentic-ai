// Focused full-section acceptance using the unchanged Windows player runtime.
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright'),{browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
async function main(){
 const coverOnly=process.env.MANAGER_S2_COVER_ONLY==='1';const firstCover=coverOnly&&process.env.MANAGER_COVER_SECTION==='1';
 const out='.tmp/manager-section2-qa';fs.mkdirSync(out,{recursive:true});const report=[],failures=[];
 let browser=await chromium.launch(browserOptions());
 try{for(const [width,height] of [[960,540],[1280,720],[1428,804],[1920,1080]])for(const template of [undefined,'']){
  if(width===1920){await browser.close();browser=await chromium.launch(browserOptions());}
  const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce',acceptDownloads:true});
  const page=await context.newPage();const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  const {frame,total,show}=await createOfflinePlayer(page,fs.readFileSync(firstCover?'course-content/ai-for-managers/reuploaded/section1.js':'course-content/ai-for-managers/section2/section2.js','utf8'),template);assert.equal(total,firstCover?23:18);
  const bounds=async(label)=>{const issues=await frame.evaluate(()=>{
   const root=document.querySelector('.s2-root,[data-section-two-cover],[data-manager-cover],[data-manager-recap]'),modal=root.querySelector('.s2-modal'),area=(modal||root).getBoundingClientRect(),issues=[];
   const nodes=[...(modal||root).querySelectorAll('h1,h2,h3,p,button,li,select,textarea,a,.s2-footer,.s2-topline')];
   for(const n of nodes){if(!modal&&n.closest('[inert]'))continue;const r=n.getBoundingClientRect();if(!r.width||!r.height)continue;if(r.left<area.left-1||r.right>area.right+1||r.top<area.top-1||r.bottom>area.bottom+1)issues.push(`${n.tagName}:${n.textContent.slice(0,55)} outside ${modal?'dialog':'canvas'}`);if(n.scrollHeight>n.clientHeight+2&&!['TEXTAREA','SELECT'].includes(n.tagName))issues.push(`${n.tagName}: internal overflow ${n.textContent.slice(0,40)}`);}
   for(const n of [root,...root.querySelectorAll('*')]){if(n.scrollLeft>1)issues.push('horizontal scroll offset: '+n.className);}
   const heading=root.querySelector('h1'),footer=root.querySelector('.s2-footer');if(!modal){if(heading.scrollWidth>heading.clientWidth+1)issues.push('title too wide');}
   if(document.documentElement.scrollWidth>innerWidth+1||document.documentElement.scrollHeight>innerHeight+1)issues.push('outer scroll');
   const player=document.querySelector('#root');if(player.classList.contains('eiu-template'))issues.push('second template frame');
   return issues;});if(issues.length)failures.push({width,height,template:template===undefined?'on':'off',label,issues});};
  for(let n=1;n<=(coverOnly?1:total);n++){await show(n);await frame.locator('.s2-root h1,[data-section-two-cover] h1,[data-manager-cover] h1,[data-manager-recap] h1').waitFor();await frame.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0));if(n===1)await page.waitForTimeout(800);await bounds('slide '+n);assert.equal(await frame.locator('.s2-topline').count(),0);
   if(n===1){assert.equal(await frame.locator('[data-staff-member]').count(),6);assert.equal(await frame.locator('[data-system-module]').count(),6);assert.equal(await frame.locator('[data-manager-team] text').count(),0);assert.equal(await frame.locator('[data-executive-icon]').count(),1);const escaped=await frame.locator('[data-manager-team] text,[data-staff-member] circle').evaluateAll(nodes=>{const r=document.querySelector('[data-section-two-cover],[data-manager-cover]').getBoundingClientRect();return nodes.some(n=>{const b=n.getBoundingClientRect();return b.top<r.top||b.bottom>r.bottom||b.left<r.left||b.right>r.right;});});assert.equal(escaped,false);}
   if(width===960&&template===undefined){
    const buttons=frame.locator('.s2-body button');const count=await buttons.count();
    for(let i=0;i<count;i++){const button=buttons.nth(i),label=await button.innerText();if(/Tải |SKILL gốc/.test(label))continue;await button.click();const dialog=frame.getByRole('dialog');if(await dialog.count()){
     await bounds(`${n}: ${label}`);
     const tabs=dialog.locator('nav button,.s2-tabs button,.s2-stepper button');for(let j=0;j<await tabs.count();j++){await tabs.nth(j).click();await bounds(`${n}: ${label} part ${j}`);}
     await frame.getByRole('button',{name:'Đóng',exact:true}).click();
    }}
    await page.screenshot({path:`${out}/${firstCover?'section1-':''}slide-${String(n).padStart(2,'0')}.png`});
   }
  }
  if(!coverOnly&&width===960&&template===undefined){
   await show(6);await frame.getByRole('button',{name:'Toàn bộ prompt',exact:true}).click();await frame.evaluate(()=>{document.execCommand=()=>{window.__copied=document.querySelector('textarea')?.value;return true;};});await frame.getByRole('button',{name:'Sao chép toàn bộ 10 phần'}).click();assert.match(await frame.evaluate(()=>window.__copied),/10\. /);await frame.getByRole('button',{name:'Đóng',exact:true}).click();
   await show(13);await frame.getByRole('button',{name:'Thử chọn bộ lọc & sao chép prompt'}).click();await frame.getByLabel('Mã yêu cầu',{exact:true}).selectOption('Search');await frame.getByRole('button',{name:'Sao chép prompt',exact:true}).click();assert.match(await frame.evaluate(()=>window.__copied),/Search/);await show(14);await show(13);assert.equal(await frame.getByLabel('Mã yêu cầu',{exact:true}).inputValue(),'Search');await frame.getByRole('button',{name:'Đóng',exact:true}).click();
   await show(16);for(const [name,original] of [['Tải SKILL.md','course-content/ai-for-managers/section2/excel-skill.md'],['Tải bộ SKILL .zip',null]]){const pending=page.waitForEvent('download');await frame.getByRole('button',{name,exact:true}).click();const file=await pending,bytes=fs.readFileSync(await file.path());if(original)assert.deepEqual(bytes,fs.readFileSync(original));else{const zip=await require('jszip').loadAsync(bytes);assert.equal(await zip.file('business-data-schema-review/SKILL.md').async('string'),fs.readFileSync('course-content/ai-for-managers/section2/excel-skill.md','utf8'));}}
   await show(17);await frame.getByRole('button',{name:'Tạo prompt cho SKILL của bạn'}).click();await frame.getByLabel('Quy trình bạn muốn đóng gói').fill('Kiểm tra báo cáo tháng');await frame.getByRole('button',{name:'Sao chép prompt',exact:true}).click();assert.match(await frame.evaluate(()=>window.__copied),/Kiểm tra báo cáo tháng/);await frame.getByRole('button',{name:'Đóng',exact:true}).click();
  }
  fs.writeFileSync(path.join(out,'failures.json'),JSON.stringify(failures,null,2));
  if(width===1920){await page.bringToFront();await page.evaluate(()=>{const b=document.createElement('button');b.textContent='Fullscreen QA';b.style.cssText='position:fixed;top:0;right:0;z-index:9999';b.onclick=()=>document.documentElement.requestFullscreen();document.body.append(b);});await page.getByRole('button',{name:'Fullscreen QA'}).click();await page.waitForFunction(()=>!!document.fullscreenElement);await show(coverOnly?1:10);await bounds('actual fullscreen');await page.evaluate(()=>document.exitFullscreen());}
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);report.push({width,height,template:template===undefined?'on':'off',slides:total,errors,requests});await context.close();
 }
 }finally{await browser.close();}
 fs.writeFileSync(path.join(out,coverOnly?(firstCover?'section1-cover-report.json':'cover-report.json'):'report.json'),JSON.stringify({report,failures},null,2));console.log(JSON.stringify({runs:report.length,failures},null,2));assert.equal(failures.length,0,'Content bounds failed; see QA report');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
