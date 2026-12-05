import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const source=await readFile(new URL('../supabase/functions/manage-user/index.ts',import.meta.url),'utf8');
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
assert.equal(compiled.diagnostics.length,0);
const actorId='00000000-0000-4000-8000-000000000001';
function endpoint(actor={role:'admin',active:true,congregation_id:null},records={}){
  let handler;const writes=[];
  const service={auth:{getUser:async(token)=>token==='valid'?{data:{user:{id:actorId}}}:{data:{user:null},error:new Error('Invalid token')},admin:{createUser:async data=>{writes.push({action:'createAuth',data});return {data:{user:{id:'00000000-0000-4000-8000-000000000009'}}};},updateUserById:async(...args)=>{writes.push({action:'updateAuth',args});return {};},deleteUser:async()=>({})}},from(table){return {select:()=>({eq:(column,value)=>({single:async()=>({data:table==='profiles'?(column==='id'&&value!==actorId?records.targetProfile??actor:actor):records[table]??{id:'branch'}}),maybeSingle:async()=>({data:records.existingProfile??null})})}),upsert:async data=>{writes.push({action:'upsert',data});return {};},insert:async data=>{writes.push({action:'audit',data});return {};}};}};
  new vm.Script(compiled.outputText).runInNewContext({exports:{},require:()=>({createClient:()=>service}),Deno:{env:{get:()=>''},serve:fn=>{handler=fn;}},Response,console});
  return {writes,call:async(body,token='valid')=>{const response=await handler(new Request('https://example.test/manage-user',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}));return {status:response.status,data:await response.json()};}};
}
const valid={name:'Usuário de teste',email:'teste@example.test',password:'SenhaDeTeste123',role:'consulta',active:true,congregation_id:null};
test('user management verifies identity and authorization before Auth writes',async()=>{
  for(const [actor,token,status] of [[{role:'admin',active:true,congregation_id:null},'',401],[{role:'admin',active:true,congregation_id:null},'invalid',401],[{role:'tesoureiro',active:true,congregation_id:null},'valid',403],[{role:'admin',active:false,congregation_id:null},'valid',403],[{role:'admin',active:true,congregation_id:'branch'},'valid',403]]){
    const api=endpoint(actor);assert.equal((await api.call(valid,token)).status,status);assert.equal(api.writes.length,0);
  }
});
test('invalid roles, passwords and foreign signatures cause no Auth mutation',async()=>{
  for(const body of [{...valid,role:'owner'},{...valid,password:'short'},{...valid,role:'admin',congregation_id:'branch'},{...valid,signature_path:'users/someone-else/sign.png'},{...valid,id:actorId,role:'consulta'},{...valid,id:actorId,role:'admin',active:false}]){
    const api=endpoint();assert.equal((await api.call(body)).status,400);assert.equal(api.writes.length,0);
  }
});
test('authorized user creation persists requested scope and audit actor',async()=>{
  const api=endpoint();const result=await api.call({...valid,congregation_id:'branch'});assert.equal(result.status,200);
  const profile=api.writes.find(item=>item.action==='upsert').data;assert.equal(profile.role,'consulta');assert.equal(profile.congregation_id,'branch');assert(!('password' in profile));
  assert.equal(api.writes.find(item=>item.action==='audit').data.user_id,actorId);
});

test('responsibility-bound users cannot claim broader roles and valid department access stays scoped',async()=>{
 const member='00000000-0000-4000-8000-000000000011',term='00000000-0000-4000-8000-000000000012',branch='00000000-0000-4000-8000-000000000013';
 const records={members:{id:member,active:true},leadership_terms:{id:term,member_id:member,scope:'department',department_id:'department',role:'tesoureiro',starts_on:'2020-01-01',ends_on:null,voided_at:null},departments:{congregation_id:branch}};
 const body={...valid,member_id:member,leadership_term_id:term,role:'departamento',congregation_id:branch};
 const denied=endpoint(undefined,records);assert.equal((await denied.call({...body,role:'tesoureiro'})).status,400);assert.equal(denied.writes.length,0);
 const accepted=endpoint(undefined,records);assert.equal((await accepted.call(body)).status,200);assert.equal(accepted.writes.find(w=>w.action==='upsert').data.leadership_term_id,term);
 const expired=endpoint(undefined,{...records,leadership_terms:{...records.leadership_terms,ends_on:'2021-01-01'}});assert.equal((await expired.call(body)).status,400);assert.equal(expired.writes.length,0);
});
test('an expired president cannot use stale stored admin status to manage users',async()=>{
 const actor={role:'admin',active:true,congregation_id:null,member_id:'member',leadership_term_id:'term'};
 const api=endpoint(actor,{members:{id:'member',active:true},leadership_terms:{member_id:'member',starts_on:'2020-01-01',ends_on:'2021-01-01',voided_at:null}});
 assert.equal((await api.call(valid)).status,403);assert.equal(api.writes.length,0);
});

test('older clients preserve existing responsibility links on profile edits',async()=>{
 const member='00000000-0000-4000-8000-000000000011',term='00000000-0000-4000-8000-000000000012',target='00000000-0000-4000-8000-000000000014',branch='00000000-0000-4000-8000-000000000013';
 const api=endpoint(undefined,{targetProfile:{member_id:member,leadership_term_id:term},members:{id:member,active:true},leadership_terms:{id:term,member_id:member,scope:'congregation',congregation_id:branch,role:'secretario',starts_on:'2020-01-01',ends_on:null,voided_at:null}});
 const result=await api.call({...valid,id:target,role:'secretaria',congregation_id:branch});
 assert.equal(result.status,200,JSON.stringify(result.data));
 const profile=api.writes.find(w=>w.action==='upsert').data;assert.equal(profile.member_id,member);assert.equal(profile.leadership_term_id,term);
});
