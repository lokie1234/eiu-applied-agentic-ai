// Bundle the original interactive components, keeping the established filenames.
// No running website or browser is needed to build these offline exports.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const esbuild = require('esbuild');
const root = path.resolve(__dirname, '..');
const mime = {'.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.pdf':'application/pdf','.xlsx':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','.zip':'application/zip','.txt':'text/plain;charset=utf-8','.md':'text/plain;charset=utf-8'};
function embeddedFile(file) {
  return `data:${mime[path.extname(file).toLowerCase()] || 'application/octet-stream'};base64,${fs.readFileSync(file).toString('base64')}`;
}
async function buildSection(section, options = {}) {
  const sourceRoot = path.resolve(options.sourceRoot || root);
  const outputDir = path.resolve(options.outputDir || path.join(root,'lib/drive/builtin-decks'));
  const emergencyRoute=fs.readFileSync(path.join(sourceRoot,'app/api/emergency-download/route.ts'),'utf8');
  const emergencyName=emergencyRoute.match(/config:\s*\{\s*source:\s*["']([a-zA-Z0-9_.-]+)["']/)?.[1];
  if(!emergencyName) throw Error('Cannot resolve the original Emergency download');
  const assets = new Set();
  const publicFile = value => {
    const file = path.resolve(sourceRoot, 'public', '.' + value);
    if (!file.startsWith(path.join(sourceRoot, 'public') + path.sep)) throw Error('Invalid asset path: ' + value);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw Error('Missing offline asset: ' + value);
    assets.add(value);
    return file;
  };
  const result = await esbuild.build({
    stdin: {
      contents: section === 1 ? `
        import Native from './components/section1/SectionOneNativeSlide';
        import Html from './components/section1/SectionOneHtmlSlide';
        ${!options.startLabWithDrive ? "import Models from './components/section1/SectionOneSlide14';" : ''}
        import {buildSectionOneDeckItems} from './lib/builtinDeckItems';
        ${options.coverSource ? `import Cover from ${JSON.stringify(path.resolve(options.coverSource).replaceAll('\\','/'))};` : ''}
        ${options.outcomesSource ? `import Outcomes from ${JSON.stringify(path.resolve(options.outcomesSource).replaceAll('\\','/'))};` : ''}
        ${options.lifecycleSource ? `import Lifecycle from ${JSON.stringify(path.resolve(options.lifecycleSource).replaceAll('\\','/'))};` : ''}
        ${options.architectureSource ? `import Architecture from ${JSON.stringify(path.resolve(options.architectureSource).replaceAll('\\','/'))};` : ''}
        ${options.labSource ? `import Lab from ${JSON.stringify(path.resolve(options.labSource).replaceAll('\\','/'))};` : ''}
        ${options.flowSource ? `import Flow from ${JSON.stringify(path.resolve(options.flowSource).replaceAll('\\','/'))};` : ''}
        ${options.appsScriptSource ? `import AppsScript from ${JSON.stringify(path.resolve(options.appsScriptSource).replaceAll('\\','/'))};` : ''}
        ${options.deployFlowSource ? `import DeployFlow from ${JSON.stringify(path.resolve(options.deployFlowSource).replaceAll('\\','/'))};` : ''}
        ${options.testFlowSource ? `import TestFlow from ${JSON.stringify(path.resolve(options.testFlowSource).replaceAll('\\','/'))};` : ''}
        ${options.improveSource ? `import Improve from ${JSON.stringify(path.resolve(options.improveSource).replaceAll('\\','/'))};` : ''}
        ${options.iterateSource ? `import Iterate from ${JSON.stringify(path.resolve(options.iterateSource).replaceAll('\\','/'))};` : ''}
        ${options.titlesSource ? `import Titles from ${JSON.stringify(path.resolve(options.titlesSource).replaceAll('\\','/'))};` : ''}
        ${options.roleSource ? `import Role from ${JSON.stringify(path.resolve(options.roleSource).replaceAll('\\','/'))};` : ''}
        ${options.requirementsSource ? `import Requirements from ${JSON.stringify(path.resolve(options.requirementsSource).replaceAll('\\','/'))};` : ''}
        ${options.promptSource ? `import Prompt from ${JSON.stringify(path.resolve(options.promptSource).replaceAll('\\','/'))};` : ''}
        ${options.orientationSource ? `import Orientation from ${JSON.stringify(path.resolve(options.orientationSource).replaceAll('\\','/'))};` : ''}
        ${options.ideasSource ? `import Ideas from ${JSON.stringify(path.resolve(options.ideasSource).replaceAll('\\','/'))};` : ''}
        ${options.submissionSource ? `import Submission from ${JSON.stringify(path.resolve(options.submissionSource).replaceAll('\\','/'))};` : ''}
        ${options.labEndSource ? `import LabEnd from ${JSON.stringify(path.resolve(options.labEndSource).replaceAll('\\','/'))};` : ''}
        ${options.applyIdeaSource ? `import ApplyIdea from ${JSON.stringify(path.resolve(options.applyIdeaSource).replaceAll('\\','/'))};` : ''}
        ${options.workSource ? `import WorkSubmission from ${JSON.stringify(path.resolve(options.workSource).replaceAll('\\','/'))};` : ''}
        import {createOfflineSlides} from ${JSON.stringify(path.join(root,'course-content/applied-agentic-ai/offline/runtime').replaceAll('\\','/'))};
        const items=buildSectionOneDeckItems(false).filter(item=>item.kind!=='quiz'&&item.kind!=='showcase'&&!(item.kind==='html'&&['slide4','idea-results'].includes(item.slide)));
        ${options.architectureSource ? "for(let i=items.length-1;i>=0;i--)if(items[i].kind==='native'&&[8,11].includes(items[i].pdfPage))items.splice(i,1);" : ''}
        ${options.mergeOrientation ? "const orientationIndex=items.findIndex(item=>item.kind==='html'&&item.slide==='slide3');if(orientationIndex>=0)items.splice(orientationIndex,1);" : ''}
        ${options.startLabWithDrive ? "const modelIndex=items.findIndex(item=>item.kind==='slide14');if(modelIndex<0)throw Error('Missing model introduction');items.splice(modelIndex,1);" : ''}
        ${options.removePreparationSlides ? "for(const page of [15,16]){const index=items.findIndex(item=>item.kind==='native'&&item.pdfPage===page);if(index<0)throw Error('Missing preparation slide '+page);items.splice(index,1);}" : ''}
        ${options.roleSource ? "const warningIndex=items.findIndex(item=>item.kind==='native'&&item.pdfPage===18);if(warningIndex<0)throw Error('Missing AI warning');items.splice(warningIndex,1);" : ''}
        ${options.requirementsSource ? "const firstStepIndex=items.findIndex(item=>item.kind==='native'&&item.pdfPage===19);if(firstStepIndex<0)throw Error('Missing business-first slide');items.splice(firstStepIndex,1);" : ''}
        ${options.promptSource ? "for(let i=items.length-1;i>=0;i--)if(items[i].kind==='native'&&[21,23].includes(items[i].pdfPage))items.splice(i,1);" : ''}
        ${options.swapSetupSlides ? "const setupIndex=items.findIndex(item=>item.kind==='native'&&item.pdfPage===25),filesIndex=items.findIndex(item=>item.kind==='native'&&item.pdfPage===26);if(setupIndex<0||filesIndex!==setupIndex+1)throw Error('Missing adjacent setup/file slides');[items[setupIndex],items[filesIndex]]=[items[filesIndex],items[setupIndex]];" : ''}
        ${options.deployFlowSource ? "const deployIndex=items.findIndex(item=>item.kind==='native'&&item.pdfPage===28);if(deployIndex<0)throw Error('Missing standalone deployment slide');items.splice(deployIndex,1);" : ''}
        ${options.firstRunTitle ? "const authorizeIndex=items.findIndex(item=>item.kind==='native'&&item.pdfPage===30);if(authorizeIndex<0)throw Error('Missing authorization explanation');items.splice(authorizeIndex,1);" : ''}
        ${options.improveSource ? "const completionIndex=items.findIndex(item=>item.kind==='native'&&item.pdfPage===32);if(completionIndex<0)throw Error('Missing completion slide');items.splice(completionIndex,1);" : ''}
        ${options.iterateSource ? "for(const match of [item=>item.kind==='native'&&item.pdfPage===34,item=>item.kind==='html'&&item.slide==='deployment']){const index=items.findIndex(match);if(index<0)throw Error('Missing obsolete design-DNA slide');items.splice(index,1);}" : ''}
        ${options.labEndSource ? "const removed=items.findIndex(item=>item.kind==='native'&&item.pdfPage===36);if(removed<0)throw Error('Missing focus slide');items.splice(removed,1);" : ''}
        ${options.workSource ? "const oldFinal=items.findIndex(item=>item.kind==='html'&&item.slide==='realtime-dashboard');if(oldFinal<0)throw Error('Missing final dashboard');items.splice(oldFinal,1);" : ''}
        const renderers=items.map(item=>()=>item.kind==='native'?${options.coverSource ? 'item.pdfPage===1?<Cover/>:' : ''}${options.outcomesSource ? 'item.pdfPage===2?<Outcomes/>:' : ''}${options.ideasSource ? 'item.pdfPage===5?<Ideas/>:' : ''}${options.lifecycleSource ? 'item.pdfPage===7?<Lifecycle/>:' : ''}${options.architectureSource ? 'item.pdfPage===9?<Architecture/>:' : ''}${options.labSource ? 'item.pdfPage===12?<Lab/>:' : ''}${options.flowSource ? 'item.pdfPage===13?<Flow/>:' : ''}${options.roleSource ? 'item.pdfPage===17?<Role/>:' : ''}${options.requirementsSource ? 'item.pdfPage===20?<Requirements/>:' : ''}${options.promptSource ? 'item.pdfPage===22?<Prompt/>:item.pdfPage===24?<Prompt example/>:' : ''}${options.appsScriptSource ? 'item.pdfPage===25?<AppsScript/>:' : ''}${options.deployFlowSource ? 'item.pdfPage===27?<DeployFlow/>:' : ''}${options.testFlowSource ? 'item.pdfPage===31?<TestFlow/>:' : ''}${options.improveSource ? 'item.pdfPage===33?<Improve/>:' : ''}${options.labEndSource ? 'item.pdfPage===37?<LabEnd/>:' : ''}${options.iterateSource ? 'item.pdfPage===35?<Iterate/>:' : ''}<Native page={item.pdfPage} scale={1} ${options.startLabWithDrive ? 'labStartAtDrive' : ''} ${options.emphasizeFileInstructions ? 'fileStructureTitle={<>Tạo các file theo <span data-file-instruction-emphasis>đúng hướng dẫn</span></>}' : ''} ${options.roleTitle ? 'roleTitle={'+JSON.stringify(options.roleTitle)+'}' : ''}/>:${!options.startLabWithDrive ? "item.kind==='slide14'?<Models scale={1}/>:" : ''}${options.applyIdeaSource ? "item.slide==='apply-idea'?<ApplyIdea/>:" : ''}${options.orientationSource ? "item.slide==='slide3'?<Orientation/>:" : ''}<Html kind={item.slide} scale={1} isAdmin={false}/>);
        ${options.titlesSource ? "for(let i=0;i<renderers.length;i++){const item=items[i];if(item.kind==='native'&&item.pdfPage>13&&item.pdfPage!==22||item.kind==='slide14'||item.kind==='html'&&['deployment','apply-idea','realtime-dashboard'].includes(item.slide)){const render=renderers[i];renderers[i]=()=> <Titles page={item.kind==='native'?item.pdfPage:item.kind==='html'?item.slide:'model'}>{render()}</Titles>;}}" : ''}
        ${options.submissionSource ? "const submissionAfter=items.findIndex(item=>item.kind==='native'&&item.pdfPage===5);if(submissionAfter<0)throw Error('Missing ideas slide');renderers.splice(submissionAfter+1,0,()=> <Submission/>);" : ''}
        ${options.workSource ? "renderers.push(()=> <WorkSubmission/>);" : ''}
        export default createOfflineSlides(renderers);
      ` : `
        import Content from './components/section2/SectionTwoSlide';
        import {sectionTwoDeckItems} from './lib/builtinDeckItems';
        import {createOfflineSlides} from ${JSON.stringify(path.join(root,'course-content/applied-agentic-ai/offline/runtime').replaceAll('\\','/'))};
        export default createOfflineSlides(sectionTwoDeckItems.filter(item=>item.kind==='content').map(item=>()=> <Content pageNumber={item.page}/>));
      `,
      resolveDir: sourceRoot, sourcefile: 'offline-entry.tsx', loader: 'tsx',
    },
    absWorkingDir: sourceRoot, bundle: true, write: false, outdir: 'out',
    platform: 'browser', format: 'cjs', target: 'es2020', minify: true,
    jsx: 'automatic', define: {'process.env.NODE_ENV':'"production"'},
    legalComments: 'eof', metafile: true,
    plugins: [{name:'offline-assets', setup(build) {
      build.onLoad({filter:/emergency-apps\.json$/},args=>{
        if(!options.poolEmergency||args.path!==path.resolve(options.poolEmergency))return;
        const {emergencyModule}=require('./lib/pooled-emergency.cjs');
        return {contents:emergencyModule(JSON.parse(fs.readFileSync(args.path,'utf8'))),loader:'js'};
      });
      build.onResolve({filter:/^next\/image$/},()=>({path:path.join(root,'course-content/applied-agentic-ai/offline/Image.tsx')}));
      build.onResolve({filter:/app\/globals\.css$/},()=>({path:path.join(sourceRoot,'app/globals.css')}));
      build.onResolve({filter:/^@\/lib\/slideStorage$/},()=>({path:path.join(root,'course-content/applied-agentic-ai/offline/slideStorage.ts')}));
      build.onResolve({filter:/^eiu:emergency$/},()=>({path:'emergency',namespace:'embedded'}));
      build.onLoad({filter:/.*/,namespace:'embedded'},()=>({contents:`export default ${JSON.stringify({bytes:fs.readFileSync(path.join(sourceRoot,'assets/emergency',emergencyName)).toString('base64'),mime:mime[path.extname(emergencyName)]||'application/octet-stream'})}`,loader:'js'}));
      build.onLoad({filter:/\.(?:tsx?|css|tsx\.txt)$/},args=>{
        if(args.path.includes(path.sep+'node_modules'+path.sep)) return;
        if(args.path.startsWith(path.join(root,'course-content/applied-agentic-ai/offline')+path.sep)) return;
        if(args.path.endsWith('.css')) {
          const contents=fs.readFileSync(args.path,'utf8').replace(/url\(\s*['"]?(\/[^)'"\s]+)['"]?\s*\)/g,(_,url)=>`url("${embeddedFile(publicFile(url))}")`);
          return {contents,loader:args.path.endsWith('.module.css')?'local-css':'css',resolveDir:path.dirname(args.path)};
        }
        let source=fs.readFileSync(args.path,'utf8');
        if(options.firstRunTitle&&args.path.endsWith('SectionOneNativeSlide.tsx')){const marker='title="Chạy lần đầu"';if(!source.includes(marker))throw Error('Missing first-run title');source=source.replace(marker,'title='+JSON.stringify(options.firstRunTitle));}
        if(args.path.endsWith('SectionTwoSlide.tsx')) {
          // Keep the original closing-slide composition and local LIVE DEMOs,
          // but never collect another identity or pretend to submit a voucher.
          source=source.replace(/function VoucherSignup\([\s\S]*?(?=\nfunction |\nexport default function )/,`function VoucherSignup({onClose}: {onClose:()=>void}) {
            return <div className={styles.voucherModal} data-interactive="true" role="dialog" aria-label="Đăng ký nhận voucher"><div className={styles.voucherCard}>
              <button type="button" className={styles.bihClose} onClick={onClose} aria-label="Đóng">×</button>
              <MiniTitle>Agentic AI 2</MiniTitle><h2>Đăng ký trên bản web</h2>
              <p>Đăng ký nhận voucher cần hệ thống trực tuyến. Bản offline không thu thập hoặc gửi thông tin đăng ký.</p>
              <button type="button" className={styles.voucherSubmit} onClick={onClose}>Đóng</button>
            </div></div>;
          }\n`);
        }
        const isHtml=args.path.endsWith('SectionOneHtmlSlide.tsx');
        let needsCopy=false,needsFetch=false,needsForm=false;
        source=source.replace(/(?:window\.)?navigator\.clipboard\.writeText/g,()=>{needsCopy=true;return 'offlineCopy';});
        if(args.path.endsWith('SlideTwentyEightEmergency.tsx')) {
          source=source.replace(/\bfetch\(/g,'offlineEmergencyFetch(').replaceAll('/api/emergency-download','eiu:emergency');needsFetch=true;
        }
        source=source.replace(/href="(\/downloads\/[^\"]+)" download(?=\s|>)/g,(_,url)=>`href="${url}" download="${path.basename(url)}"`);
        const isTsx = args.path.endsWith('.tsx') || args.path.endsWith('.tsx.txt');
        const parsed=ts.createSourceFile(args.path,source,ts.ScriptTarget.Latest,true,isTsx?ts.ScriptKind.TSX:ts.ScriptKind.TS);
        const transformed=ts.transform(parsed,[context=>{
          const visit=node=>{
            // Only the configured Manager export prunes replaced native cases.
            // Nested examples still need pages 9/17; shared source files are intact.
            if(options.nativePages&&args.path.endsWith('SectionOneNativeSlide.tsx')&&ts.isSwitchStatement(node)&&node.expression.getText(parsed)==='page'){
              const clauses=node.caseBlock.clauses.filter(clause=>!ts.isCaseClause(clause)||options.nativePages.includes(Number(clause.expression.getText(parsed))));
              return ts.factory.updateSwitchStatement(node,node.expression,ts.factory.updateCaseBlock(node.caseBlock,clauses.map(clause=>ts.visitEachChild(clause,visit,context))));
            }
            if(options.htmlKinds&&isHtml&&ts.isJsxExpression(node)){
              const kind=node.getText(parsed).match(/kind === "([^"]+)"/);
              if(kind&&!options.htmlKinds.includes(kind[1]))return undefined;
            }
            if(options.htmlKinds&&isHtml&&ts.isFunctionDeclaration(node)){
              const kinds={SlideThree:'slide3',SlideFour:'slide4',IdeaResults:'idea-results',DeploymentSlide:'deployment',ApplyIdeaSlide:'apply-idea',RealtimeDashboardSlide:'realtime-dashboard'};
              const kind=kinds[node.name?.text];
              if(kind&&!options.htmlKinds.includes(kind))return undefined;
            }
            // The existing Windows sandbox omits allow-forms. Keep native form
            // styling/validation but dispatch local submissions in JavaScript.
            if(ts.isJsxOpeningElement(node) && node.tagName.getText(parsed)==='form') {
              needsForm=true;
              return ts.factory.updateJsxOpeningElement(node,ts.factory.createIdentifier('OfflineForm'),node.typeArguments,ts.visitEachChild(node.attributes,visit,context));
            }
            if(ts.isJsxClosingElement(node) && node.tagName.getText(parsed)==='form') return ts.factory.updateJsxClosingElement(node,ts.factory.createIdentifier('OfflineForm'));
            // Online-only widgets are excluded from the list and the bundle.
            if(isHtml && ts.isFunctionDeclaration(node) && ['SlideFour','IdeaResults'].includes(node.name?.text)) return undefined;
            if(isHtml && ts.isJsxExpression(node) && /kind === "(?:slide4|idea-results)"/.test(node.getText(parsed))) return undefined;
            if(isHtml && ts.isImportDeclaration(node) && ['@/lib/supabase/browser','@/lib/liveRefresh'].includes(node.moduleSpecifier.text)) return undefined;
            if(ts.isStringLiteral(node) && /^\/(?:branding|downloads|images|slides|fonts|templates)\//.test(node.text)) return ts.factory.createStringLiteral(embeddedFile(publicFile(node.text)));
            return ts.visitEachChild(node,visit,context);
          };
          return node=>ts.visitNode(node,visit);
        }]);
        let contents=ts.createPrinter().printFile(transformed.transformed[0]);transformed.dispose();
        const helpers=[needsCopy?'offlineCopy':null,needsFetch?'offlineEmergencyFetch':null].filter(Boolean);
        if(helpers.length) contents=`import {${helpers.join(',')}} from ${JSON.stringify(path.join(root,'course-content/applied-agentic-ai/offline/browser').replaceAll('\\','/'))};\n`+contents;
        if(needsForm) contents=`import OfflineForm from ${JSON.stringify(path.join(root,'course-content/applied-agentic-ai/offline/Form').replaceAll('\\','/'))};\n`+contents;
        return {contents,loader:isTsx?'tsx':'ts',resolveDir:path.dirname(args.path)};
      });
    }}],
  });
  const js=result.outputFiles.find(file=>file.path.endsWith('.js')).text;
  if(options.profilePath) fs.writeFileSync(options.profilePath,JSON.stringify(result.metafile,null,2));
  const css=result.outputFiles.find(file=>file.path.endsWith('.css'))?.text || '';
  const license=fs.readFileSync(path.join(path.dirname(require.resolve('react/package.json')),'LICENSE'),'utf8');
  const body=`// Applied Agentic AI — Section ${section}. Offline interactive export.\n// Generated from the original components and CSS by scripts/generate-builtin-tsx.cjs.\n/* Bundled React / React DOM license:\n${license}*/\nconst offlineCss=${JSON.stringify(css)};\n${js}\nconst offlineFactories=module.exports.default;\nmodule.exports={default:offlineFactories.map(factory=>()=>factory(offlineCss))};\nexports.default=module.exports.default;\n`;
  fs.mkdirSync(outputDir,{recursive:true});
  fs.writeFileSync(path.join(outputDir,`section${section}.js`),body);
  console.log(`Section ${section}: ${Buffer.byteLength(body)} bytes, ${assets.size} embedded public assets`);
  return {section,bytes:Buffer.byteLength(body),emergencyDownload:emergencyName,assets:[...assets].sort(),inputs:Object.keys(result.metafile.inputs).sort()};
}
if(require.main===module) (async()=>{
  const builds=[];
  for(const section of [1,2]) builds.push(await buildSection(section));
  fs.writeFileSync(path.join(root,'course-content/applied-agentic-ai/offline/manifest.json'),JSON.stringify(builds,null,2)+'\n');
})().catch(error=>{console.error(error);process.exitCode=1;});
module.exports={buildSection};
