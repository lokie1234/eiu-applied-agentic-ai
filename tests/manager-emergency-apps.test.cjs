const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const{poolEmergency,emergencyModule}=require('../scripts/lib/pooled-emergency.cjs');
const base='course-content/ai-for-managers/reuploaded/',catalog=JSON.parse(fs.readFileSync(base+'emergency-apps.json','utf8'));
for(const app of catalog.apps)test(app.id+': supplied replacement bytes, syntax and pooled payload',()=>{
 const pooled=poolEmergency(catalog),entry=pooled.data.apps.find(a=>a.id===app.id);
 for(const file of app.files){assert.equal(fs.readFileSync(base+'emergency-app-overrides/'+app.id+'/'+file.name,'utf8'),file.code);assert.equal(entry.files.find(f=>f.name===file.name).lineIds.map(id=>pooled.lines[id]).join(''),file.code);if(file.name==='code.gs')new vm.Script(file.code);else for(const script of file.code.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(script[1]);}
});
test('pooled runtime restores exact data without changing CRLF, Unicode or trailing newlines',()=>{const source=emergencyModule(catalog).replace('export default data;','globalThis.restored=data;');const context={};vm.runInNewContext(source,context);assert.equal(JSON.stringify(context.restored),JSON.stringify(catalog));assert(source.length<JSON.stringify(catalog).length);});
