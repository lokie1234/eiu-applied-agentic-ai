const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const {browserOptions,createOfflinePlayer}=require('./lib/offline-player-qa.cjs');
async function main(){
 const browser=await chromium.launch(browserOptions());let checks=0;
 try{for(const [width,height] of [[960,540],[1280,720]])for(const template of [undefined,'']){
  const context=await browser.newContext({viewport:{width,height},offline:true,reducedMotion:'reduce'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const {frame,total,show}=await createOfflinePlayer(page,fs.readFileSync('course-content/ai-for-managers/reuploaded/section1.js','utf8'),template);assert.equal(total,23);
  await show(2);const text=frame.locator('[data-outcome-card] strong').first();await frame.evaluate(()=>getSelection()?.removeAllRanges());await text.dblclick();assert.equal(await frame.evaluate(()=>getSelection()?.toString()),'');assert.equal(await text.evaluate(n=>getComputedStyle(n).userSelect),'none');
  await frame.locator('[data-note-trigger]').click();await frame.getByRole('dialog').waitFor();await frame.getByRole('dialog').getByRole('button').first().click();assert.equal(await frame.getByRole('dialog').count(),0);
  await show(13);await frame.evaluate(()=>{window.selectionCopies=[];document.execCommand=command=>{if(command!=='copy')return false;window.selectionCopies.push(document.activeElement.value);return true;};});
  await frame.locator('[data-copy-prompt=preview]').click();const review=frame.locator('[data-prompt-review]');await review.waitFor();
  await review.locator('button').all().then(async buttons=>{for(const button of buttons){if((await button.textContent()).includes('Sao chép toàn bộ')){await button.click();return;}}throw Error('Missing full prompt copy');});
  const copied=await frame.evaluate(()=>window.selectionCopies.at(-1));assert.ok(copied?.length>1000);assert.ok(copied.includes('setup()'));assert.ok(copied.includes('Index.html'));
  await show(22);await frame.locator('[data-apply-suggestion]').click();const field=frame.locator('[data-apply-dialog] textarea').first();await field.fill('Quản lý kho nội bộ');await field.selectText();assert.equal(await field.evaluate(n=>getComputedStyle(n).userSelect),'text');assert.equal(await field.inputValue(),'Quản lý kho nội bộ');assert.ok(await field.evaluate(n=>n.selectionEnd>n.selectionStart));
  for(const n of [16,19,23]){await show(n);const heading=frame.locator('h1').first();await heading.waitFor();assert.equal(await heading.evaluate(n=>getComputedStyle(n).userSelect),'none');}
  assert.deepEqual(errors,[]);checks++;await context.close();
 }}finally{await browser.close();}
 console.log(`Section 1: ${checks} offline viewport/template runs; double-click selection disabled, dialogs/copy/editable fields preserved.`);
}
main().catch(e=>{console.error(e);process.exitCode=1;});
