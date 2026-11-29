import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import ExcelJS from "exceljs";
import { Window } from "happy-dom";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);

function load(file, dependencies = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, require: name => name === "@/lib/realtime/publish" ? { notifyRealtime() {} } : name === "@/lib/realtime/server" ? { realtimeConfigured: () => false } : name === "@/lib/realtime/client" ? { listenInteractive: () => () => {}, realtimeReady: () => false, useRealtimeReady: () => false } : dependencies[name] ?? ((name.startsWith("@/lib/report") || name === "@/lib/courseHierarchy") ? load(name.replace("@/", "") + ".ts", dependencies) : require(name)), URL, Request, File, Response, console, Buffer, Date });
  return exports;
}
const courses = [{ id: "c-ai", slug: "applied-agentic-ai", title: "Applied Agentic AI" }, { id: "c-web", slug: "web-development", title: "AI-Powered Web Development" }];
const sections = [{ id: "s-ai", course_id: "c-ai", section_key: "section1", title: "Section 1 · AI" }, { id: "s-web", course_id: "c-web", section_key: "section1", title: "Section 1 · Web" }];
const identity = { sessionId: "session-one", name: "Alice", email: "alice@example.test", information: { department: "IT" }, fields: [{ id: "department", label: "Department" }] };
function database(tables) {
  return { from(table) { const filters = []; let inserted,deleting=false;
    const q = { select() { return q; }, delete(){deleting=true;return q;}, is(k,v){filters.push(row=>(k==='details->>showcaseActivity'?row.details?.showcaseActivity??null:row[k]??null)===v);return q;}, in(k,values) { filters.push(row=>values.includes(row[k]));return q; }, eq(k,v) { filters.push(row=>k==='id'?String(row[k])===String(v):row[k]===v); return q; }, contains(k,v) { filters.push(row=>Object.entries(v).every(([key,value])=>row[k]?.[key]===value)); return q; },
      gte(k,v) { filters.push(row=>row[k]>=v); return q; }, lte(k,v) { filters.push(row=>row[k]<=v); return q; }, order() { return q; }, limit() { return q; },
      gt(k,v) { filters.push(row=>row[k]>v); return q; },
      insert(row) { inserted={...row,id:77,created_at:"2026-10-21T06:00:00Z"};(tables[table] ||= []).push(inserted);return q; },
      single:async()=>({data:inserted}),range:async()=>({data:(tables[table]||[]).filter(row=>filters.every(f=>f(row)))}),
      maybeSingle:async()=>{const data=(tables[table]||[]).filter(row=>filters.every(f=>f(row))).at(-1)||null;if(deleting)tables[table]=(tables[table]||[]).filter(row=>!filters.every(f=>f(row)));return{data};},
      then(resolve,reject) { const data=(tables[table]||[]).filter(row=>filters.every(f=>f(row)));if(deleting)tables[table]=(tables[table]||[]).filter(row=>!filters.every(f=>f(row)));return Promise.resolve({data,count:data.length}).then(resolve,reject); },
    };return q;
  } };
}
function endpoint(tables, access, metadata, kind = "showcase") {
  return load(`app/api/sections/[id]/${kind}/route.ts`, { "next/server": { NextResponse: { json: (data, options={}) => ({ data, status: options.status || 200 }) } },
    "@/lib/sectionTermination": load("lib/sectionTermination.ts", { "server-only": {}, "@/lib/supabase/server": { getSupabaseAdmin:()=>database(tables) } }),
    "@/lib/security/rateLimit": {consumeRateLimit:async()=>({allowed:true,retry_after:0})}, "@/lib/compiledSectionMetadata": { getCompiledSectionMetadata:()=>metadata }, "@/lib/showcaseImage": load("lib/showcaseImage.ts", {"server-only":{}}), "@/lib/auth/currentUser": { currentUserAccess: async()=>access }, "@/lib/supabase/server": { getSupabaseAdmin:()=>database(tables) } });
}
const context = id => ({ params: Promise.resolve({ id }) });
const request = body => new Request("http://localhost/api/sections/s-web/showcase",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
function access() { return { isActive:true,isAdmin:false,authUserId:identity.sessionId,displayName:identity.name,email:identity.email,learnerIdentity:identity,courses:courses.slice(1),sections:[{id:"s-web",courseId:"c-web",sectionKey:"section1",title:"Section 1 · Web"}] }; }

test("new showcase binds identity, course and section on the server, accepts HTTPS demo links and stays isolated", async()=>{
  const tables={access_audit_logs:[{id:1,action:"SHOWCASE_SUBMITTED",details:{courseId:"c-ai",sectionId:"s-ai",submissionStorage:"audit",name:"Other",url:"https://other.test"}}]};
  const api=endpoint(tables,access());
  const result=await api.POST(request({url:"https://demo-3000.example.devtunnels.ms",name:"Fake",courseId:"c-ai",sectionId:"s-ai",section:"section2"}),context("s-web"));
  assert.equal(result.status,200);assert.equal(result.data.item.name,"Alice");
  const saved=tables.access_audit_logs.at(-1);assert.equal(saved.course_id,"c-web");assert.equal(saved.details.courseId,"c-web");assert.equal(saved.details.sectionId,"s-web");assert.equal(saved.details.email,identity.email);assert.equal(saved.details.information.department,"IT");
  const list=await api.GET(new Request("http://localhost/api/sections/s-web/showcase"),context("s-web"));
  assert.equal(list.data.items.length,1);assert.equal(list.data.items[0].name,"Alice");assert.equal(list.data.items[0].email,undefined);assert.equal(list.data.items[0].information,undefined);
  assert.equal((await api.POST(request({url:"https://valid.test"}),context("s-ai"))).status,403);
  assert.equal((await api.GET(new Request("http://localhost"),context("s-ai"))).status,403);
  for(const url of ["http://localhost:3000","javascript:alert(1)","https://alice:secret@example.test", "invalid"])
    assert.equal((await api.POST(request({url}),context("s-web"))).status,400);
  const teacher=access();teacher.sections[0].canFacilitate=true;
  assert.equal((await endpoint(tables,teacher).POST(request({url:"https://demo.test"}),context("s-web"))).status,403);
  assert.equal((await endpoint(tables,null).GET(new Request("http://localhost"),context("s-web"))).status,403);
});

test("termination clears only the live board and retains submissions for reports",async()=>{
  const scope={courseId:"c-web",sectionId:"s-web",section:"section1",submissionStorage:"audit"};
  const tables={access_audit_logs:[
    {id:1,action:"SHOWCASE_SUBMITTED",created_at:"2026-10-21T01:00:00Z",details:{...identity,...scope,url:"https://old.test"}},
    {id:2,action:"SECTION_TERMINATED",created_at:"2026-10-21T02:00:00Z",details:{courseId:"c-web",sectionId:"s-web",token:"next"}},
  ]};
  const api=endpoint(tables,access());
  assert.equal((await api.GET(new Request("http://localhost"),context("s-web"))).data.items.length,0);
  await api.POST(request({url:"https://new.test"}),context("s-web"));
  const items=(await api.GET(new Request("http://localhost"),context("s-web"))).data.items;
  assert.equal(items.length,1);assert.equal(items[0].url,"https://new.test");
  assert.equal(tables.access_audit_logs.filter(row=>row.action==="SHOWCASE_SUBMITTED").length,2);
});

test("report keeps identical section keys and learner sessions separate across courses, including legacy work",async()=>{
  const scopes=sections.map(s=>({courseId:s.course_id,sectionId:s.id,section:s.section_key,sectionTitle:s.title,courseTitle:courses.find(c=>c.id===s.course_id).title}));
  const tables={courses,course_sections:sections,section_state:[{section:"section1"}],showcase_items:[{id:"old",section:"section1",name:"Legacy",email:"old@example.test",url:"https://script.google.com/macros/s/old/exec",shared_at:"2026-10-21T03:00:00Z"}],access_audit_logs:[
    {id:2,action:"PASSCODE_LOGIN",created_at:"2026-10-21T01:00:00Z",details:{...identity,sectionKeys:["section1"],scopes}},
    {id:3,action:"SHOWCASE_SUBMITTED",created_at:"2026-10-21T04:00:00Z",details:{...identity,...scopes[1],submissionStorage:"audit",url:"https://web-demo.test"}},
    {id:4,action:"QUIZ_COMPLETED",created_at:"2026-10-21T04:30:00Z",details:{...identity,...scopes[1],submissionStorage:"audit",score:9,total:10,answers:[]}},
    {id:5,action:"FEEDBACK_SUBMITTED",created_at:"2026-10-21T04:40:00Z",details:{...identity,...scopes[1],submissionStorage:"audit",feedback:"Useful Web lesson"}},
  ]};
  const report=load("app/api/admin/report/route.ts",{exceljs:{default:ExcelJS},"@/lib/currentRole":{currentRole:async()=>"admin"},"@/lib/supabase/server":{getSupabaseAdmin:()=>database(tables)}});
  const all=await report.GET(new Request("http://localhost/api/admin/report"));assert.equal(all.status,200);
  const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await all.arrayBuffer()));
  assert.equal(book.worksheets.length,2);
  const allStats=book.getWorksheet("Th\u1ed1ng k\u00ea");assert.equal(allStats.rowCount,8,"one row per learner and section");
  const cell=(sheet,label,row=6)=>sheet.getRow(row).getCell(sheet.getRow(5).values.indexOf(label)).value;
  const web=await report.GET(new Request("http://localhost/api/admin/report?courseId=c-web&sectionId=s-web"));assert.equal(web.status,200);
  assert.match(web.headers.get("content-disposition"),/AI-Powered-Web-Development_Section-1-Web_\d{4}-\d{2}-\d{2}\.xlsx/);
  const webBook=new ExcelJS.Workbook();await webBook.xlsx.load(Buffer.from(await web.arrayBuffer()));
  const stats=webBook.getWorksheet("Th\u1ed1ng k\u00ea");assert.equal(stats.rowCount,6);
  assert.equal(cell(stats,"H\u1ecd t\u00ean"),"Alice");assert.equal(cell(stats,"Email"),identity.email);
  assert.equal(cell(stats,"B\u00e0i chia s\u1ebb"),"https://web-demo.test");assert.equal(cell(stats,"\u0110i\u1ec3m quiz"),9);
  assert.equal(cell(stats,"Feedback"),"Useful Web lesson");
  assert.ok(!stats.getRow(5).values.includes("Section"),"single section stays in heading");
  const ai=await report.GET(new Request("http://localhost/api/admin/report?courseId=c-ai"));const aiBook=new ExcelJS.Workbook();await aiBook.xlsx.load(Buffer.from(await ai.arrayBuffer()));
  const aiStats=aiBook.getWorksheet("Th\u1ed1ng k\u00ea");const legacy=aiStats.getRows(6,2).find(row=>row.getCell(aiStats.getRow(5).values.indexOf("H\u1ecd t\u00ean")).value==="Legacy");
  assert.ok(legacy);assert.equal(legacy.getCell(aiStats.getRow(5).values.indexOf("B\u00e0i chia s\u1ebb")).value,"https://script.google.com/macros/s/old/exec");
  assert.equal((await report.GET(new Request("http://localhost/api/admin/report?courseId=c-ai&sectionId=s-web"))).status,400);
  const options=await (await report.GET(new Request("http://localhost/api/admin/report?mode=sections"))).json();assert.equal(options.courses.length,2);assert.equal(options.courseSections.length,2);
});

