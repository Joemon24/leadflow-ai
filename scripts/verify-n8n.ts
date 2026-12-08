import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const image = 'docker.n8n.io/n8nio/n8n:2.50.8';
const root = resolve(import.meta.dir, '..');
mkdirSync(resolve(root,'evidence'),{recursive:true});
const checker = `
const fs = require('fs');
const base = '/usr/local/lib/node_modules/n8n/node_modules/n8n-nodes-base';
const metadata = require(base + '/package.json');
const helpers = require('/usr/local/lib/node_modules/n8n/node_modules/n8n-workflow');
const classes = {webhook:'Webhook',code:'Code',if:'If',respondToWebhook:'RespondToWebhook',googleSheets:'GoogleSheets',gmail:'Gmail',httpRequest:'HttpRequest',manualTrigger:'ManualTrigger',errorTrigger:'ErrorTrigger'};
let checked = 0;
for (const file of fs.readdirSync('/project/workflows').filter(x=>x.endsWith('.json'))) {
 const w = JSON.parse(fs.readFileSync('/project/workflows/'+file,'utf8'));
 for (const n of w.nodes) {
  const className = classes[n.type.split('.').pop()];
  if (!className) throw Error('Unknown node '+n.type);
  const path = metadata.n8n.nodes.find(x=>x.endsWith('/'+className+'.node.js'));
  if (!path) throw Error('Node unavailable '+n.type);
  let type = new (require(base+'/'+path)[className])();
  if (type.getNodeType) type = type.getNodeType(n.typeVersion);
  const d = type.description;
  if (!(Array.isArray(d.version)?d.version:[d.version]).includes(n.typeVersion)) throw Error('Unavailable version '+n.name);
  const parameters = helpers.getNodeParameters(d.properties,n.parameters,true,false,n,d);
  const issues = helpers.getNodeParametersIssues(d.properties,{...n,parameters},d);
  if (issues) throw Error(n.name+': '+JSON.stringify(issues));
  checked++;
 }
 console.log('PASS registered node parameters: '+file);
}
console.log('Checked '+checked+' nodes against installed n8n 2.50.8. Credential authorization is not checked.');
`;
const common = ['run','--rm','--network','none','-e','N8N_DIAGNOSTICS_ENABLED=false','-e','N8N_VERSION_NOTIFICATIONS_ENABLED=false','-v',`${root}/workflows:/project/workflows:ro`];
const schemaLog = execFileSync('docker',[...common,'--entrypoint','node',image,'-e',checker],{encoding:'utf8',maxBuffer:20e6});
writeFileSync(resolve(root,'evidence/node-compatibility.txt'),schemaLog);
console.log(schemaLog);
const runtime = execFileSync('docker',[...common,'--entrypoint','sh',image,'-c','n8n import:workflow --separate --input=/project/workflows && n8n execute --id=LeadFlowDemo0001'],{encoding:'utf8',maxBuffer:20e6});
if (!runtime.includes('Successfully imported 3 workflows.')) throw new Error('Import failed');
const marker = runtime.indexOf('{\n  "data"');
if (marker < 0) throw new Error('Execution JSON not found');
const execution = JSON.parse(runtime.slice(marker));
if (execution.status !== 'success' || execution.finished !== true) throw new Error('Demo did not finish');
const demo = execution.data.resultData.runData['Qualify synthetic lead'][0].data.main[0][0].json;
if (demo.row.score !== 100 || demo.row.priority !== 'hot' || !demo.duplicateSuppressed) throw new Error('Wrong demo result');
// Persist only synthetic results, not internal runtime tokens or machine state.
const report = {image, importedWorkflows:3, status:execution.status, finished:execution.finished, demo, network:'none', liveIntegrationsTested:false};
writeFileSync(resolve(root,'evidence/n8n-runtime.json'),JSON.stringify(report,null,2)+'\n');
console.log('PASS n8n CLI import of 3 workflows and offline execution: score=100, hot, duplicate suppressed.');
