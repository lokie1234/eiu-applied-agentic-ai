import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const section='98694749-2879-46e2-82bd-03fd27f23c5e',course='500c7192-961d-4e41-9917-9b9f85f0b667';
function fixture({teacher=false,admin=false,allowed=true,fail=false,terminated=false}={}){
 const rows=[],state={signals:0,writes:0},identity={sessionId:'signed-session',name:'Manager',email:null,information:{department:'Operations'}};
 const access={isActive:true,isAdmin:admin,learnerIdentity:identity,courses:[{id:course,title:'Applied Agentic AI'}],sections:[{id:section,courseId:course,sectionKey:'manager-section1',title:'Section 1',canFacilitate:teacher}]};
 const db={from(table){assert.equal(table,'access_audit_logs');let selected=[...rows],deleting=false,selectedFields='';const result=()=>{if(fail)return{error:Error('storage failed')};if(deleting){for(const row of selected)rows.splice(rows.indexOf(row),1);if(selected.length)state.writes++;}return{data:selected,count:selected.length};};const q={select(fields){selectedFields=fields;return q;},eq(key,value){selected=selected.filter(r=>key==='id'?String(r[key])===String(value):r[key]===value);return q;},contains(key,values){selected=selected.filter(r=>Object.entries(values).every(([k,v])=>r[key][k]===v));return q;},gt(key,value){selected=selected.filter(r=>Number(r[key])>Number(value));return q;},lte(key,value){selected=selected.filter(r=>Number(r[key])<=Number(value));return q;},order(key,{ascending=true}={}){selected.sort((a,b)=>(Number(a[key])-Number(b[key]))*(ascending?1:-1));return q;},limit(count){selected=selected.slice(0,count);return q;},delete(){deleting=true;return q;},maybeSingle:async()=>{const r=result();if(selectedFields==='id'&&state.afterSnapshot){const hook=state.afterSnapshot;delete state.afterSnapshot;hook(rows);}return{...r,data:r.data?.[0]||null};},insert(row){state.writes++;if(!fail)rows.push({...row,id:Math.max(0,...rows.map(r=>r.id))+1,created_at:'2026-11-28T06:00:00Z'});return q;},then(resolve){resolve(result());}};return q;}};
 const deps={'next/server':{NextResponse:Response},'@/lib/auth/currentUser':{currentUserAccess:async()=>access},'@/lib/supabase/server':{getSupabaseAdmin:()=>db},'@/lib/sectionTermination':{readSectionTermination:async()=>state.terminationId?{id:state.terminationId}:terminated?{id:1}:null},'@/lib/security/rateLimit':{consumeRateLimit:async()=>({allowed,retry_after:60})},'@/lib/realtime/publish':{notifyRealtime(){assert.ok(state.writes);state.signals++;}},'@/lib/showcaseImage':{readShowcaseBytes:async request=>Buffer.from(await request.arrayBuffer()),ShowcaseInputError:class extends Error{}}};
 const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/api/sections/[id]/ideas/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:name=>deps[name],URL,console:{error(){}},Buffer});
 const context={params:Promise.resolve({id:section})},request=(body,origin='https://lesson.test')=>new Request(`https://lesson.test/api/sections/${section}/ideas`,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
 return {api:exports,context,request,rows,state,access};
}
test('ideas bind signed identity and actual scope, store once, then signal; manager teacher board is private',async()=>{
 const f=fixture();const result=await f.api.POST(f.request({idea:'  Reduce approval time  ',name:'Fake',sectionId:'other',courseId:'other'}),f.context);assert.equal(result.status,200);assert.equal(f.rows.length,1);assert.equal(f.state.signals,1);const saved=f.rows[0];assert.equal(saved.course_id,course);assert.equal(saved.details.sectionId,section);assert.equal(saved.details.sessionId,'signed-session');assert.equal(saved.details.name,'Manager');assert.equal(saved.details.email,null);assert.equal(saved.details.idea,'Reduce approval time');assert.equal(saved.details.submissionStorage,'audit');
 assert.equal((await f.api.GET(f.request({}),f.context)).status,403);f.access.sections[0].canFacilitate=true;
 f.rows.push({...saved,id:2,details:{...saved.details,sectionId:'foreign'}});
 const list=await(await f.api.GET(f.request({}),f.context)).json();assert.equal(list.items.length,1);assert.deepEqual(Object.keys(list.items[0]).sort(),['id','idea','name','submittedAt']);
 assert.equal((await f.api.POST(f.request({idea:'Teacher cannot submit'}),f.context)).status,403);
});
test('ideas reject foreign access/origin, whitespace, over-limit text and throttling without writes or signals',async()=>{
 const f=fixture();for(const idea of ['', '   ','x'.repeat(501),123])assert.equal((await f.api.POST(f.request({idea}),f.context)).status,400);
 assert.equal((await f.api.POST(f.request({idea:'valid'},'https://evil.test'),f.context)).status,403);
 assert.equal((await f.api.POST(f.request({idea:'valid'}),{params:Promise.resolve({id:'foreign'})})).status,403);
 assert.equal(f.rows.length,0);assert.equal(f.state.signals,0);
 const throttled=fixture({allowed:false});assert.equal((await throttled.api.POST(throttled.request({idea:'valid'}),throttled.context)).status,429);assert.equal(throttled.rows.length,0);
 const failed=fixture({fail:true});assert.equal((await failed.api.POST(failed.request({idea:'valid'}),failed.context)).status,500);assert.equal(failed.state.signals,0);
});
test('termination hides earlier board records without deleting report history',async()=>{const f=fixture({terminated:true});await f.api.POST(f.request({idea:'Saved before termination'}),f.context);f.access.sections[0].canFacilitate=true;const list=await(await f.api.GET(f.request({}),f.context)).json();assert.equal(list.items.length,0);assert.equal(f.rows.length,1);});