test("image URLs and repeated showcases use existing report columns and exactly two worksheets",async()=>{
  const scope={courseId:"c-web",sectionId:"s-web",section:"section1",submissionStorage:"audit"};
  const first="https://lesson.test/api/sections/s-web/showcase?image=first",second="https://lesson.test/api/sections/s-web/showcase?image=second";
  const tables={courses,course_sections:sections,access_audit_logs:[
    {id:1,action:"PASSCODE_LOGIN",created_at:"2026-11-21T01:00:00Z",details:{...identity,scopes:[scope]}},
    ...[first,second].map((url,i)=>({id:i+2,action:"SHOWCASE_SUBMITTED",created_at:`2026-11-21T02:0${i}:00Z`,details:{...identity,...scope,url,imageId:String(i)}})),
  ]};
  const report=load("app/api/admin/report/route.ts",{exceljs:{default:ExcelJS},"@/lib/currentRole":{currentRole:async()=>"admin"},"@/lib/supabase/server":{getSupabaseAdmin:()=>database(tables)}});
  const response=await report.GET(new Request("http://localhost/api/admin/report?courseId=c-web&sectionId=s-web"));assert.equal(response.status,200);
  const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await response.arrayBuffer()));assert.equal(book.worksheets.length,2);
  const stats=book.getWorksheet("Th\u1ed1ng k\u00ea");assert.equal(stats.rowCount,6);const values=stats.getRow(6).values;assert.ok(values.includes(first));assert.ok(values.includes(second));
});

