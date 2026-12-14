// Local-only browser acceptance fixture. Uses an in-memory PostgreSQL database,
// synthetic identity and data; never connects to Supabase or sends notifications.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {agendaDatabase} from './agenda-db.mjs';
const f=await agendaDatabase(),db=f.db;
await f.rpc("select public.record_ministry_change($1,'pastor','2020-01-01','Fixture')",[f.members[0]]);
const root=(await f.rpc("select public.save_department(null,'Louvor geral',null,null,'Equipe geral',true) id")).rows[0].id;
const local=(await f.rpc("select public.save_department(null,'Louvor local',$1,$2,'Equipe da congregação',true) id",[f.branch,root])).rows[0].id;
await f.rpc("select public.save_leadership(null,'department',null,$1,$2,'secretario','2022-01-01',null)",[local,f.members[1]]);
await f.rpc("select public.save_leadership(null,'church',null,null,$1,'presidente','2021-01-01',null)",[f.members[0]]);
const minuteEvent=await f.event({date:f.dates.yesterday,title:'Culto de teste da ata'});
await f.rpc('select public.save_service_minutes($1,0,$2,$3,true)',[minuteEvent,'Fixture',[{id:'00000000-0000-4000-8000-000000000081',kind:'pregacao',member_id:f.members[0],name:'',book:'João',chapter:'3',verses:'16'},{id:'00000000-0000-4000-8000-000000000082',kind:'louvor',member_id:f.members[0],name:''}]]);
const expense=(await f.rpc('select id from public.expense_types order by id limit 1')).rows[0].id;
await f.rpc("select public.create_entry('oferta',$1,null,null,5000,'2026-11-05','Oferta de teste','pix')",[f.branch]);
await f.rpc("select public.create_entry('despesa',$1,null,$2,7000,'2026-11-06','Despesa de teste','pix')",[f.branch,expense]);
await f.rpc("select public.create_entry('oferta',$1,null,null,1000,'2026-12-05','Oferta de teste','pix')",[f.branch]);
if(process.env.ONECHURCH_FIXTURE_CLOSING_ALERT==='1')await f.rpc("select public.open_first_accounting_month('2026-11-01')");
if(process.env.ONECHURCH_FIXTURE_MEMBERS==='1')await f.rpc("insert into public.members(name,congregation_id) select 'Membro teste '||lpad(n::text,3,'0'),$1 from generate_series(1,81) n",[f.branch]);
if(process.env.ONECHURCH_FIXTURE_CATALOGS==='1')await f.rpc("insert into public.congregations(name,kind) select 'Congregação teste '||lpad(n::text,2,'0'),'congregacao' from generate_series(1,33) n");
const assetRoot=resolve(process.env.ONECHURCH_FIXTURE_DIST||'tmp/ui-fixture-web');
const mime={'.html':'text/html','.js':'text/javascript','.png':'image/png','.ico':'image/x-icon','.json':'application/json'};
const tables=new Set(['profiles','congregations','members','expense_types','document_settings','audit','entries','church_events','event_assignments','event_assignment_history','departments','member_ministry_history','public_agenda_entries','public_notifications','porter_team','member_unavailability','department_projects','project_pledges','project_installments','service_minutes','service_minutes_history','accounting_period_history','expense_receipts']);
const rpcs=new Set(['list_page','financial_trend','ministry_summary','installment_totals','delete_member','current_role','financial_report','congregation_leaders','organization_directory','ministry_report','save_department','save_department_membership','save_leadership','record_ministry_change','void_ministry_change','void_org_record','save_church_event','suggest_event_porters','fill_event_porters','create_department_entry','void_department_entry','save_department_project','department_project_events','department_project_totals','create_project_entry','create_project_pledge','project_installment_balances','pay_project_installment','cancel_project_pledge','minutes_events','save_service_minutes','reopen_service_minutes','participation_report','accounting_overview','open_first_accounting_month','close_accounting_month','reopen_accounting_month','department_cash_report','accounting_closing_alert','expense_receipt_info','create_expense_with_receipt','attach_expense_receipt']);
const token=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:f.admin,aud:'authenticated',role:'authenticated',exp:Math.floor(Date.now()/1000)+3600})).toString('base64url')+'.Zml4dHVyZQ';
const user={id:f.admin,email:'admin@fixture.test',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:new Date().toISOString()};
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':res.req.headers['access-control-request-headers']||'authorization,apikey,content-type,x-client-info,x-supabase-api-version,prefer,range','Access-Control-Allow-Methods':'GET,POST,OPTIONS'});res.end(JSON.stringify(value,(key,v)=>typeof v==='bigint'?Number(v):['date','effective_date','starts_on','ends_on','birth_date','baptism_date'].includes(key)&&typeof v==='string'?v.slice(0,10):v));};
let queue=Promise.resolve();
async function handle(req,res){
 const url=new URL(req.url,'http://127.0.0.1:3161');
 if(req.method==='OPTIONS')return json(res,200,{});
 if(url.pathname.startsWith('/auth/v1/'))return json(res,200,url.pathname.endsWith('/user')?user:{access_token:token,token_type:'bearer',expires_in:3600,refresh_token:'fixture-refresh',user});
 if(url.pathname.startsWith('/storage/v1/object/expense-receipts/')&&req.method==='POST'){
  const name=decodeURIComponent(url.pathname.slice('/storage/v1/object/expense-receipts/'.length));
  await new Promise(resolve=>{req.on('data',()=>{});req.on('end',resolve);});
  const result=await db.query('insert into storage.objects(bucket_id,name) values($1,$2) returning id',['expense-receipts',name]);return json(res,200,{Key:'expense-receipts/'+name,Id:result.rows[0].id});
 }
 if(url.pathname==='/storage/v1/object/expense-receipts'&&req.method==='DELETE'){
  const body=JSON.parse(await new Promise(resolve=>{let s='';req.on('data',c=>s+=c);req.on('end',()=>resolve(s||'{}'));}));
  for(const name of body.prefixes||[])await db.query('delete from storage.objects where bucket_id=$1 and name=$2',['expense-receipts',name]);return json(res,200,[]);
 }
 if(url.pathname.startsWith('/rest/v1/rpc/')){
  const name=url.pathname.split('/').at(-1);if(!rpcs.has(name))return json(res,404,{});
  const body=JSON.parse(await new Promise(resolve=>{let s='';req.on('data',c=>s+=c);req.on('end',()=>resolve(s||'{}'));}));
  const args=Object.keys(body);if(args.some(k=>!/^\w+$/.test(k)))throw Error('Invalid argument');
  const result=await db.query(`select ${['congregation_leaders','department_project_events','department_project_totals','project_installment_balances','minutes_events'].includes(name)?'* from':'public.'}${['congregation_leaders','department_project_events','department_project_totals','project_installment_balances','minutes_events'].includes(name)?' public.':''}${name}(${args.map((k,i)=>`"${k}"=>$${i+1}`).join(',')})${['congregation_leaders','department_project_events','department_project_totals','project_installment_balances','minutes_events'].includes(name)?'':' value'}`,Object.values(body));
  return json(res,200,['congregation_leaders','department_project_events','department_project_totals','project_installment_balances','minutes_events'].includes(name)?result.rows:result.rows[0]?.value??null);
 }
 if(url.pathname.startsWith('/rest/v1/')){
  const table=url.pathname.split('/').at(-1);if(!tables.has(table))return json(res,404,{});
  const clauses=[],values=[];
  for(const [key,value] of url.searchParams){if(!/^\w+$/.test(key)||['select','order','offset','limit'].includes(key))continue;const match=value.match(/^(eq|gte|lte|lt|gt|in)\.(.*)$/);if(!match)continue;
   const [,op,raw]=match;if(op==='in'){const ids=raw.slice(1,-1).split(',');clauses.push(`"${key}" in (${ids.map(id=>{values.push(id);return '$'+values.length;}).join(',')})`);}else{values.push(raw);clauses.push(`"${key}" ${ {eq:'=',gte:'>=',lte:'<=',lt:'<',gt:'>'}[op]} $${values.length}`);}
  }
  const order=(url.searchParams.get('order')||(table==='service_minutes'?'event_id.asc':'id.asc')).split(',').filter(v=>/^\w+\.(asc|desc)$/.test(v)).map(v=>v.replace('.',' ')).join(',');
  const result=await db.query(`select * from public."${table}"${clauses.length?' where '+clauses.join(' and '):''}${order?' order by '+order:''} limit ${Math.min(1000,Number(url.searchParams.get('limit'))||1000)} offset ${Math.max(0,Number(url.searchParams.get('offset'))||0)}`,values);
  return json(res,200,req.headers.accept?.includes('vnd.pgrst.object')?result.rows[0]||null:result.rows);
 }
 return json(res,404,{});
}
http.createServer((req,res)=>{queue=queue.then(()=>handle(req,res)).catch(error=>json(res,400,{message:error.message}));}).listen(Number(process.env.ONECHURCH_FIXTURE_API_PORT||3161),'127.0.0.1',()=>console.log('Synthetic PostgreSQL fixture API: http://127.0.0.1:3161'));
http.createServer(async(req,res)=>{try{const path=decodeURIComponent(new URL(req.url,'http://localhost').pathname);let file=resolve(assetRoot,'.'+path);if(!file.startsWith(assetRoot+sep)&&file!==assetRoot){res.writeHead(404);return res.end();}if(path==='/')file=resolve(assetRoot,'index.html');const body=await readFile(file);res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body);}catch{res.writeHead(404);res.end();}}).listen(Number(process.env.ONECHURCH_FIXTURE_PORT||3111),'127.0.0.1',()=>console.log('Fixture-only UI: http://127.0.0.1:3111 (synthetic login admin@fixture.test)'));
