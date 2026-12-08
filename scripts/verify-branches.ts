// Runs the live graph's real validation, If nodes and expressions with explicit API doubles.
// This is integration simulation, not a live Groq/Google verification.
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const root=resolve(import.meta.dir,'..');
const temporary=mkdtempSync(join(tmpdir(),'leadflow-branches-'));
const lead=await Bun.file(join(root,'fixtures/hot-lead.json')).json();
const groq=await Bun.file(join(root,'fixtures/groq-response.json')).json();
const results:any[]=[];
try {
  for(const scenario of ['new','invalid','duplicate','bad-model']) {
    const w=await Bun.file(join(root,'workflows/leadflow-live.json')).json();
    w.id='LeadFlowProbe001'; w.name='SIMULATED branch probe';
    const trigger=w.nodes.find((n:any)=>n.name==='Lead webhook');
    trigger.type='n8n-nodes-base.manualTrigger';trigger.typeVersion=1;trigger.parameters={};delete trigger.webhookId;
    const seed={id:'seed',name:'Synthetic request',type:'n8n-nodes-base.code',typeVersion:2,position:[0,200],parameters:{jsCode:`return [{json:{body:${JSON.stringify(scenario==='invalid'?{...lead,email:'bad'}:lead)}}}];`}};
    w.nodes.push(seed);w.connections['Lead webhook']={main:[[{node:seed.name,type:'main',index:0}]]};w.connections[seed.name]={main:[[{node:'Validate lead',type:'main',index:0}]]};
    for(const n of w.nodes) {
      let code:string|undefined;
      if(n.name==='Find duplicate') code=`return [{json:${JSON.stringify(scenario==='duplicate'?{lead_key:lead.email}:{})}}];`;
      if(n.name==='Groq extraction') code=`if (!$input.first().json.request.response_format.json_schema.strict) throw Error('NO_STRUCTURED_REQUEST'); return [{json:${JSON.stringify(scenario==='bad-model'?{choices:[]}:groq)}}];`;
      if(n.name==='Reserve CRM row') code='return $input.all();';
      if(n.name==='Create Gmail draft') code='return [{json:{id:"SIMULATED-draft-id"}}];';
      if(n.type==='n8n-nodes-base.respondToWebhook') {
        // Retain the actual expression, evaluated by n8n's Code execution context.
        const expression=n.parameters.responseBody.slice(3,-2).trim();
        code=`return [{json:{http_status:${n.parameters.options.responseCode},body:(${expression})}}];`;
      }
      if(code!==undefined){n.type='n8n-nodes-base.code';n.typeVersion=2;n.parameters={mode:'runOnceForAllItems',jsCode:code};delete n.retryOnFail;delete n.alwaysOutputData;}
    }
    writeFileSync(join(temporary,'probe.json'),JSON.stringify(w));
    let stdout='';
    try {
      stdout=execFileSync('docker',['run','--rm','--network','none','-e','N8N_DIAGNOSTICS_ENABLED=false','-e','N8N_VERSION_NOTIFICATIONS_ENABLED=false','-v',`${temporary}:/probe:ro`,'--entrypoint','sh','docker.n8n.io/n8nio/n8n:2.50.8','-c','n8n import:workflow --input=/probe/probe.json && n8n execute --id=LeadFlowProbe001'],{encoding:'utf8',maxBuffer:20e6});
    }catch(error:any){stdout=String(error.stdout??'');if(scenario!=='bad-model')throw error;}
    if(scenario==='bad-model'){
      if(!stdout.includes('MODEL_INCOMPLETE'))throw Error('Model failure not observed');
      results.push({scenario,status:'passed',observed:'MODEL_INCOMPLETE; downstream side effects stopped'});continue;
    }
    const marker=stdout.indexOf('{\n  "data"');if(marker<0)throw Error('No result JSON for '+scenario);
    const execution=JSON.parse(stdout.slice(marker));if(execution.status!=='success')throw Error('Probe execution failed');
    const runs=execution.data.resultData.runData;
    const last=scenario==='new'?'Accepted response':scenario==='invalid'?'Reject input':'Duplicate response';
    const result=runs[last][0].data.main[0][0].json;
    if(result.http_status!==(scenario==='new'?201:scenario==='invalid'?400:200))throw Error('Wrong status '+scenario);
    if(scenario!=='new'&&runs['Create Gmail draft'])throw Error('Draft unexpectedly reached');
    if(scenario==='invalid'&&runs['Find duplicate'])throw Error('Invalid input reached Sheets');
    if(scenario==='duplicate'&&runs['Groq extraction'])throw Error('Duplicate reached Groq');
    results.push({scenario,status:'passed',result,reachedNodes:Object.keys(runs)});
  }
  writeFileSync(join(root,'evidence/simulated-branches.json'),JSON.stringify({mode:'REAL n8n graph execution, SIMULATED APIs and webhook transport',results},null,2)+'\n');
  console.log('PASS four live-graph branch probes with explicit API doubles. No live integrations tested.');
} finally {rmSync(temporary,{recursive:true,force:true});}