test("permanent showcase deletion removes its next Excel result without erasing login identity or another practice",async()=>{
 const scope={courseId:'c-web',sectionId:'s-web',section:'section1',submissionStorage:'audit'},removed='https://example.test/deleted',kept='https://example.test/other-practice';
 const tables={courses,course_sections:sections,access_audit_logs:[
  {id:1,action:'PASSCODE_LOGIN',created_at:'2026-11-22T01:00:00Z',details:{...identity,scopes:[scope]}},
  {id:2,course_id:'c-web',action:'SHOWCASE_SUBMITTED',created_at:'2026-11-22T02:00:00Z',details:{...identity,...scope,url:removed}},
  {id:3,course_id:'c-web',action:'SHOWCASE_SUBMITTED',created_at:'2026-11-22T03:00:00Z',details:{...identity,...scope,url:kept,showcaseActivity:'ai-tools-product'}},
 ]};
 const report=load('app/api/admin/report/route.ts',{exceljs:{default:ExcelJS},'@/lib/currentRole':{currentRole:async()=> 'admin'},'@/lib/supabase/server':{getSupabaseAdmin:()=>database(tables)}});
 const values=async()=>{const response=await report.GET(new Request('http://localhost/api/admin/report?courseId=c-web&sectionId=s-web'));const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await response.arrayBuffer()));assert.equal(book.worksheets.length,2);const stats=book.getWorksheet('Th\u1ed1ng k\u00ea');assert.equal(stats.rowCount,6);return stats.getRow(6).values;};
 assert.ok((await values()).includes(removed));const teacher=access();teacher.sections[0].canFacilitate=true;const api=endpoint(tables,teacher,{showcasePractice:{allowDelete:true}});
 const response=await api.DELETE(new Request('http://localhost/api/sections/s-web/showcase',{method:'DELETE',headers:{origin:'http://localhost'},body:JSON.stringify({id:'2'})}),context('s-web'));assert.equal(response.status,200);
 const remaining=await values();assert.ok(!remaining.includes(removed));assert.ok(remaining.includes(kept));assert.ok(remaining.includes('Alice'));assert.deepEqual(tables.access_audit_logs.map(row=>row.id),[1,3]);
});

