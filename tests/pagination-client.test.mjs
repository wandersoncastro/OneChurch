import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
function harness(){
 const slots=[],effects=[],requests=[];let index=0,dirty=false,output,args=['members',{},false];
 const react={useState(initial){const i=index++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],next=>{const value=typeof next==='function'?next(slots[i]):next;if(!Object.is(value,slots[i])){slots[i]=value;dirty=true;}}];},useRef(initial){const i=index++;return slots[i]??(slots[i]={current:initial});},useEffect(fn,deps){const i=index++;if(!slots[i]||deps.some((v,k)=>!Object.is(v,slots[i].deps[k]))){slots[i]?.cleanup?.();slots[i]={deps};effects.push(()=>{slots[i].cleanup=fn();});}}};
 const apiClient={rpc(name,parameters){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});const request={name,parameters,resolve,reject,signal:null};requests.push(request);return {abortSignal(signal){request.signal=signal;return this;},then(a,b){return promise.then(a,b);}};}};
 const code=ts.transpileModule(fs.readFileSync('apps/onechurch/src/lib/pagination.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const module={exports:{}};vm.runInNewContext(code,{module,exports:module.exports,AbortController,setTimeout,clearTimeout,require:name=>name==='react'?react:{client:()=>apiClient}});
 function render(next=args){args=next;let passes=0;do{dirty=false;index=0;output=module.exports.usePage(...args);while(effects.length)effects.shift()();assert(++passes<20,'render loop');}while(dirty);return output;}
 async function settle(){await new Promise(setImmediate);return render();}
 return {requests,render,settle,get output(){return output;}};
}
test('closed pages make no request; opening fetches just 25 and changing page requests the next offset',async()=>{
 const h=harness();let view=h.render();assert.equal(h.requests.length,0);const empty=view.rows;view=h.render();assert.equal(view.rows,empty,'idle empty rows must keep their reference');
 view=h.render(['members',{},true]);assert.equal(h.requests.length,1);assert.equal(h.requests[0].parameters.p_limit,25);h.requests[0].resolve({data:{rows:[{id:'first'}],total:60},error:null});view=await h.settle();assert.equal(view.rows[0].id,'first');view.setPage(1);view=h.render();assert.equal(view.rows.length,0,'do not flash the previous page');assert.equal(h.requests[1].parameters.p_offset,25);
});
test('new filters reset page and stale replies cannot replace the new search or survive page closure',async()=>{
 const h=harness();h.render(['members',{search:'old'},true]);const old=h.requests[0];h.render(['members',{search:'new'},true]);assert.equal(old.signal.aborted,true);const current=h.requests[1];assert.equal(current.parameters.p_offset,0);current.resolve({data:{rows:[{id:'new'}],total:1},error:null});await h.settle();old.resolve({data:{rows:[{id:'stale'}],total:99},error:null});let view=await h.settle();assert.equal(view.rows[0].id,'new');view=h.render(['members',{search:'new'},false]);assert.equal(view.rows.length,0);assert.equal(current.signal.aborted,true);
});
test('request errors stop the loading state and refreshing retries only the current page',async()=>{
 const h=harness();h.render(['members',{},true]);h.requests[0].resolve({data:null,error:Error('offline')});let view=await h.settle();assert.equal(view.loading,false);assert.equal(view.error,'offline');view.refresh();h.render();assert.equal(h.requests.length,2);assert.equal(h.requests[1].parameters.p_offset,0);
});
