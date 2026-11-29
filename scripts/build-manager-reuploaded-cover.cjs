// Build the self-contained Manager lesson from its editable registered sources.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const vm=require('node:vm');
const {buildSection}=require('./generate-builtin-tsx.cjs');
async function main(){
 const outputDir=path.resolve('course-content/ai-for-managers/reuploaded');
 require('./build-manager-emergency-apps.cjs').buildApps();
 const previous=fs.existsSync(path.join(outputDir,'build.json'))?JSON.parse(fs.readFileSync(path.join(outputDir,'build.json'),'utf8')):null;
 const iconFolder=path.resolve('course-content/advanced-business-analytics/assets');
 const catalog=JSON.parse(fs.readFileSync(path.join(iconFolder,'official-icons.json'),'utf8'));
 const labels={'apps-script':'Google Apps Script',sheets:'Google Sheets',gemini:'Gemini',chatgpt:'ChatGPT',claude:'Claude'};
 const icons=Object.fromEntries(Object.entries(labels).map(([key,label])=>{const icon=catalog[key],bytes=fs.readFileSync(path.join(iconFolder,icon.path));if(createHash('sha256').update(bytes).digest('hex')!==icon.sha256)throw Error('Official icon bytes changed: '+key);return[key,{label,src:`data:${icon.mime};base64,${bytes.toString('base64')}`,sha256:icon.sha256,source:icon.source}];}));
 fs.writeFileSync(path.join(outputDir,'tool-icons.json'),JSON.stringify(icons,null,2)+'\n');
 const result=await buildSection(1,{outputDir,nativePages:[6,9,17,26,29],htmlKinds:['realtime-dashboard'],poolEmergency:path.join(outputDir,'emergency-apps.json'),profilePath:process.env.MANAGER_BUILD_PROFILE,mergeOrientation:true,firstRunTitle:"Chạy lần đầu cần cấp quyền",startLabWithDrive:true,removePreparationSlides:true,swapSetupSlides:false,emphasizeFileInstructions:true,roleTitle:"Vai trò của GenAI",coverSource:path.join(outputDir,'cover.tsx.txt'),outcomesSource:path.join(outputDir,'outcomes.tsx.txt'),lifecycleSource:path.join(outputDir,'lifecycle.tsx.txt'),architectureSource:path.join(outputDir,'architecture.tsx.txt'),labSource:path.join(outputDir,'lab.tsx.txt'),flowSource:path.join(outputDir,'flow.tsx.txt'),appsScriptSource:path.join(outputDir,'apps-script.tsx.txt'),deployFlowSource:path.join(outputDir,'deploy-flow.tsx.txt'),testFlowSource:path.join(outputDir,'test-flow.tsx.txt'),improveSource:path.join(outputDir,'improve.tsx.txt'),iterateSource:path.join(outputDir,'iterate.tsx.txt'),labEndSource:path.join(outputDir,'lab-end.tsx.txt'),applyIdeaSource:path.join(outputDir,'apply-idea.tsx.txt'),workSource:path.join(outputDir,'work-submission.tsx.txt'),titlesSource:path.join(outputDir,'titles.tsx.txt'),roleSource:path.join(outputDir,'role.tsx.txt'),requirementsSource:path.join(outputDir,'requirements.tsx.txt'),promptSource:path.join(outputDir,'prompt.tsx.txt'),orientationSource:path.join(outputDir,'orientation.tsx.txt'),ideasSource:path.join(outputDir,'ideas.tsx.txt'),submissionSource:path.join(outputDir,'submission.tsx.txt')});
 const bytes=fs.readFileSync(path.join(outputDir,'section1.js'));
 const sandbox={module:{exports:{}},exports:{}};vm.runInNewContext(bytes.toString('utf8'),sandbox,{timeout:5000});const slideCount=sandbox.module.exports.default.length;if(!Number.isInteger(slideCount)||slideCount<1)throw Error('Invalid section slide count');
 const sourceRevisions=[...new Set([...(previous?.sourceRevisions||[]),previous?.sha256].filter(Boolean))];
 fs.writeFileSync(path.join(outputDir,'build.json'),JSON.stringify({sourceRevisions,courseId:'500c7192-961d-4e41-9917-9b9f85f0b667',sectionId:'98694749-2879-46e2-82bd-03fd27f23c5e',originalUpload:'course-content/imported/500c7192-961d-4e41-9917-9b9f85f0b667/98694749-2879-46e2-82bd-03fd27f23c5e/0242893b-b5f3-4036-8cfb-efc903434327.js',originalSha256:'19a89192d3ad62fe8f5d85df0a8f7eaed02853f0640bfb89d3b24e715907188d',sha256:createHash('sha256').update(bytes).digest('hex'),slideCount,...result},null,2)+'\n');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
