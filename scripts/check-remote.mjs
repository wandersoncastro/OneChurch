// Read-only public-client checks: never loads admin credentials or creates users.
import assert from 'node:assert/strict';
process.loadEnvFile('apps/onechurch/.env.local');
const url=process.env.EXPO_PUBLIC_SUPABASE_URL;
const key=process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
assert(url?.startsWith('https://')&&key?.startsWith('sb_publishable_'),'Configure a URL e a chave publicável.');
const headers={apikey:key,'Content-Type':'application/json'};
const settings=await fetch(url+'/auth/v1/settings',{headers});
assert.equal(settings.status,200,'Supabase Auth deve responder à chave pública.');
assert.equal((await settings.json()).disable_signup,true,'Cadastro público precisa estar desabilitado.');
console.log('PASS · Supabase Auth ativo; cadastro público desabilitado');
for(const table of ['congregations','profiles','members','expense_types','entries','receipts','document_settings','audit','church_events','event_assignments','event_assignment_history','porter_team','member_unavailability','push_devices','push_subscriptions','push_deliveries','member_ministry_history','departments','department_memberships','leadership_terms','profile_responsibilities','department_projects','project_pledges','project_installments','service_minutes','service_minutes_history','accounting_periods','accounting_period_history','expense_receipts','expense_create_requests']){
  const response=await fetch(url+'/rest/v1/'+table+'?select=*',{headers});
  assert([401,403].includes(response.status),`${table}: acesso anônimo inesperado (${response.status}).`);
  console.log('PASS · '+table+' bloqueia leitura anônima');
}
const agenda=await fetch(url+'/rest/v1/public_agenda_entries?select=*',{headers});
assert.equal(agenda.status,200,'Agenda publicada deve permitir consulta sem login.');
const publications=await agenda.json();assert(Array.isArray(publications));
for(const event of publications)for(const field of ['internal_notes','planned_member_id','actual_member_id','cpf','phone'])assert(!(field in event),'A projeção pública contém campo interno: '+field);
console.log('PASS · agenda pública acessível sem login, com campos restritos');
const notices=await fetch(url+'/rest/v1/public_notifications?select=id,congregation_id,congregation_name,title,body,created_at&limit=1',{headers});
assert.equal(notices.status,200,'Avisos públicos devem permitir consulta sem login.');
const dispatch=await fetch(url+'/functions/v1/dispatch-notifications',{method:'POST',headers,body:'{}'});
assert.equal(dispatch.status,401,'Envio de notificações exige a credencial privada do servidor.');
console.log('PASS · avisos públicos disponíveis; disparo de push protegido');
const report=await fetch(url+'/rest/v1/rpc/financial_report',{method:'POST',headers,body:JSON.stringify({p_from:'2026-01-01',p_to:'2026-12-31'})});
assert([401,403].includes(report.status),'Relatórios devem exigir sessão.');
console.log('PASS · relatórios exigem sessão');
for(const authorization of [null,'Bearer invalid-test-token']){
  const response=await fetch(url+'/functions/v1/manage-user',{method:'POST',headers:{...headers,...(authorization?{Authorization:authorization}:{})},body:'{}'});
  assert.equal(response.status,401,'Administração deve rejeitar sessão ausente/inválida.');
}
console.log('PASS · função administrativa recusa acesso sem autenticação válida');
const production=process.env.ONECHURCH_PRODUCTION_URL||'https://onechurch-ten.vercel.app';
const response=await fetch(production);
assert.equal(response.status,200,'Aplicação de produção deve responder HTTP 200.');
assert.equal(new URL(response.url).origin,new URL(production).origin,'O endereço redireciona para uma proteção externa, não para o aplicativo.');
const html=await response.text();
const script=html.match(/<script[^>]+src="([^"]+\.js[^"]*)"/);
assert(script,'Bundle web não encontrado.');
const bundle=await fetch(new URL(script[1],production));assert.equal(bundle.status,200);
const source=await bundle.text();assert(source.includes(new URL(url).hostname),'O build não contém o projeto Supabase esperado.');
assert(!/sb_secret_[A-Za-z0-9_-]{20,}/.test(source),'Uma chave administrativa não deve estar no frontend.');
for(const token of source.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g)||[]){
  let payload;try{payload=JSON.parse(Buffer.from(token.split('.')[1],'base64url'));}catch{continue;}
  assert.notEqual(payload.role,'service_role','Um JWT administrativo não deve estar no frontend.');
}
console.log('PASS · aplicação e bundle web disponíveis com o projeto Supabase correto');

const opportunities=await fetch(url+'/rest/v1/rpc/participation_report',{method:'POST',headers,body:JSON.stringify({p_from:'2026-01-01',p_to:'2026-12-07'})});
assert([401,403].includes(opportunities.status),'Oportunidades devem exigir sessão.');
console.log('PASS · relatório de oportunidades exige autenticação');

const accounting=await fetch(url+'/rest/v1/rpc/accounting_overview',{method:'POST',headers,body:'{}'});
assert([401,403].includes(accounting.status),'Competências devem exigir sessão.');
console.log('PASS · competências mensais exigem autenticação');

const closingAlert=await fetch(url+'/rest/v1/rpc/accounting_closing_alert',{method:'POST',headers,body:'{}'});
assert([401,403].includes(closingAlert.status),'Alerta mensal deve exigir sessão.');
console.log('PASS · alerta de fechamento exige autenticação');

const memberDelete=await fetch(url+'/rest/v1/rpc/delete_member',{method:'POST',headers,body:JSON.stringify({p_member:'00000000-0000-4000-8000-000000000000'})});
assert([401,403].includes(memberDelete.status),'Member deletion must require authentication.');
console.log('PASS - member deletion requires authentication');

for(const kind of ['members','entries','audit','member_options']){
  const r=await fetch(url+'/rest/v1/rpc/list_page',{method:'POST',headers,body:JSON.stringify({p_kind:kind,p_limit:25})});
  assert([401,403].includes(r.status),'Private page must require a session: '+kind);
}
for(const kind of ['public_events','public_congregations','public_notices']){
  const r=await fetch(url+'/rest/v1/rpc/list_page',{method:'POST',headers,body:JSON.stringify({p_kind:kind,p_limit:25})});
  assert.equal(r.status,200,'Public page: '+kind);const page=await r.json();assert(Array.isArray(page.rows)&&page.rows.length<=25&&typeof page.total==='number');
}
console.log('PASS - paginated projections restrict private data and bound public pages');