test("compiled learner slide 28 requests the native submission board only for its own page and retains the content binding",async()=>{
  const docs=load("lib/tsxDocument.ts");const source=fs.readFileSync("course-content/web-app-development/Section1.js","utf8");
  for(const page of [27,28,29]){const w=new Window();w.document.body.innerHTML='<div id="root"></div>';const messages=[];const html=docs.createTsxDocument(source,page,"","",`s-web:${page}`);vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],{window:w,document:w.document,Node:w.Node,parent:{postMessage:m=>messages.push(m)},setTimeout:w.setTimeout.bind(w),clearTimeout:w.clearTimeout.bind(w)});assert.equal(w.document.querySelector('#error'),null);const interaction=messages.find(m=>m.type==='eiu-slide-interaction');assert.equal(interaction.interaction,page===28?'showcase':page===29?'quiz':null);assert.equal(interaction.requestId,`s-web:${page}`);assert.equal(messages[0].slides,29);await w.happyDOM.close();}
  const binding=JSON.parse(fs.readFileSync('course-content/sources.json')).find(s=>s.sectionId==='47c1183e-a26e-4c5d-9937-88ec5a755a32');assert.equal(binding.courseId,'a857595d-def0-4543-9216-a680c6abfe26');
});

test("retired final slides and their private renderer and logo assets are removed from the course",()=>{
  const base='course-content/web-app-development/';
  const slides=JSON.parse(fs.readFileSync(base+'storyboard.json')).slides.filter(s=>s.section===1);
  assert.equal(slides.length,30);assert.equal(slides.filter(s=>!s.adminOnly).length,29);assert.equal(slides.at(-2).visual,'git-intro-submission');assert.equal(slides.at(-1).visual,'git-intro-section-quiz');
  assert.equal(fs.existsSync(base+'repo-icons'),false);
  const retired=/git-intro-(?:ai-workflow|skill-defaults|repo-showcase)|effective-vibe-coding|Repo (?:Penpot|Excalidraw|shadcn-ui|n8n)|function (?:skillDefaults|skillInstall|aiWorkflow|repoShowcase)/i;
  for(const file of ['storyboard.json','renderer.tsx.txt','Section1.js','Section2.js','assets.json'])assert.doesNotMatch(fs.readFileSync(base+file,'utf8'),retired,file);
});

