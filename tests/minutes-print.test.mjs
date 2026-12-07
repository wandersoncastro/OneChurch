import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
const sources=await Promise.all(['minutes','minutes-html'].map(name=>readFile(new URL('../apps/onechurch/src/lib/'+name+'.ts',import.meta.url),'utf8')));
const modules=[];for(const source of sources){const exports={};const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new vm.Script(js).runInNewContext({exports,require:()=>modules[0],Intl,Date});modules.push(exports);}
test('minute print escapes private user text and uses the saved event snapshot',()=>{
 const event={title:'Título alterado na agenda',starts_at:'2026-12-07T18:00:00-03:00',location:'Local novo'};
 const doc={version:3,status:'finalizada',updated_at:'2026-12-07T18:00:00-03:00',context:{title:'Culto original',congregation_name:'Congregação original',starts_at:'2026-12-06T18:00:00-03:00',location:'Templo'},notes:'<script>alert(1)</script>',items:[{kind:'pregacao',name:'Convidado <img src=x>',member_id:null,time:'19:00',book:'João',chapter:'3',verses:'16-18',notes:'Mensagem',title:'',harp_number:''}]};
 const html=modules[1].minutesHtml(event,'Nome alterado',doc);assert.ok(html.includes('Culto original'));assert.ok(html.includes('Congregação original'));assert.ok(html.includes('João 3:16-18'));assert.ok(html.includes('Finalizada'));assert.ok(!html.includes('Título alterado'));assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img src=x>'));assert.ok(html.includes('&lt;script&gt;'));assert.ok(html.includes('size:A4'));
});