test('only a real administrator permanently deletes exactly the selected scoped idea, then publishes the revision',async()=>{
 const f=fixture();await f.api.POST(f.request({idea:'Remove this idea'}),f.context);const own=f.rows[0];
 f.rows.push({...own,id:2,details:{...own.details,sectionId:'foreign'}},{...own,id:3,action:'SHOWCASE_SUBMITTED'},{...own,id:4,details:{...own.details,submissionStorage:'other'}});
 const request=(id,origin)=>new Request(f.request({}).url,{method:'DELETE',headers:{origin:origin||'https://lesson.test'},body:JSON.stringify({id})});
 assert.equal((await f.api.DELETE(request('1'),f.context)).status,403);f.access.sections[0].canFacilitate=true;assert.equal((await f.api.DELETE(request('1'),f.context)).status,403);
 const teacher=await(await f.api.GET(f.request({}),f.context)).json();assert.equal(teacher.canDelete,false);assert.equal(teacher.items[0].name,'Manager');
 f.access.isAdmin=true;assert.equal((await(await f.api.GET(f.request({}),f.context)).json()).canDelete,true);
 assert.equal((await f.api.DELETE(request('1','https://evil.test'),f.context)).status,403);
 for(const id of ['2','3','4','999'])assert.equal((await f.api.DELETE(request(id),f.context)).status,404);
 assert.equal((await f.api.DELETE(request('1'),{params:Promise.resolve({id:'foreign'})})).status,403);
 for(const id of ['', '0','-1','1 OR 1=1',1])assert.equal((await f.api.DELETE(request(id),f.context)).status,400);
 const removed=await f.api.DELETE(request('1'),f.context);assert.equal(removed.status,200);assert.equal((await removed.json()).deletedId,'1');assert.deepEqual(f.rows.map(r=>r.id),[2,3,4]);assert.equal(f.state.signals,2);
 assert.equal((await f.api.DELETE(request('1'),f.context)).status,404);
});

test('a failed or rate-limited delete never acknowledges success or notifies realtime',async()=>{
 for(const options of [{fail:true},{allowed:false}]){const f=fixture({admin:true,...options});f.rows.push({id:1,action:'IDEA_SUBMITTED',course_id:course,details:{courseId:course,sectionId:section,submissionStorage:'audit'}});const response=await f.api.DELETE(new Request(f.request({}).url,{method:'DELETE',body:JSON.stringify({id:'1'})}),f.context);assert.equal(response.status,options.fail?500:429);assert.equal(f.rows.length,1);assert.equal(f.state.signals,0);}
});

test('repeated and concurrent sends update one stable card per signed session without erasing report history',async()=>{
 const f=fixture();await f.api.POST(f.request({idea:'First draft'}),f.context);
 f.access.learnerIdentity.sessionId='another-session';await f.api.POST(f.request({idea:'Same name, another learner'}),f.context);
 f.access.learnerIdentity.sessionId='signed-session';
 await Promise.all(['Second draft','Final draft'].map(idea=>f.api.POST(f.request({idea}),f.context)));
 f.access.isAdmin=true;const list=await(await f.api.GET(f.request({}),f.context)).json();
 assert.equal(list.items.length,2);assert.equal(list.items[0].id,'1');assert.equal(list.items[0].idea,f.rows.at(-1).details.idea);
 assert.equal(list.items[1].id,'2');assert.equal(list.items[1].idea,'Same name, another learner');assert.equal(f.rows.length,4);
});

