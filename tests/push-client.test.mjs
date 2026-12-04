import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const source=ts.transpileModule(fs.readFileSync('apps/onechurch/src/lib/push.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
function clientHarness(platform='android'){
  const state={storage:new Map(),permission:{granted:false},requested:{granted:true},requests:0,tokens:0,calls:[],failure:false,open:null,foreground:null,handler:null};
  const storage={getItem:async k=>state.storage.get(k)??null,setItem:async(k,v)=>{state.storage.set(k,v);}};
  const notifications={
    setNotificationHandler:h=>{state.handler=h;},AndroidImportance:{DEFAULT:3},
    setNotificationChannelAsync:async()=>{},getPermissionsAsync:async()=>state.permission,
    requestPermissionsAsync:async()=>{state.requests++;state.permission=state.requested;return state.requested;},
    getExpoPushTokenAsync:async()=>{state.tokens++;return {data:'ExpoPushToken[synthetic-test]'};},
    getLastNotificationResponseAsync:async()=>null,
    addNotificationResponseReceivedListener:fn=>{state.open=fn;return {remove:()=>{state.open=null;}};},
    addPushTokenListener:()=>({remove:()=>{}}),
  };
  const modules={
    '@react-native-async-storage/async-storage':storage,
    'expo-crypto':{getRandomBytes:n=>new Uint8Array(n).fill(9),randomUUID:()=> '00000000-0000-4000-8000-000000000001'},
    'expo-device':{isDevice:true},'expo-notifications':notifications,
    'expo-constants':{expoConfig:{extra:{eas:{projectId:'test-project'}}}},
    'react-native':{Platform:{OS:platform},AppState:{addEventListener:(_,fn)=>{state.foreground=fn;return {remove:()=>{state.foreground=null;}};}}},
    './supabase':{client:()=>({functions:{invoke:async(name,args)=>{state.calls.push({name,body:args.body});return {error:state.failure?Error('offline'):null};}}})},
  };
  const module={exports:{}};
  vm.runInNewContext(source,{module,exports:module.exports,process:{env:{EXPO_PUBLIC_PUSH_ENABLED:'true'}},require:name=>{if(!(name in modules))throw Error(name);return modules[name];}});
  return {api:module.exports,state};
}
const branch='00000000-0000-4000-8000-000000000002';
test('Android registers only after consent; service account credentials never enter the request',async()=>{
  const {api,state}=clientHarness();assert.equal(api.pushAvailable,true);
  await api.enablePush([branch]);assert.equal(state.requests,1);assert.equal(state.tokens,1);
  assert.equal(state.calls.length,1);assert.equal(state.calls[0].name,'push-register');
  const body=state.calls[0].body;assert.equal(body.active,true);assert.equal(body.congregations[0],branch);assert.equal(body.secret.length,64);
  assert.equal('private_key' in body,false);assert.equal(JSON.parse(state.storage.get('onechurch.push-device.v1')).enabled,true);
  const behavior=await state.handler.handleNotification();assert.equal(behavior.shouldShowBanner,true);
});
test('denied permission and unsupported iOS never register or fetch a token',async()=>{
  const denied=clientHarness();denied.state.requested={granted:false};await assert.rejects(()=>denied.api.enablePush([branch]),/Permita as notificações/);assert.equal(denied.state.tokens,0);assert.equal(denied.state.calls.length,0);
  const ios=clientHarness('ios');assert.equal(ios.api.pushAvailable,false);await assert.rejects(()=>ios.api.enablePush([branch]),/ainda não estão disponíveis/);assert.equal(ios.state.requests,0);assert.equal(ios.state.calls.length,0);
});
test('permission revocation disables the server device; failed deactivation can be retried',async()=>{
  const {api,state}=clientHarness();await api.enablePush([branch]);state.failure=true;
  await assert.rejects(()=>api.disablePush(),/Tente novamente/);assert.equal(JSON.parse(state.storage.get('onechurch.push-device.v1')).enabled,true);
  state.failure=false;state.permission={granted:false};await api.syncPush([branch]);assert.equal(state.calls.at(-1).body.active,false);assert.equal(state.calls.at(-1).body.congregations.length,0);assert.equal(JSON.parse(state.storage.get('onechurch.push-device.v1')).enabled,false);
});
test('tapping a valid notification opens its congregation once and listeners are removed',async()=>{
  const {api,state}=clientHarness();const opened=[];const cleanup=api.listenForPush(id=>opened.push(id));
  const response={notification:{request:{identifier:'notification-1',content:{data:{congregationId:branch}}}}};
  state.open(response);await new Promise(resolve=>setImmediate(resolve));assert.equal(opened[0],branch);
  state.open(response);await new Promise(resolve=>setImmediate(resolve));assert.equal(opened.length,1);
  cleanup();assert.equal(state.open,null);assert.equal(state.foreground,null);
});
