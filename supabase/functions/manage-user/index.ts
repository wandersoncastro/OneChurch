import { createClient } from 'npm:@supabase/supabase-js@2';

const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const respond = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
const currentDay=()=>{const parts=new Intl.DateTimeFormat('en',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>parts.find(p=>p.type===k)!.value).join('-');};
const inForce=(t:{voided_at:string|null;starts_on:string;ends_on:string|null}|null)=>Boolean(t&&!t.voided_at&&t.starts_on<=currentDay()&&(!t.ends_on||t.ends_on>=currentDay()));

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return respond(405, { error: 'Método não permitido.' });
  try {
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return respond(401, { error: 'Entre para continuar.' });
    const service = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error: authError } = await service.auth.getUser(authorization.slice(7));
    if (authError || !user) return respond(401, { error: 'Sessão inválida.' });
    const { data: actor } = await service.from('profiles').select('role,active,congregation_id,member_id,leadership_term_id').eq('id', user.id).single();
    if (!actor?.active || actor.role !== 'admin' || actor.congregation_id) return respond(403, { error: 'Apenas a administração da sede pode gerenciar usuários.' });
    if(actor.leadership_term_id){
      const {data:term}=await service.from('leadership_terms').select('*').eq('id',actor.leadership_term_id).single();
      const {data:member}=await service.from('members').select('id,active').eq('id',actor.member_id).single();
      if(!inForce(term)||!member?.active||term.member_id!==actor.member_id)return respond(403,{error:'Sua responsabilidade administrativa não está vigente.'});
    }
    const body = await request.json();
    const { id, name, email, role, congregation_id, password, signature_path = '', active = true } = body;
    let member_id=body.member_id??null,leadership_term_id=body.leadership_term_id??null;
    if (typeof name !== 'string' || !name.trim() || name.length > 200 || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond(400, { error: 'Nome ou e-mail inválido.' });
    if (email.length > 254 || typeof active !== 'boolean' || (id && typeof id !== 'string') || (congregation_id && typeof congregation_id !== 'string')) return respond(400, { error: 'Dados do usuário inválidos.' });
    if (!['admin','tesoureiro','secretaria','consulta','dirigente','departamento'].includes(role) || (role === 'admin' && congregation_id)) return respond(400, { error: 'Perfil ou abrangência inválida.' });
    // Old app versions do not send the new relationship fields. Do not silently
    // turn a responsibility-bound account into an unrestricted manual profile.
    if(id&&(!Object.hasOwn(body,'member_id')||!Object.hasOwn(body,'leadership_term_id'))){
      const {data:previous,error}=await service.from('profiles').select('member_id,leadership_term_id').eq('id',id).single();
      if(error||!previous)return respond(400,{error:'Usuário não encontrado.'});
      if(!Object.hasOwn(body,'member_id'))member_id=previous.member_id??null;
      if(!Object.hasOwn(body,'leadership_term_id'))leadership_term_id=previous.leadership_term_id??null;
    }
    if([member_id,leadership_term_id].some(v=>v!==null&&(typeof v!=='string'||!/^[a-f0-9-]{36}$/i.test(v))))return respond(400,{error:'Vínculo inválido.'});
    if(['dirigente','departamento'].includes(role)&&!leadership_term_id)return respond(400,{error:'Vincule o acesso à responsabilidade cadastrada.'});
    if(member_id){
      const {data:member}=await service.from('members').select('id,active').eq('id',member_id).single();
      if(!member||(active&&!member.active))return respond(400,{error:'Membro indisponível.'});
      const {data:existing}=await service.from('profiles').select('id').eq('member_id',member_id).maybeSingle();
      if(existing&&existing.id!==id)return respond(400,{error:'Este membro já tem um usuário. Edite o acesso existente.'});
    }
    if(leadership_term_id){
      const {data:term}=await service.from('leadership_terms').select('*').eq('id',leadership_term_id).single();
      if(!term||term.member_id!==member_id||(active&&!inForce(term)))return respond(400,{error:'Nomeação e membro incompatíveis ou fora de vigência.'});
      let scope=term.congregation_id;
      if(term.scope==='department'){const {data:department}=await service.from('departments').select('congregation_id').eq('id',term.department_id).single();if(!department)return respond(400,{error:'Departamento indisponível.'});scope=department.congregation_id;}
      const expected=term.scope==='church'&&term.role==='presidente'?'admin':term.scope==='congregation'&&term.role==='dirigente'?'dirigente':term.scope==='department'&&['secretario','tesoureiro'].includes(term.role)?'departamento':term.role==='secretario'?'secretaria':term.role==='tesoureiro'?'tesoureiro':null;
      if(!expected||role!==expected||(congregation_id||null)!==scope)return respond(400,{error:'Perfil e abrangência não correspondem à responsabilidade.'});
    }
    if ((!id || password) && (typeof password !== 'string' || password.length < 10 || password.length > 200)) return respond(400, { error: 'Senha deve ter entre 10 e 200 caracteres.' });
    if (typeof signature_path !== 'string' || (signature_path && (!id || !signature_path.startsWith(`users/${id}/`)))) return respond(400, { error: 'Caminho de assinatura inválido.' });
    if (id === user.id && (role !== 'admin' || !active || congregation_id)) return respond(400, { error: 'Você não pode remover seu próprio acesso de administrador.' });
    if (congregation_id) {
      const { data: congregation } = await service.from('congregations').select('id').eq('id',congregation_id).single();
      if (!congregation) return respond(400, { error: 'Congregação inválida.' });
    }
    let accountId = id;
    if (id) {
      const { error } = await service.auth.admin.updateUserById(id, { email, ...(password ? { password } : {}), ban_duration: active ? 'none' : '876000h' });
      if (error) return respond(400, { error: error.message });
    } else {
      const { data, error } = await service.auth.admin.createUser({ email, password, email_confirm: true });
      if (error) return respond(400, { error: error.message });
      accountId = data.user.id;
    }
    const { error } = await service.from('profiles').upsert({ id: accountId, name: name.trim(), email: email.toLowerCase().trim(), role, congregation_id: congregation_id || null, active, signature_path,member_id,leadership_term_id });
    if (error) {
      if (!id) await service.auth.admin.deleteUser(accountId);
      return respond(400, { error: error.message });
    }
    await service.from('audit').insert({ user_id: user.id, action: id ? 'update_user' : 'create_user', entity: 'profiles', entity_id: accountId });
    return respond(200, { id: accountId });
  } catch { return respond(400, { error: 'Não foi possível atualizar o usuário.' }); }
});