test('more than one page of revisions retains the first card ID and latest content',async()=>{
 const f=fixture({admin:true});for(let id=1;id<=1002;id++)f.rows.push({id,action:'IDEA_SUBMITTED',course_id:course,created_at:'2026-11-28T06:00:00Z',details:{courseId:course,sectionId:section,submissionStorage:'audit',sessionId:'signed-session',name:'Manager',idea:`Revision ${id}`}});
 const list=await(await f.api.GET(f.request({}),f.context)).json();assert.equal(list.items.length,1);assert.equal(list.items[0].id,'1');assert.equal(list.items[0].idea,'Revision 1002');assert.equal(f.rows.length,1002);
});

test('single-card deletion removes its current revisions but preserves another signed session with the same name',async()=>{
 const f=fixture();await f.api.POST(f.request({idea:'First draft'}),f.context);await f.api.POST(f.request({idea:'Revised draft'}),f.context);
 f.access.learnerIdentity.sessionId='another-session';await f.api.POST(f.request({idea:'Keep this learner'}),f.context);f.access.isAdmin=true;
 const response=await f.api.DELETE(new Request(f.request({}).url,{method:'DELETE',body:JSON.stringify({id:'1'})}),f.context);
 assert.equal(response.status,200);assert.equal((await response.json()).deletedCount,2);assert.deepEqual(f.rows.map(r=>r.id),[3]);
});

test('clear all is admin-only, scoped to the active epoch, and removes only idea revisions',async()=>{
 const f=fixture({terminated:true});const base={action:'IDEA_SUBMITTED',course_id:course,details:{courseId:course,sectionId:section,submissionStorage:'audit',sessionId:'one'}};
 f.rows.push({...base,id:1},{...base,id:2},{...base,id:3,details:{...base.details,sessionId:'two'}},{...base,id:4,details:{...base.details,sectionId:'foreign'}},{...base,id:5,action:'PASSCODE_LOGIN'},{...base,id:6,details:{...base.details,submissionStorage:'legacy'}});
 const request=(body={all:true},origin='https://lesson.test')=>new Request(f.request({}).url,{method:'DELETE',headers:{origin},body:JSON.stringify(body)});
 assert.equal((await f.api.DELETE(request(),f.context)).status,403);f.access.sections[0].canFacilitate=true;assert.equal((await f.api.DELETE(request(),f.context)).status,403);f.access.isAdmin=true;
 assert.equal((await f.api.DELETE(request({all:true},'https://evil.test'),f.context)).status,403);
 for(const body of [{all:'true'},{all:false},{all:true,id:'2'}])assert.equal((await f.api.DELETE(request(body),f.context)).status,400);
 assert.equal((await f.api.DELETE(request(),{params:Promise.resolve({id:'foreign'})})).status,403);
 assert.equal((await f.api.DELETE(request({id:'1'}),f.context)).status,404);
 const cleared=await f.api.DELETE(request(),f.context);assert.equal(cleared.status,200);assert.equal((await cleared.json()).deletedCount,2);assert.deepEqual(f.rows.map(r=>r.id),[1,4,5,6]);assert.equal(f.state.signals,1);
 assert.equal((await(await f.api.DELETE(request(),f.context)).json()).deletedCount,0);assert.equal(f.state.signals,1);
});

test('clear-all failures and rate limits retain every row and publish no success',async()=>{
 for(const options of [{fail:true},{allowed:false}]){const f=fixture({admin:true,...options});f.rows.push({id:1,action:'IDEA_SUBMITTED',course_id:course,details:{courseId:course,sectionId:section,submissionStorage:'audit'}});const response=await f.api.DELETE(new Request(f.request({}).url,{method:'DELETE',body:JSON.stringify({all:true})}),f.context);assert.equal(response.status,options.fail?500:429);assert.equal(f.rows.length,1);assert.equal(f.state.signals,0);}
});

test('clear is bounded to its snapshot and does not erase a concurrent new idea',async()=>{
 const f=fixture();await f.api.POST(f.request({idea:'Existing draft'}),f.context);f.access.isAdmin=true;
 f.state.afterSnapshot=rows=>rows.push({...rows[0],id:2,details:{...rows[0].details,idea:'Arrived after snapshot'}});
 const response=await f.api.DELETE(new Request(f.request({}).url,{method:'DELETE',body:JSON.stringify({all:true})}),f.context);
 assert.equal(response.status,200);assert.equal((await response.json()).deletedCount,1);assert.deepEqual(f.rows.map(r=>r.id),[2]);
});

test('a termination between selection and deletion rejects the stale clear',async()=>{
 const f=fixture();await f.api.POST(f.request({idea:'Keep history'}),f.context);f.access.isAdmin=true;f.state.afterSnapshot=()=>{f.state.terminationId=100;};
 const response=await f.api.DELETE(new Request(f.request({}).url,{method:'DELETE',body:JSON.stringify({all:true})}),f.context);
 assert.equal(response.status,409);assert.equal(f.rows.length,1);assert.equal(f.state.signals,1);
});
