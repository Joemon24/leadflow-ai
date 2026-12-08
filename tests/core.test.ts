import {describe, test, expect} from 'bun:test';
import {leadflowCore} from '../src/core';
import leadFixture from '../fixtures/hot-lead.json';
import response from '../fixtures/groq-response.json';
const c = leadflowCore();
const facts = {service:'branding',budget_inr:150000,timeline_days:21,company:'Demo Studio',summary:'Needs branding.'};
const wrap = (x: any) => ({choices:[{finish_reason:'stop',message:{content:JSON.stringify(x)}}]});
describe('Webhook trust boundary', () => {
  test('valid fixture normalizes email', () => expect(c.validate({...leadFixture,email:' ASHA@example.com '}).lead_key).toBe('asha@example.com'));
  for (const [name, patch] of Object.entries({missingName:{name:undefined},emptyName:{name:' '},longName:{name:'a'.repeat(101)},invalidEmail:{email:'nope'},headerInjection:{email:'a@example.com\r\nBcc:x@example.com'},longEmail:{email:'a'.repeat(255)+'@example.com'},shortMessage:{message:'Hi'},longMessage:{message:'a'.repeat(4001)},noConsent:{consent:false},stringConsent:{consent:'true'}})) {
    test(name,()=>expect(()=>c.validate({...leadFixture,...patch})).toThrow());
  }
  test('null and array body rejected',()=>{expect(()=>c.validate(null)).toThrow();expect(()=>c.validate([])).toThrow();});
  test('untrusted fields cannot override email key or scoring',()=>{const lead=c.validate({...leadFixture,score:100,lead_key:'attacker@example.com'});expect(lead.lead_key).toBe(leadFixture.email);expect(lead).not.toHaveProperty('score');});
});
describe('LLM request and response boundary',()=>{
  test('strict schema and supported model are explicit',()=>{const r=c.request(c.validate(leadFixture));expect(r.model).toBe('openai/gpt-oss-20b');expect(r.response_format.json_schema.strict).toBe(true);expect(r.response_format.json_schema.schema.additionalProperties).toBe(false);});
  test('fixture parses',()=>expect(c.extract(response)).toEqual({...facts,summary:'Demo Studio needs branding for a product launch.'}));
  for (const [name, x] of Object.entries({extra:{...facts,score:100},missing:{service:'branding'},badService:{...facts,service:'send_email'},negative:{...facts,budget_inr:-1},stringNumber:{...facts,budget_inr:'150000'},largeNumber:{...facts,timeline_days:3651},emptySummary:{...facts,summary:''},largeSummary:{...facts,summary:'a'.repeat(601)},badCompany:{...facts,company:1},array:[]})) {
    test(name,()=>expect(()=>c.extract(wrap(x))).toThrow());
  }
  test('non JSON fails closed',()=>expect(()=>c.extract({choices:[{finish_reason:'stop',message:{content:'not json'}}]})).toThrow('MODEL_JSON'));
  test('truncation and refusals fail closed',()=>{expect(()=>c.extract({choices:[{finish_reason:'length',message:{content:'{}'}}]})).toThrow();expect(()=>c.extract({choices:[{finish_reason:'stop',message:{refusal:'no'}}]})).toThrow();});
});
describe('Deterministic scoring and safe CRM values',()=>{
  test('hot fixture scores 100',()=>expect(c.score(facts)).toMatchObject({score:100,priority:'hot'}));
  test('unknown facts score zero',()=>expect(c.score({...facts,service:'other',budget_inr:null,timeline_days:null,company:null})).toMatchObject({score:0,priority:'cold'}));
  for (const [budget,points] of [[0,0],[1,10],[29999,10],[30000,25],[99999,25],[100000,40]]) test('budget boundary '+budget,()=>expect(c.score({...facts,service:'other',budget_inr:budget,timeline_days:null,company:null}).score).toBe(points));
  test('warm threshold',()=>expect(c.score({...facts,budget_inr:null,timeline_days:90,company:null}).priority).toBe('warm'));
  test('deterministic repeat',()=>expect(c.score(facts)).toEqual(c.score(facts)));
  test('null timeline does not count as zero days',()=>expect(c.score({...facts,service:'other',budget_inr:null,timeline_days:null,company:null}).score).toBe(0));
  test('formula-like cells escaped',()=>{for(const value of ['=IMPORTXML("x")',' +SUM(1)','@bad','-bad']) expect(c.safeCell(value).startsWith("'")).toBe(true);});
  test('draft uses validated recipient identity and no invented price',()=>{const row=c.qualify(c.validate(leadFixture),facts);expect(row.email).toBe(leadFixture.email);expect(row.draft_body).toContain('branding');expect(row.draft_body).not.toContain('150000');expect(row.status).toBe('pending_review');});
  test('duplicate survives casing and whitespace',()=>expect(c.isDuplicate([{lead_key:' ASHA@EXAMPLE.COM '}],'asha@example.com')).toBe(true));
  test('empty result allows new lead',()=>expect(c.isDuplicate([{}],'asha@example.com')).toBe(false));
  test('different email is not a duplicate',()=>expect(c.isDuplicate([{lead_key:'other@example.com'}],'asha@example.com')).toBe(false));
});
describe('Export safety',()=>{
  test('live graph guards integrations and never sends',async()=>{
    const w=await Bun.file('workflows/leadflow-live.json').json();
    expect(w.active).toBe(false);
    const webhook=w.nodes.find((n:any)=>n.type.endsWith('.webhook'));
    expect(webhook.parameters.authentication).toBe('headerAuth');
    const gmail=w.nodes.find((n:any)=>n.type.endsWith('.gmail'));
    expect(gmail.parameters.resource).toBe('draft');expect(gmail.parameters.operation).toBe('create');expect(gmail.retryOnFail).not.toBe(true);
    expect(w.nodes.find((n:any)=>n.name==='Reserve CRM row').retryOnFail).not.toBe(true);
    expect(w.connections['Reserve CRM row'].main[0][0].node).toBe('Create Gmail draft');
    expect(w.connections['Valid input?'].main[1][0].node).toBe('Reject input');
    expect(w.connections['Already recorded?'].main[0][0].node).toBe('Duplicate response');
    for(const n of w.nodes) expect(n.credentials).toBeUndefined();
  });
});
