import {leadflowCore} from '../src/core';
import {mkdir} from 'node:fs/promises';
const root = new URL('../', import.meta.url);
await mkdir(new URL('workflows/', root), {recursive: true});
const js = (await Bun.Transpiler.prototype.transform.call(new Bun.Transpiler({loader: 'ts'}), `const core = (${leadflowCore.toString()})();`));
const nodes: any[] = []; const connections: any = {};
function node(name: string, type: string, version: number, parameters: any, extras = {}) {
  const n = {id: `lf-${nodes.length + 1}`, name, type: `n8n-nodes-base.${type}`, typeVersion: version, position: [nodes.length * 240, 0], parameters, ...extras}; nodes.push(n); return name;
}
function link(a: string, b: string, index = 0) {
  connections[a] ??= {main: []}; connections[a].main[index] ??= []; connections[a].main[index].push({node: b, type: 'main', index: 0});
}
const code = (name: string, body: string) => node(name, 'code', 2, {mode: 'runOnceForAllItems', jsCode: js + '\n' + body});
function condition(name: string, expression: string) {
  return node(name, 'if', 2.2, {conditions: {options: {caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2}, conditions: [{id: name, leftValue: expression, rightValue: '', operator: {type: 'boolean', operation: 'true', singleValue: true}}], combinator: 'and'}, options: {}});
}
function respond(name: string, status: number, body: string) {
  return node(name, 'respondToWebhook', 1.4, {respondWith: 'json', responseBody: body, options: {responseCode: status}});
}
function sheet(name: string, operation: string, more: any, extra = {}) {
  return node(name, 'googleSheets', 4.7, {operation, documentId: {__rl: true, value: 'REPLACE_SPREADSHEET_ID', mode: 'id'}, sheetName: {__rl: true, value: 'Leads', mode: 'name'}, ...more}, extra);
}
node('Lead webhook', 'webhook', 2, {httpMethod: 'POST', path: 'leadflow-ai', authentication: 'headerAuth', responseMode: 'responseNode', options: {}}, {webhookId: 'leadflow-ai-webhook'});
code('Validate lead', `try { return [{json: {valid: true, lead: core.validate($input.first().json.body)}}]; } catch { return [{json: {valid: false, error: 'INVALID_LEAD'}}]; }`);
condition('Valid input?', '={{ $json.valid }}');
respond('Reject input', 400, '={{ {status: "rejected", error: "Provide valid name, email, message (10–4000 chars), and consent: true"} }}');
sheet('Find duplicate', 'read', {filtersUI: {values: [{lookupColumn: 'lead_key', lookupValue: "={{ $('Validate lead').first().json.lead.lead_key }}"}]}, options: {}}, {alwaysOutputData: true});
code('Check duplicate', `const lead = $('Validate lead').first().json.lead; return [{json: {duplicate: core.isDuplicate($input.all().map(i => i.json), lead.lead_key), lead}}];`);
condition('Already recorded?', '={{ $json.duplicate }}');
respond('Duplicate response', 200, '={{ {status: "duplicate", message: "Already recorded; no draft created. Reconcile pending CRM entries manually."} }}');
code('Build Groq request', `return [{json: {request: core.request($input.first().json.lead)}}];`);
node('Groq extraction', 'httpRequest', 4.2, {method: 'POST', url: 'https://api.groq.com/openai/v1/chat/completions', authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', sendBody: true, specifyBody: 'json', jsonBody: '={{ $json.request }}', options: {timeout: 45000}}, {retryOnFail: true, maxTries: 2, waitBetweenTries: 1500});
code('Validate and score', `const facts = core.extract($input.first().json); return [{json: core.qualify($('Validate lead').first().json.lead, facts)}];`);
sheet('Reserve CRM row', 'append', {columns: {mappingMode: 'autoMapInputData', value: {}}, options: {cellFormat: 'RAW'}});
node('Create Gmail draft', 'gmail', 2.1, {resource: 'draft', operation: 'create', subject: "={{ $('Validate and score').first().json.draft_subject }}", emailType: 'text', message: "={{ $('Validate and score').first().json.draft_body }}", options: {sendTo: "={{ $('Validate lead').first().json.lead.email }}"}});
respond('Accepted response', 201, '={{ {status: "draft_created", score: $("Validate and score").first().json.score, priority: $("Validate and score").first().json.priority, draft_id: $json.id, human_review_required: true} }}');
link('Lead webhook','Validate lead'); link('Validate lead','Valid input?'); link('Valid input?','Find duplicate'); link('Valid input?','Reject input',1);
link('Find duplicate','Check duplicate'); link('Check duplicate','Already recorded?'); link('Already recorded?','Duplicate response'); link('Already recorded?','Build Groq request',1);
for (const [a,b] of [['Build Groq request','Groq extraction'],['Groq extraction','Validate and score'],['Validate and score','Reserve CRM row'],['Reserve CRM row','Create Gmail draft'],['Create Gmail draft','Accepted response']]) link(a,b);
const workflow = {id: 'LeadFlowLive0001', name: 'LeadFlow AI — live integrations (configure credentials)', nodes, connections, active: false, settings: {executionOrder: 'v1', saveDataErrorExecution: 'all', saveDataSuccessExecution: 'none', executionTimeout: 120}, pinData: {}, tags: []};
await Bun.write(new URL('workflows/leadflow-live.json', root), JSON.stringify(workflow, null, 2) + '\n');
const lead = await Bun.file(new URL('fixtures/hot-lead.json',root)).json();
const response = await Bun.file(new URL('fixtures/groq-response.json',root)).json();
const demoCode = js + `\nconst lead = core.validate(${JSON.stringify(lead)});\nconst row = core.qualify(lead, core.extract(${JSON.stringify(response)}));\nconst duplicateSuppressed = core.isDuplicate([row], lead.lead_key);\nif (row.score !== 100 || row.priority !== 'hot' || !duplicateSuppressed) throw new Error('DEMO_ASSERTION');\nreturn [{json: {mode: 'SIMULATED — no API calls', extraction: 'fixture, not live AI', crm: 'in-memory fixture, not Google Sheets', gmail: 'preview only, not a Gmail draft', row, duplicateSuppressed}}];`;
await Bun.write(new URL('workflows/leadflow-offline-demo.json',root), JSON.stringify({name:'LeadFlow AI — offline demo (simulated integrations)',active:false,nodes:[{id:'demo-trigger',name:'Run demo',type:'n8n-nodes-base.manualTrigger',typeVersion:1,position:[0,0],parameters:{}},{id:'demo-core',name:'Qualify synthetic lead',type:'n8n-nodes-base.code',typeVersion:2,position:[260,0],parameters:{mode:'runOnceForAllItems',jsCode:demoCode}}],connections:{'Run demo':{main:[[{node:'Qualify synthetic lead',type:'main',index:0}]]}},settings:{executionOrder:'v1'},pinData:{}},null,2)+'\n');
await Bun.write(new URL('workflows/leadflow-errors.json',root),JSON.stringify({name:'LeadFlow AI — error record (no outbound alerts)',active:false,nodes:[{id:'errors',name:'On workflow error',type:'n8n-nodes-base.errorTrigger',typeVersion:1,position:[0,0],parameters:{}},{id:'sanitize',name:'Sanitize error record',type:'n8n-nodes-base.code',typeVersion:2,position:[260,0],parameters:{jsCode:'const e = $input.first().json; return [{json: {workflow: e.workflow?.name ?? "unknown", execution_id: e.execution?.id ?? null, failed_node: e.execution?.lastNodeExecuted ?? null, status: "failed_requires_reconciliation", action: "Inspect failed execution locally. Check CRM reservation and Gmail Drafts before retrying. Do not replay non-idempotent nodes blindly."}}];'}}],connections:{'On workflow error':{main:[[{node:'Sanitize error record',type:'main',index:0}]]}},settings:{executionOrder:'v1',saveDataSuccessExecution:'all'},pinData:{}},null,2)+'\n');
console.log('Built 3 sanitized workflows from shared core.');
// Stable local IDs support repeatable CLI import/execute. UI imports can assign new IDs.
for (const [file, id] of [['leadflow-offline-demo.json','LeadFlowDemo0001'],['leadflow-errors.json','LeadFlowError001']]) {
  const url = new URL('workflows/'+file,root); const w = await Bun.file(url).json(); w.id = id;
  await Bun.write(url,JSON.stringify(w,null,2)+'\n');
}
