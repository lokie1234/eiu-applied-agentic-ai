// Lossless line dictionary: shared source lines are stored once, including CRLF.
function poolEmergency(data) {
 const lines=[],lookup=new Map();
 const apps=data.apps.map(app=>({...app,files:app.files.map(({code,...file})=>({...file,lineIds:(code.match(/[^\n]*\n|[^\n]+$/g)||[]).map(line=>{if(!lookup.has(line)){lookup.set(line,lines.length);lines.push(line);}return lookup.get(line);})}))}));
 return {lines,data:{...data,apps}};
}
function emergencyModule(data) {
 const pooled=poolEmergency(data);
 return `const lines=${JSON.stringify(pooled.lines)};const data=${JSON.stringify(pooled.data)};for(const app of data.apps)for(const file of app.files){file.code=file.lineIds.map(id=>lines[id]).join('');delete file.lineIds;}export default data;`;
}
module.exports={poolEmergency,emergencyModule};