test("scoped ideas use the existing Excel result columns and signed session without a second identity",async()=>{
 const scope={courseId:'c-web',sectionId:'s-web',section:'section1',submissionStorage:'audit'};
 const tables={courses,course_sections:sections,access_audit_logs:[
  {id:1,action:'PASSCODE_LOGIN',created_at:'2026-11-22T01:00:00Z',details:{...identity,scopes:[scope]}},
  {id:2,action:'IDEA_SUBMITTED',created_at:'2026-11-22T02:00:00Z',details:{...identity,...scope,idea:'Improve approval time'}},
  {id:3,action:'IDEA_SUBMITTED',created_at:'2026-11-22T03:00:00Z',details:{...identity,...scope,idea:'Track team workload'}},
  {id:4,action:'IDEA_SUBMITTED',created_at:'2026-11-22T03:00:00Z',details:{...identity,...scope,courseId:'c-ai',sectionId:'s-ai',idea:'Foreign idea'}},
 ]};
 const report=load('app/api/admin/report/route.ts',{exceljs:{default:ExcelJS},'@/lib/currentRole':{currentRole:async()=> 'admin'},'@/lib/supabase/server':{getSupabaseAdmin:()=>database(tables)}});
 const response=await report.GET(new Request('http://localhost/api/admin/report?courseId=c-web&sectionId=s-web'));assert.equal(response.status,200);
 const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await response.arrayBuffer()));assert.equal(book.worksheets.length,2);
 const stats=book.getWorksheet('Th\u1ed1ng k\u00ea');assert.equal(stats.rowCount,6);const values=stats.getRow(6).values;assert.ok(values.includes('Alice'));assert.ok(values.includes('Improve approval time'));assert.ok(values.includes('Track team workload'));assert.ok(!values.includes('Foreign idea'));
});

