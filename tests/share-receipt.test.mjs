import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

function setup(navigator={}){
  const downloads=[],shares=[];
  const source=readFileSync(new URL('../apps/onechurch/src/lib/share.web.ts',import.meta.url),'utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  const context={module,exports:module.exports,Blob,File,Error,WeakMap,setTimeout:()=>{},URL:{createObjectURL:()=> 'blob:local-preview',revokeObjectURL:()=>{}},document:{createElement:()=>({click(){downloads.push(this.download);}})},navigator,
    require:name=>{assert.equal(name,'html-to-image');return {toBlob:async()=>new Blob(['receipt-image'],{type:'image/png'})};}};
  vm.runInNewContext(code,context);
  return {api:module.exports,ref:{current:{}},downloads,shares};
}

test('receipt sharing uses a prepared PNG file and the device share sheet',async()=>{
  let shared;
  const {api,ref,downloads}=setup({canShare:({files})=>files[0].type==='image/png',share:async data=>{shared=data;}});
  await api.prepareReceipt(ref,'comprovante-dizimo-000123.png');
  assert.equal(await api.shareReceipt(ref),'shared');
  assert.equal(shared.files[0].name,'comprovante-dizimo-000123.png');
  assert.equal(await shared.files[0].text(),'receipt-image');
  assert.equal(downloads.length,0);
});

test('unsupported file sharing downloads the PNG and reports the fallback',async()=>{
  const {api,ref,downloads}=setup({canShare:()=>false});
  await api.prepareReceipt(ref);
  assert.equal(await api.shareReceipt(ref),'downloaded');
  assert.deepEqual(downloads,['comprovante-dizimo.png']);
});

test('cancelling sharing never downloads or sends anything else',async()=>{
  const {api,ref,downloads}=setup({canShare:()=>true,share:async()=>{const error=new Error('cancelled');error.name='AbortError';throw error;}});
  await api.prepareReceipt(ref);
  assert.equal(await api.shareReceipt(ref),'cancelled');
  assert.equal(downloads.length,0);
});

test('receipt must be prepared before sharing, and download remains available',async()=>{
  const {api,ref,downloads}=setup();
  await assert.rejects(api.shareReceipt(ref),/preparação/);
  await api.prepareReceipt(ref,'comprovante.png');
  await api.downloadReceipt(ref);
  assert.deepEqual(downloads,['comprovante.png']);
});
