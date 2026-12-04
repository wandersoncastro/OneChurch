import {createClient} from 'npm:@supabase/supabase-js@2';
import {dispatchPush} from '../_shared/push-worker.mjs';
Deno.serve(async request=>{
  if(request.method!=='POST')return new Response('Method not allowed',{status:405});
  const expected=Deno.env.get('PUSH_WORKER_SECRET');
  if(!expected||request.headers.get('Authorization')!==`Bearer ${expected}`)return new Response('Unauthorized',{status:401});
  try{
    const service=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const result=await dispatchPush((name:string,args:Record<string,unknown>)=>service.rpc(name,args),fetch,Deno.env.get('EXPO_PUSH_ACCESS_TOKEN')||'');
    return Response.json(result);
  }catch{return Response.json({error:'Dispatch failed'},{status:500});}
});
