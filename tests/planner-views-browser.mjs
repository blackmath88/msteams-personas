// Real Chromium + official MCP SDK. No Microsoft account or live tenant is used.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,existsSync,mkdtempSync} from 'node:fs';
import {resolve,extname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
import {ROOT,renderPage,renderComponents} from '../tools/render.mjs';
import {launch} from '../tools/cdp.mjs';
import E from '../src/planner-examples.js';
const server=createServer((req,res)=>{
 const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 if(path==='/'){res.setHeader('content-type','text/html');res.end(renderPage());return;}
 const file=resolve(ROOT,'.'+path);
 if(!file.startsWith(ROOT+'/')||!existsSync(file)){res.writeHead(404).end();return;}
 res.setHeader('content-type',({'.js':'text/javascript','.css':'text/css','.woff2':'font/woff2'})[extname(file)]||'application/octet-stream');res.end(readFileSync(file));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const page=await launch({port:0});
let checks=0;const check=(name,value)=>{assert.ok(value,name);checks++;console.log('PASS '+name);};
try{
 await page.size(1440,900);await page.goto('http://127.0.0.1:'+server.address().port+'/');
 const legacy=await page.eval(`(()=>{var out=[];HE_WORLDS.worlds.forEach(w=>{var s=LIB.situations.find(s=>s.world===w.id),vm=Model.build(s.id);var sub=vm.personal?'onedrive':'posts';[['scene',M365.app(vm,sub,{})],['principle',Views.principle(vm,'tasks',LIB.principles.find(p=>p.id==='tasks'),{})],['presentation',Export.compose(vm,{sub:sub,mode:'szene'},'app')]].forEach(pair=>{document.body.insertAdjacentHTML('beforeend','<div id="probe">'+pair[1]+'</div>');var el=document.getElementById('probe');out.push({world:w.id,view:pair[0],ok:!!el.querySelector('.m3,.pr,.slide')});el.remove();});});return out;})()`);
 check('five existing university worlds × scene, principle and presentation',legacy.length===15&&legacy.every(x=>x.ok));
 for(const kind of E.kinds){
  const p=E.example(kind);
  const result=await page.eval(`(()=>{var p=${JSON.stringify(p)},out=[];p.scenes.forEach(sc=>{var vm=ProjectCore.compileScene(p,sc.id);document.body.insertAdjacentHTML('beforeend','<div id="probe" style="width:1440px;height:810px">'+M365.app(vm,ProjectCore.capabilities().profiles[sc.profile].renderer,{})+'</div>');var el=document.getElementById('probe');out.push({scene:sc.id,fit:Export.fitIssues(el),cards:el.querySelectorAll('[data-task-id]').length});el.remove();});return out;})()`);
  check(kind+': all six screens have no clipping',result.every(x=>x.fit.length===0));
 }
 const placement=E.placement();
 const fits=await page.eval(`(()=>{var p=${JSON.stringify(placement)};return p.slides.map((sl,i)=>{var plan=ProjectCore.slidePlan(p,i);document.body.insertAdjacentHTML('beforeend','<div id="probe">'+Export.compose(ProjectCore.compile(p,i),plan.params,plan.kind,plan.meta)+'</div>');var el=document.getElementById('probe'),fit=Export.fitIssues(el);el.remove();return fit;});})()`);
 check('house/Teams/app and personal-plan compositions fit all six scenes',fits.every(x=>x.length===0));
 const p=E.example(E.kinds[0]);p.tasks[0].title='<img src=x onerror="window.injected=true">';
 check('task titles are escaped, not interpreted as markup',await page.eval(`(()=>{var p=${JSON.stringify(p)};document.body.insertAdjacentHTML('beforeend','<div id="probe">'+M365.app(ProjectCore.compileScene(p,'sc-main'),'planner',{})+'</div>');var el=document.getElementById('probe'),ok=el.textContent.includes('<img src=')&&!el.querySelector('img')&&!window.injected;el.remove();return ok;})()`));
 check('no browser script errors',page.errors.length===0);
}finally{await page.close();await new Promise(r=>server.close(r));}
const client=new Client({name:'planner-usecase-test',version:'1.0'});
try{
 await client.connect(new StdioClientTransport({command:process.execPath,args:[join(ROOT,'tools/mcp-server.mjs')],env:{...process.env,MTP_ARTIFACT_DIR:mkdtempSync(join(tmpdir(),'planner-mcp-'))},stderr:'ignore'}));
 const caps=(await client.callTool({name:'get_capabilities',arguments:{}})).structuredContent;
 check('local MCP advertises capability 8 and four Planner examples',caps.capabilityVersion===8&&E.kinds.every(k=>caps.examples.includes(k)));
 const project=(await client.callTool({name:'get_example',arguments:{kind:E.kinds[0]}})).structuredContent;
 check('MCP example has explicit view configuration',project.scenes[0].view==='board');
 const context=(await client.callTool({name:'get_example',arguments:{kind:'planner-placement'}})).structuredContent;
 check('MCP discovers canonical team and personal plan definitions',context.plannerPlans.length===3&&context.plannerPlans[2].scope==='personal');
 context.slides=context.slides.filter((s,i)=>i===0||i===3);
 const placed=(await client.callTool({name:'render_project',arguments:{project:context}})).structuredContent;
 check('MCP exports shared-house and personal-plan teaching compositions',placed.ok&&placed.slides.length===2);
 const components=['sc-main','sc-grid','sc-schedule','sc-charts'].map(scene=>({scene,view:'content'}));
 const m=(await client.callTool({name:'render_components',arguments:{project,components,scale:1}})).structuredContent;
 check('MCP renders all four new views as components',m.ok&&m.components.length===4);
 for(const c of m.components){const r=await client.readResource({uri:c.uri});const b=Buffer.from(r.contents[0].blob,'base64');check('MCP PNG '+c.scene,b.subarray(1,4).toString()==='PNG'&&b.readUInt32BE(16)===c.width);}
 const invalid=E.example('planner-project');invalid.scenes[0].groupBy='progress';
 const bad=await renderComponents(invalid,[{scene:'sc-main',view:'bucket',select:{bucket:'Vorbereitung'}}]);
 check('bucket excerpt rejected when the board is grouped by progress',!bad.ok);
}finally{await client.close();}
console.log(checks+' browser/MCP checks passed');