test('permanent idea deletion removes the Supabase-owned result from the next workbook while preserving login and foreign ideas',async()=>{
 const scope={courseId:'c-web',sectionId:'s-web',section:'section1',submissionStorage:'audit'};
 const tables={courses,course_sections:sections,access_audit_logs:[
  {id:1,action:'PASSCODE_LOGIN',created_at:'2026-11-22T01:00:00Z',details:{...identity,scopes:[scope]}},
  {id:2,course_id:'c-web',action:'IDEA_SUBMITTED',created_at:'2026-11-22T02:00:00Z',details:{...identity,...scope,idea:'Remove from report'}},
  {id:3,course_id:'c-ai',action:'IDEA_SUBMITTED',created_at:'2026-11-22T03:00:00Z',details:{...identity,...scope,courseId:'c-ai',sectionId:'s-ai',idea:'Keep foreign idea'}},
 ]};
 const report=load('app/api/admin/report/route.ts',{exceljs:{default:ExcelJS},'@/lib/currentRole':{currentRole:async()=> 'admin'},'@/lib/supabase/server':{getSupabaseAdmin:()=>database(tables)}});
 const values=async()=>{const response=await report.GET(new Request('http://localhost/api/admin/report?courseId=c-web&sectionId=s-web'));assert.equal(response.status,200);const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await response.arrayBuffer()));assert.equal(book.worksheets.length,2);const stats=book.getWorksheet('Th\u1ed1ng k\u00ea');assert.equal(stats.rowCount,6);return stats.getRow(6).values;};
 assert.ok((await values()).includes('Remove from report'));const admin=access();admin.isAdmin=true;
 const api=endpoint(tables,admin,undefined,'ideas');const result=await api.DELETE(new Request('http://localhost/api/sections/s-web/ideas',{method:'DELETE',headers:{origin:'http://localhost'},body:JSON.stringify({id:'2'})}),context('s-web'));assert.equal(result.status,200);
 const after=await values();assert.ok(after.includes('Alice'));assert.ok(!after.includes('Remove from report'));assert.deepEqual(tables.access_audit_logs.map(row=>row.id),[1,3]);
});

test('clearing scoped ideas removes every selected revision from the workbook and retains login and foreign results',async()=>{
 const scope={courseId:'c-web',sectionId:'s-web',section:'section1',submissionStorage:'audit'};
 const tables={courses,course_sections:sections,access_audit_logs:[
  {id:1,action:'PASSCODE_LOGIN',created_at:'2026-11-22T01:00:00Z',details:{...identity,scopes:[scope]}},
  ...[2,3].map(id=>({id,course_id:'c-web',action:'IDEA_SUBMITTED',created_at:'2026-11-22T02:00:00Z',details:{...identity,...scope,idea:`Revision ${id}`}})),
  {id:4,course_id:'c-ai',action:'IDEA_SUBMITTED',created_at:'2026-11-22T03:00:00Z',details:{...identity,...scope,courseId:'c-ai',sectionId:'s-ai',idea:'Foreign idea'}},
 ]};
 const admin=access();admin.isAdmin=true;const api=endpoint(tables,admin,undefined,'ideas');
 const result=await api.DELETE(new Request('http://localhost/api/sections/s-web/ideas',{method:'DELETE',headers:{origin:'http://localhost'},body:JSON.stringify({all:true})}),context('s-web'));
 assert.equal(result.status,200);assert.equal(result.data.deletedCount,2);assert.deepEqual(tables.access_audit_logs.map(row=>row.id),[1,4]);
 const report=load('app/api/admin/report/route.ts',{exceljs:{default:ExcelJS},'@/lib/currentRole':{currentRole:async()=> 'admin'},'@/lib/supabase/server':{getSupabaseAdmin:()=>database(tables)}});
 const response=await report.GET(new Request('http://localhost/api/admin/report?courseId=c-web&sectionId=s-web'));const book=new ExcelJS.Workbook();await book.xlsx.load(Buffer.from(await response.arrayBuffer()));assert.equal(book.worksheets.length,2);
 const stats=book.getWorksheet('Th\u1ed1ng k\u00ea');assert.equal(stats.rowCount,6);const values=stats.getRow(6).values;assert.ok(values.includes('Alice'));assert.ok(!values.includes('Revision 2'));assert.ok(!values.includes('Revision 3'));assert.ok(!values.includes('Foreign idea'));
});
