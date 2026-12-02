import { createClient } from 'npm:@supabase/supabase-js@2';

const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const respond = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });

Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers });
  if (request.method !== 'POST') return respond(405, { error: 'Método não permitido.' });
  try {
    const authorization = request.headers.get('Authorization');
    if (!authorization?.startsWith('Bearer ')) return respond(401, { error: 'Entre para continuar.' });
    const service = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: { user }, error: authError } = await service.auth.getUser(authorization.slice(7));
    if (authError || !user) return respond(401, { error: 'Sessão inválida.' });
    const { data: actor } = await service.from('profiles').select('role,active,congregation_id').eq('id', user.id).single();
    if (!actor?.active || actor.role !== 'admin' || actor.congregation_id) return respond(403, { error: 'Apenas a administração da sede pode gerenciar usuários.' });
    const body = await request.json();
    const { id, name, email, role, congregation_id, password, signature_path = '', active = true } = body;
    if (typeof name !== 'string' || !name.trim() || name.length > 200 || typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond(400, { error: 'Nome ou e-mail inválido.' });
    if (email.length > 254 || typeof active !== 'boolean' || (id && typeof id !== 'string') || (congregation_id && typeof congregation_id !== 'string')) return respond(400, { error: 'Dados do usuário inválidos.' });
    if (!['admin','tesoureiro','secretaria','consulta'].includes(role) || (role === 'admin' && congregation_id)) return respond(400, { error: 'Perfil ou abrangência inválida.' });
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
    const { error } = await service.from('profiles').upsert({ id: accountId, name: name.trim(), email: email.toLowerCase().trim(), role, congregation_id: congregation_id || null, active, signature_path });
    if (error) {
      if (!id) await service.auth.admin.deleteUser(accountId);
      return respond(400, { error: error.message });
    }
    await service.from('audit').insert({ user_id: user.id, action: id ? 'update_user' : 'create_user', entity: 'profiles', entity_id: accountId });
    return respond(200, { id: accountId });
  } catch { return respond(400, { error: 'Não foi possível atualizar o usuário.' }); }
});
