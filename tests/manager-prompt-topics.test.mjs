import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {topicPromptParts,resolveTopicPrompt} from '../course-content/ai-for-managers/reuploaded/prompt-topics.mjs';

const folder='course-content/ai-for-managers/reuploaded/';
const {sections}=JSON.parse(fs.readFileSync(folder+'prompt-data.json','utf8'));
const {topics,baseline}=JSON.parse(fs.readFileSync(folder+'prompt-topics.json','utf8'));

test('eight web app topics vary only explicit business labels and examples, keeping the same operating logic',()=>{
  assert.equal(topics.length,8);
  assert.equal(new Set(topics.map(topic=>topic.id)).size,8);
  assert.deepEqual(topics.map(t=>t.label),['Xin nghỉ phép','Báo cáo sự cố','Đặt xe','Quản lý chấm công','Phê duyệt nội dung','Đánh giá thử việc','Theo dõi công việc','Báo cáo kết quả']);
  const allowed=['appName','categoryLabel','titleLabel','detailsLabel','categoryExamples','exampleRequest'];
  for(const topic of topics){
    assert.deepEqual(Object.keys(topic.values).sort(),[...allowed].sort());
    for(const section of sections){
      const parts=topicPromptParts(section.prompt,topic.values,baseline);
      const result=resolveTopicPrompt(section.prompt,topic.values,baseline);
      assert.equal(result,parts.map(part=>part.text).join(''));
      assert(!result.includes('{{'));
      assert(!/leaveType|days,|leaveBalance/.test(result));
      assert.deepEqual(parts.filter(part=>!part.changed&& !Object.values(baseline).includes(part.text)),topicPromptParts(section.prompt,baseline,baseline).filter(part=>!Object.values(baseline).includes(part.text)));
      assert(parts.filter(part=>part.changed).every(part=>Object.values(topic.values).includes(part.text)));
      if(['technology','permissions','dashboard','interface','delivery'].includes(section.id))assert.equal(result,section.prompt,'shared logic stays byte-identical');
      if(section.id==='goal')assert.equal(parts.filter(part=>part.changed).length,2);
    }
  }
  assert.match(sections.find(s=>s.id==='data').prompt,/category, title, details, startDate, endDate, reason/);
  assert.match(sections.find(s=>s.id==='delivery').prompt,/code.gs/);
  assert.match(sections.find(s=>s.id==='delivery').prompt,/Index.html/);
});

test('topic substitution rejects unknown tokens and renders values as text without recursive substitution',()=>{
  assert.throws(()=>resolveTopicPrompt('{{unknown}}',{},{}),/Unknown prompt topic token/);
  assert.equal(resolveTopicPrompt('App: {{appName}}',{appName:'<b>{{other}}</b>'},{appName:'General'}),'App: <b>{{other}}</b>');
});
