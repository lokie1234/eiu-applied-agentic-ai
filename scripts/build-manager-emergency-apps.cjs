// Package the eight user-supplied pairs; source files remain authoritative.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const folder='course-content/ai-for-managers/reuploaded';
function buildApps(){
 const catalog=JSON.parse(fs.readFileSync(folder+'/prompt-topics.json','utf8')),prompt=JSON.parse(fs.readFileSync(folder+'/prompt-data.json','utf8'));
 const apps=catalog.topics.map(topic=>({id:topic.id,label:topic.label,appName:topic.values.appName,files:['code.gs','Index.html'].map(name=>({name,code:fs.readFileSync(path.join(folder,'emergency-app-overrides',topic.id,name),'utf8')}))}));
 const result={promptSha256:createHash('sha256').update(JSON.stringify(prompt)).digest('hex'),apps};
 fs.writeFileSync(folder+'/emergency-apps.json',JSON.stringify(result,null,2)+'\n');return result;
}
module.exports={buildApps};if(require.main===module){const result=buildApps();console.log('Packaged '+result.apps.length+' supplied topic apps.');}
