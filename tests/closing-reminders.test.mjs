import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';
const source=await readFile(new URL('../apps/onechurch/src/lib/closing-reminders.ts',import.meta.url),'utf8');
const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
const prefix='onechurch-month-close-',key='onechurch.month-closing-reminders.v1';
function fixture(options={}){
 const storage=new Map(options.storage||[]),scheduled=new Map([['agenda-original',{identifier:'agenda-original'}],...(options.scheduled||[])]),calls=[];let listener,count=0;
 const notifications={AndroidImportance:{DEFAULT:3},SchedulableTriggerInputTypes:{DATE:'date'},setNotificationChannelAsync:async()=>{},getPermissionsAsync:async()=>({granted:options.allowed!==false}),requestPermissionsAsync:async()=>({granted:options.allowed!==false}),getAllScheduledNotificationsAsync:async()=>{if(options.gate)await options.gate;return [...scheduled.values()];},scheduleNotificationAsync:async request=>{if(++count===options.failAt)throw Error('Schedule failed');scheduled.set(request.identifier,request);calls.push(request);return request.identifier;},cancelScheduledNotificationAsync:async id=>{scheduled.delete(id);},addNotificationResponseReceivedListener:fn=>{listener=fn;return {remove(){listener=null;}};},getLastNotificationResponseAsync:async()=>null};
 const exports={};new vm.Script(code).runInNewContext({exports,require:name=>name.includes('async-storage')?{getItem:async k=>storage.get(k)||null,setItem:async(k,v)=>{storage.set(k,v);},removeItem:async k=>{storage.delete(k);}}:name==='expo-notifications'?notifications:name==='react-native'?{Platform:{OS:'android'}}:{nextClosingDates:()=>[{key:'2027-01',date:new Date('2027-01-02T12:00:00Z')},{key:'2027-02',date:new Date('2027-02-06T12:00:00Z')}]},Date});return {api:exports,storage,scheduled,calls,open:async(type,id)=>{listener?.({notification:{request:{identifier:id,content:{data:{type}}}}});await new Promise(r=>setTimeout(r,0));}};
}
test('local monthly notifications require opt-in, never request a push token, and do not duplicate',async()=>{
 const f=fixture();assert.equal((await f.api.syncClosingReminders('admin')).enabled,false);assert.equal(f.calls.length,0);
 await f.api.enableClosingReminders('admin');assert.equal(f.calls.length,2);assert.equal(f.storage.get(key),'admin');assert.equal(f.calls[0].content.data.type,'month_closing');assert.ok(!('congregationId' in f.calls[0].content.data));
 await f.api.syncClosingReminders('admin');assert.equal(f.calls.length,2);await f.api.disableClosingReminders();assert.equal(f.scheduled.size,1);assert.ok(f.scheduled.has('agenda-original'));assert.ok(!f.storage.has(key));
});
test('permission denial and partial scheduling failure leave no new consent or orphan alarms',async()=>{
 const denied=fixture({allowed:false});await assert.rejects(()=>denied.api.enableClosingReminders('admin'),/Permita/);assert.equal(denied.scheduled.size,1);assert.ok(!denied.storage.has(key));
 const failed=fixture({failAt:2});await assert.rejects(()=>failed.api.enableClosingReminders('admin'),/Schedule failed/);assert.equal(failed.scheduled.size,1);assert.ok(!failed.storage.has(key));
});
test('logout cancellation runs after an in-flight scheduling operation and preserves agenda notifications',async()=>{
 let release;const gate=new Promise(r=>{release=r;});const f=fixture({gate});const pending=f.api.enableClosingReminders('admin');const cancel=f.api.disableClosingReminders();release();await Promise.all([pending,cancel]);assert.equal(f.scheduled.size,1);assert.ok(!f.storage.has(key));
});
test('monthly notification taps open accounting once and ignore agenda messages',async()=>{
 const f=fixture();let opened=0;const stop=f.api.listenForClosingReminder(()=>{opened++;});await f.open('agenda','a');assert.equal(opened,0);await f.open('month_closing',prefix+'2027-01');await f.open('month_closing',prefix+'2027-01');assert.equal(opened,1);stop();
});
test('permission revocation or account change cancels the previous monthly schedule only',async()=>{
 for(const options of [{allowed:false},{allowed:true}]){const f=fixture({...options,storage:[[key,'admin']],scheduled:[[prefix+'old',{identifier:prefix+'old'}]]});const state=await f.api.syncClosingReminders(options.allowed?'other-admin':'admin');assert.equal(state.enabled,false);assert.equal(f.scheduled.size,1);assert.ok(f.scheduled.has('agenda-original'));assert.ok(!f.storage.has(key));}
});
