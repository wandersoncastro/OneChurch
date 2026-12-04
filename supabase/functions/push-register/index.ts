import {createClient} from 'npm:@supabase/supabase-js@2';
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json'};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers});
Deno.serve(async request=>{
  if(request.method==='OPTIONS')return new Response('ok',{headers});
  if(request.method!=='POST')return reply(405,{error:'Método inválido.'});
  try{
    const raw=await request.text();if(raw.length>16000)return reply(413,{error:'Solicitação muito grande.'});
    const b=JSON.parse(raw);
    if(typeof b.id!=='string'||!/^[a-f0-9-]{36}$/i.test(b.id)||typeof b.secret!=='string'||!/^[a-f0-9]{64,128}$/.test(b.secret)||typeof b.active!=='boolean'||!Array.isArray(b.congregations)||b.congregations.length>100||!b.congregations.every((x:unknown)=>typeof x==='string'&&/^[a-f0-9-]{36}$/i.test(x))||typeof b.token!=='string'||b.token.length>200)return reply(400,{error:'Dados inválidos.'});
    const service=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
    const {error}=await service.rpc('register_push_device',{p_id:b.id,p_secret:b.secret,p_token:b.token,p_congregations:b.congregations,p_active:b.active});
    if(error)return reply(400,{error:'Não foi possível atualizar este aparelho.'});
    return reply(200,{ok:true});
  }catch{return reply(400,{error:'Dados inválidos.'});}
});
