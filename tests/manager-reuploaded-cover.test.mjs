import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {Window} from 'happy-dom';
const original='course-content/imported/500c7192-961d-4e41-9917-9b9f85f0b667/98694749-2879-46e2-82bd-03fd27f23c5e/0242893b-b5f3-4036-8cfb-efc903434327.js';
const imageBytes=uri=>uri.startsWith('data:image/svg+xml;base64,')?Buffer.from(uri.split(',')[1],'base64').toString('utf8').replaceAll('\r\n','\n'):uri;
function lesson(file){
 const window=new Window({settings:{enableJavaScriptEvaluation:true,suppressInsecureJavaScriptEnvironmentWarning:true}});
 // This DOM-only regression uses Playwright separately for actual layout bounds.
 window.Range.prototype.getBoundingClientRect ||= function(){return window.document.body.getBoundingClientRect();};
 window.Range.prototype.getClientRects ||= function(){return [];};
 if(!window.document.fonts)Object.defineProperty(window.document,'fonts',{value:{ready:Promise.resolve()}});
 window.eval('var module={exports:{}};var exports=module.exports;'+fs.readFileSync(file,'utf8')+';window.slides=module.exports.default;');
 return {window,slides:window.slides,show(n){const node=window.slides[n-1]();window.document.body.replaceChildren(node);return node;},async close(){window.dispatchEvent(new window.Event('pagehide'));await window.happyDOM.close();}};
}
test('reuploaded Manager cover changes only its audience and removes the two requested subtitle lines',async()=>{
 const before=lesson(original),after=lesson('course-content/ai-for-managers/reuploaded/section1.js');
 try{
  assert.equal(after.slides.length,23);assert.equal(before.slides.length,38);
  const old=before.show(1),cover=after.show(1);
  assert.equal(cover.querySelector('h1').textContent,'Applied Agentic AIfor Managers');
  assert.equal(cover.querySelector('h2'),null);assert.equal(cover.querySelector('p'),null);
  assert.equal(cover.querySelectorAll('[data-team-executive]').length,1);
  assert.deepEqual([...cover.querySelectorAll('[data-team-level]')].map(node=>node.textContent),['C-LEVEL','MANAGERS','TEAMS']);
  assert.equal(cover.querySelectorAll('[data-team-manager]').length,2);
  assert.equal(cover.querySelectorAll('[data-team-employee]').length,6);
  assert.equal(cover.querySelectorAll('[data-team-signals] path').length,8);
  assert.equal(cover.querySelector('img').src,old.querySelector('img').src);
  assert.deepEqual([...cover.querySelectorAll('[data-cover-tool]')].map(node=>node.getAttribute('data-cover-tool')),['apps-script','sheets','gemini','chatgpt','claude']);
  assert.equal(cover.querySelectorAll('[data-cover-tool-base]').length,0);
  assert.equal(cover.querySelectorAll('[data-tool-circle]').length,5);
  assert.equal(cover.querySelectorAll('[role=tooltip]').length,5);
  assert.equal(cover.querySelector('[data-cover-tools] [title]'),null);
  const icons=JSON.parse(fs.readFileSync('course-content/ai-for-managers/reuploaded/tool-icons.json','utf8'));
  const official=JSON.parse(fs.readFileSync('course-content/advanced-business-analytics/assets/official-icons.json','utf8'));
  for(const node of cover.querySelectorAll('[data-cover-tool]')){const key=node.getAttribute('data-cover-tool'),uri=node.querySelector('img').src;assert.equal(createHash('sha256').update(Buffer.from(uri.split(',')[1],'base64')).digest('hex'),official[key].sha256);assert.equal(uri,icons[key].src);assert.equal(node.querySelector('[role=tooltip] strong').textContent,icons[key].label);}
  assert.equal(cover.getAttribute('data-preserve-original'),'true');
  for(let n=2;n<=38;n++){
   if(n===3||n===7||n===9||n===12||n===13||n===14||n===16||n===17||n===19||n===21||n===26||n===28||n===30||n===32||n===33||n===35)continue;
   const previousDisplay=n<3?n:n===4?3:n<7?n:n===8?7:n>=22?n-7:n>=20?n-6:n>=18?n-5:n>=17?n-4:n>=13?n-3:n-2;
   const shifted=previousDisplay-(n>=15?2:0),display=shifted-(n>=27?1:0)-(n>=29?1:0)-(n>=31?1:0)-(n>=34?2:0)-(n>=36?1:0);
   const a=before.show(n),b=after.show(display);
   if(n===27){assert.ok(b.querySelector('h1'),'Current authorization heading missing: '+b.textContent.slice(0,200));assert.ok(a.querySelector('h1'),'Legacy authorization heading missing');const title='Chạy lần đầu cần cấp quyền';assert.equal(display,17);assert.equal(b.querySelector('h1').textContent,title);assert.ok(b.querySelector('[data-authorize-help]'));a.querySelector('h1').textContent=title;}
   if(n===25){assert.equal(display,16);assert.ok(b.querySelector('[data-manager-deploy-flow]'));assert.equal(b.querySelectorAll('[data-deploy-step]').length,6);assert.ok(b.querySelector('[data-emergency-trigger]'));continue;}
   if(n===29){assert.equal(display,18);assert.ok(b.querySelector('[data-manager-test-flow]'));assert.ok(b.querySelector('[data-test-success]'));assert.ok(b.querySelector('[data-test-failure]'));assert.equal(b.querySelectorAll('[data-os]').length,2);continue;}
   if(n===31){assert.equal(display,19);assert.equal(b.querySelector('h1').textContent,'Cải tiến bằng genAI');assert.equal(b.querySelectorAll('[data-improve-card]').length,6);assert.equal(b.querySelectorAll('[data-style-trigger]').length,2);assert.equal(b.querySelector('[data-style-trigger=dashboard]').getAttribute('aria-haspopup'),'dialog');continue;}
   if(n===34){assert.equal(display,20);assert.equal(b.querySelector('[data-manager-iterate]').getAttribute('data-manager-iterate'),'loop');continue;}
   if(n===36){assert.equal(display,21);assert.ok(b.querySelector('[data-manager-lab-end]'));assert.equal(b.querySelectorAll('[data-lab-end-trigger]').length,2);continue;}
   if(n===37){assert.equal(display,22);assert.ok(b.querySelector('[data-manager-apply-idea]'));assert.equal(b.querySelectorAll('[data-apply-card]').length,3);assert.ok(b.querySelector('[data-apply-suggestion]'));continue;}
   if(n===38){assert.equal(display,23);assert.ok(b.querySelector('[data-manager-work][data-eiu-showcase]'));assert.equal(b.querySelectorAll('input').length,3);continue;}
   if(n===24){const title='Tạo các file theo đúng hướng dẫn';assert.equal(display,15);assert.equal(b.querySelector('h1').textContent,title);assert.equal(b.querySelector('[data-file-instruction-emphasis]').textContent,'đúng hướng dẫn');a.querySelector('h1').textContent=title;}
   if(n===23){assert.equal(display,14);assert.ok(b.querySelector('[data-manager-apps-script]'));assert.equal(b.querySelector('h1').textContent,'Google Apps Script (GAS)');assert.equal(b.querySelector('[data-apps-script-link]').getAttribute('target'),'_blank');continue;}
   if(n===20){assert.equal(b.querySelector('[data-manager-prompt]').getAttribute('data-manager-prompt'),'intro');assert.equal(b.querySelector('[data-prompt-trigger]').getAttribute('aria-haspopup'),'dialog');continue;}
   if(n===22){assert.equal(b.querySelector('h1').textContent,'Ví dụ Prompt');assert.equal(b.querySelectorAll('[role=tab]').length,8);assert.ok(b.querySelector('[data-copy-prompt=preview]'));assert.equal(b.querySelector('[data-copy-prompt=all]'),null);assert.equal(b.querySelector('[data-copy-prompt=section]'),null);continue;}
   if(n===18){assert.equal(b.querySelector('h1').textContent,'Các thành phần của web app');assert.equal(b.querySelectorAll('[data-requirements-module]').length,6);assert.deepEqual([...b.querySelectorAll('[data-requirements-module]')].map(node=>node.getAttribute('data-requirements-module')),['login','permissions','request','approval','dashboard','data']);continue;}
   if(n===15){assert.equal(b.querySelector('h1').textContent,'Vai trò của GenAI');a.querySelector('h1').textContent='Vai trò của GenAI';assert.equal(b.querySelector('[data-role-base]').textContent,a.querySelector('[data-section-one-canvas]').textContent);assert.equal(b.querySelector('[data-role-note-trigger]').getAttribute('aria-haspopup'),'dialog');assert.equal(b.querySelector('[data-role-note-trigger]').textContent,'Lưu ý!');continue;}
   if(n===11){assert.ok(b.querySelector('[data-manager-flow]'));assert.equal(b.querySelectorAll('[data-flow-step]').length,3);assert.deepEqual([...b.querySelectorAll('[data-flow-step="1"] img')].map(img=>img.alt),['Claude','ChatGPT','Gemini']);assert.deepEqual([...b.querySelectorAll('[data-tool-link]')].map(link=>[link.getAttribute('href'),link.getAttribute('target'),link.getAttribute('rel')]),['https://claude.ai/','https://chatgpt.com/','https://gemini.google.com/','https://docs.google.com/spreadsheets/','https://script.google.com/home'].map(url=>[url,'_blank','noopener noreferrer']));assert.ok(b.querySelector('[data-flow-app]'));assert.ok(!b.textContent.includes('Business Web App Demo'));continue;}
   if(n===10){assert.ok(b.querySelector('[data-manager-lab]'));assert.equal(b.querySelector('h1').textContent,'XÂY DỰNG WEB APP NỘI BỘ');assert.equal(b.querySelector('[data-workspace-toggle]').getAttribute('aria-expanded'),'false');assert.equal(b.querySelectorAll('[data-workspace-tool]').length,0);assert.ok(!b.textContent.includes('Web App Demo'));assert.ok(!b.textContent.includes('Hosting'));continue;}
   if(n===8){const base=b.querySelector('[data-architecture-base]');assert.ok(base);assert.equal(base.textContent,a.querySelector('[data-section-one-canvas]').textContent);assert.equal(b.querySelector('[data-example-trigger]').getAttribute('aria-haspopup'),'dialog');continue;}
   if(n===2){assert.equal(b.querySelector('[data-note-trigger]').getAttribute('aria-haspopup'),'dialog');assert.deepEqual([...b.querySelectorAll('[data-outcome-card] strong')].map(n=>n.textContent),[...a.querySelectorAll('strong')].map(n=>n.textContent));continue;}
   if(n===4){
    const ideas=JSON.parse(fs.readFileSync('course-content/ai-for-managers/reuploaded/ideas-data.json','utf8'));
    assert.equal(b.querySelector('h1').textContent,'Một vài ý tưởng cho cấp quản lý');
    assert.equal(b.querySelectorAll('[data-manager-idea]').length,8);
    assert.deepEqual([...b.querySelectorAll('[data-manager-idea] strong')].map(node=>node.textContent),ideas.map(item=>item.title));
    assert.ok(!b.querySelector('[data-manager-ideas]').textContent.includes('Đăng ký môn học'));
    continue;
   }
   if(n===6){assert.ok(b.querySelector('[data-manager-lifecycle]'));assert.equal(b.querySelectorAll('[data-lifecycle-step]').length,8);assert.deepEqual([...b.querySelectorAll('[data-lifecycle-step] h2')].map(node=>node.textContent),['Vấn đề doanh nghiệp','Phân tích yêu cầu','Thiết kế & phát triển','Kiểm thử','Triển khai','Thu thập phản hồi','Quyết định hướng xử lý','Cải tiến']);assert.equal(b.querySelectorAll('button').length,0);continue;}
   const comparable=b.querySelector('[data-offline-canvas] > div').cloneNode(true);for(const style of comparable.querySelectorAll('[data-manager-titles] > style,[data-file-help],[data-authorize-help]'))style.remove();const text=comparable.textContent;
   if(n===3){assert.ok(b.querySelector('[data-practical-goal]').textContent.includes('Hiểu được nhu cầu thực tế'));}
   assert.equal(n===3?text.replace('Hiểu được nhu cầu thực tế',''):text,a.querySelector('[data-offline-canvas] > div').textContent,`slide ${n} content preserved`);
   assert.deepEqual([...b.querySelectorAll('img')].map(img=>imageBytes(img.src)),[...a.querySelectorAll('img')].map(img=>imageBytes(img.src)),`slide ${n} images preserved`);
   assert.deepEqual([...b.querySelectorAll('button:not([data-file-help]):not([data-authorize-help])')].map(el=>el.textContent),[...a.querySelectorAll('button')].map(el=>el.textContent),`slide ${n} controls preserved`);
   assert.deepEqual([...b.querySelectorAll('a')].map(el=>[el.href,el.download]),[...a.querySelectorAll('a')].map(el=>[el.href,el.download]),`slide ${n} downloads preserved`);
  }
 }finally{await before.close();await after.close();}
});
