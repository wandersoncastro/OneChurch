import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const code=ts.transpileModule(fs.readFileSync('apps/onechurch/src/lib/expense-files.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness(platform='web'){
 const state={bytes:new TextEncoder().encode('%PDF-test'),canceled:false,size:9,uploads:0,rpcs:[],urls:[],failRpc:false};
 const storage={upload:async()=>{state.uploads++;return {error:null};},createSignedUrl:async(path,seconds)=>{state.urls.push({path,seconds});return {data:{signedUrl:'https://example.test/private-signed'},error:null};}};
 const modules={react:{},'react-native':{Platform:{OS:platform},Linking:{openURL:async url=>{state.opened=url;}}},'expo-crypto':{randomUUID:()=> 'random-id'},'expo-file-system':{File:class{async bytes(){return state.bytes;}}},'expo-document-picker':{getDocumentAsync:async()=>({canceled:state.canceled,assets:[{name:'nota.pdf',size:state.size,uri:'local-file',file:{arrayBuffer:async()=>state.bytes.buffer}}]})},'./supabase':{client:()=>({auth:{getUser:async()=>({data:{user:{id:'owner'}},error:null})},storage:{from:()=>storage},rpc:async(name,args)=>{state.rpcs.push({name,args});return {data:'entry-id',error:state.failRpc?Error('network'):null};}})}};
 const module={exports:{}};vm.runInNewContext(code,{module,exports:module.exports,Uint8Array,Error,require:name=>{assert.ok(name in modules);return modules[name];}});return {api:module.exports,state};
}
test('picker cancellation and invalid or oversized content never produce an attachment',async()=>{
 const {api,state}=harness();state.canceled=true;assert.equal(await api.pickExpenseFile(),null);state.canceled=false;state.size=10485761;await assert.rejects(api.pickExpenseFile(),/10 MB/);state.size=10;state.bytes=new TextEncoder().encode('<html>fake PDF');await assert.rejects(api.pickExpenseFile(),/PNG/);state.bytes=new Uint8Array(10485761);await assert.rejects(api.pickExpenseFile(),/10 MB/);
});
test('web and Android load actual bytes and infer PDF format from content',async()=>{
 for(const platform of ['web','android']){const {api}=harness(platform);const file=await api.pickExpenseFile();assert.equal(file.mime,'application/pdf');assert.equal(file.size,9);assert.equal(file.extension,'pdf');}
});
test('optional file and network retries keep one request and one uploaded object',async()=>{
 const {api,state}=harness();await api.saveExpense('request-1',{amount:10},null);assert.equal(state.uploads,0);assert.equal(state.rpcs[0].args.p_file,null);
 const file=await api.pickExpenseFile();state.failRpc=true;await assert.rejects(api.saveExpense('request-2',{amount:20},file),/network/);assert.equal(file.submitted,true);state.failRpc=false;await api.saveExpense('request-2',{amount:20},file);assert.equal(state.uploads,1);assert.equal(state.rpcs[1].args.p_request,state.rpcs[2].args.p_request);assert.equal(state.rpcs[1].args.p_file.path,state.rpcs[2].args.p_file.path);
});
test('opening a private proof requests a temporary URL lasting two minutes',async()=>{
 const {api,state}=harness();await api.openExpenseFile('owner/file.pdf');assert.equal(state.urls[0].seconds,120);assert.equal(state.opened,'https://example.test/private-signed');
});
