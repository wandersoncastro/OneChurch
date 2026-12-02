import http from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.DB_PATH || join(ROOT, 'data', 'onechurch.sqlite');
if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);
db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS congregations(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, address TEXT NOT NULL DEFAULT '', leader TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL CHECK(kind IN ('sede','congregacao')));
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','tesoureiro','secretaria','consulta')), congregation_id INTEGER REFERENCES congregations(id), active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS members(id INTEGER PRIMARY KEY, name TEXT NOT NULL, congregation_id INTEGER NOT NULL REFERENCES congregations(id), cpf TEXT NOT NULL DEFAULT '', rg TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '', birth_date TEXT NOT NULL DEFAULT '', baptism_date TEXT NOT NULL DEFAULT '', marital_status TEXT NOT NULL DEFAULT '', position TEXT NOT NULL DEFAULT 'Membro', address TEXT NOT NULL DEFAULT '', nationality TEXT NOT NULL DEFAULT 'Brasileira', birthplace TEXT NOT NULL DEFAULT '', father TEXT NOT NULL DEFAULT '', mother TEXT NOT NULL DEFAULT '', photo TEXT NOT NULL DEFAULT '', active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS member_cpf ON members(cpf) WHERE cpf<>'';
CREATE TABLE IF NOT EXISTS expense_types(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE);
CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY, kind TEXT NOT NULL CHECK(kind IN ('dizimo','oferta','despesa')), congregation_id INTEGER NOT NULL REFERENCES congregations(id), member_id INTEGER REFERENCES members(id), expense_type_id INTEGER REFERENCES expense_types(id), amount_cents INTEGER NOT NULL CHECK(amount_cents>0), date TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', method TEXT NOT NULL, created_by INTEGER NOT NULL REFERENCES users(id), created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, voided_at TEXT, void_reason TEXT, CHECK(kind<>'dizimo' OR member_id IS NOT NULL), CHECK(kind<>'despesa' OR expense_type_id IS NOT NULL));
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id), action TEXT NOT NULL, entity TEXT NOT NULL, entity_id INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
`);
// Additive migrations keep existing members and financial records intact.
for (const [table, column] of [['members','signature'],['users','signature'],['entries','receipt_snapshot']]) {
  if (!db.prepare(`PRAGMA table_info(${table})`).all().some(field => field.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`);
  }
}
db.exec(`CREATE TABLE IF NOT EXISTS document_settings (
  id INTEGER PRIMARY KEY CHECK(id=1), pastor_name TEXT NOT NULL DEFAULT '', pastor_signature TEXT NOT NULL DEFAULT ''
); INSERT OR IGNORE INTO document_settings(id) VALUES(1);`);
const roles = ['admin','tesoureiro','secretaria','consulta'];
const writers = { members: ['admin','secretaria'], entries: ['admin','tesoureiro'], congregations: ['admin'], expense_types: ['admin','tesoureiro'], users: ['admin'] };
function passwordHash(password) { const salt = randomBytes(16).toString('hex'); return `${salt}:${scryptSync(password,salt,64).toString('hex')}`; }
function passwordOk(password, stored) { const [salt, hash] = stored.split(':'); const actual = scryptSync(password,salt,64); return actual.length === Buffer.from(hash,'hex').length && timingSafeEqual(actual,Buffer.from(hash,'hex')); }
function tokenHash(token) { return createHash('sha256').update(token).digest('hex'); }
function fail(status,message) { throw Object.assign(new Error(message),{status}); }
function required(value,label,max=200) { if(typeof value!=='string'||!value.trim()||value.length>max) fail(400,`${label} é obrigatório e deve ter até ${max} caracteres.`); return value.trim(); }
function optional(value,max=300) { if(value==null) return ''; if(typeof value!=='string'||value.length>max) fail(400,'Campo inválido ou muito longo.'); return value.trim(); }
function id(value) { const n=Number(value); if(!Number.isSafeInteger(n)||n<1) fail(400,'Identificador inválido.'); return n; }
function date(value,empty=false) { if(empty&&!value) return ''; if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value) fail(400,'Data inválida.'); return value; }
function scope(user,congregationId) { if(user.congregation_id!==null && user.congregation_id!==congregationId) fail(403,'Acesso restrito à sua congregação.'); }
function congregation(user,value) { const n=id(value); scope(user,n); if(!db.prepare('SELECT id FROM congregations WHERE id=?').get(n)) fail(400,'Congregação não encontrada.'); return n; }
function publicUser(u) { const { password,...result }=u; return result; }
function audit(user,action,entity,entityId) { db.prepare('INSERT INTO audit(user_id,action,entity,entity_id) VALUES(?,?,?,?)').run(user.id,action,entity,entityId); }
function atomic(fn) { db.exec('BEGIN IMMEDIATE'); try { const result=fn(); db.exec('COMMIT'); return result; } catch(error) { db.exec('ROLLBACK'); throw error; } }
async function body(req) { let data=''; for await(const chunk of req) { data+=chunk; if(Buffer.byteLength(data)>4_000_000) fail(413,'Arquivo muito grande. Use imagens de até 1 MB cada.'); } try { return JSON.parse(data||'{}'); } catch { fail(400,'JSON inválido.'); } }
function json(res,status,data,headers={}) { res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers}); res.end(JSON.stringify(data)); }
const attempts=new Map();
function getUser(req) { const raw=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('onechurch='))?.slice(10); if(!raw) fail(401,'Entre para continuar.'); const u=db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token=? AND s.expires>? AND u.active=1').get(tokenHash(raw),Date.now()); if(!u) fail(401,'Sessão expirada. Entre novamente.'); return u; }
function cookie(token,age,req) { return `onechurch=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${process.env.COOKIE_SECURE==='1'?'; Secure':''}`; }
function filter(user,url,alias='e') { const clauses=['1=1'], args=[]; const add=(sql,v)=>{clauses.push(sql);args.push(v);}; if(user.congregation_id) add(`${alias}.congregation_id=?`,user.congregation_id); const c=url.searchParams.get('congregation_id'); if(c) { const n=congregation(user,c); add(`${alias}.congregation_id=?`,n); } const from=url.searchParams.get('from'),to=url.searchParams.get('to'); if(from) add(`${alias}.date>=?`,date(from)); if(to) add(`${alias}.date<=?`,date(to)); if(from&&to&&from>to) fail(400,'O início do período deve ser anterior ao fim.'); return { sql:clauses.join(' AND '),args }; }
function records(user,url) {
  const f=filter(user,url); const kind=url.searchParams.get('kind');
  if(kind) { if(!['dizimo','oferta','despesa'].includes(kind)) fail(400,'Tipo inválido.'); f.sql+=' AND e.kind=?';f.args.push(kind); }
  return db.prepare(`SELECT e.id,e.kind,e.congregation_id,e.member_id,e.expense_type_id,e.amount_cents,e.date,e.description,e.method,e.created_by,e.created_at,e.voided_at,e.void_reason,
    c.name congregation_name,m.name member_name,t.name expense_type_name
    FROM entries e JOIN congregations c ON c.id=e.congregation_id LEFT JOIN members m ON m.id=e.member_id LEFT JOIN expense_types t ON t.id=e.expense_type_id
    WHERE ${f.sql} ORDER BY e.date DESC,e.id DESC`).all(...f.args);
}
function report(user,url) { const rows=records(user,url).filter(x=>!x.voided_at), total={gross:0,expenses:0,net:0,tithes:0,offerings:0}; const groups=new Map(),types=new Map(),months=new Map(); const allowed=db.prepare(user.congregation_id?'SELECT * FROM congregations WHERE id=?':'SELECT * FROM congregations').all(...(user.congregation_id?[user.congregation_id]:[])); const selected=url.searchParams.get('congregation_id'); for(const c of allowed) if(!selected||c.id===Number(selected)) groups.set(c.id,{id:c.id,name:c.name,gross:0,expenses:0,net:0}); for(const e of rows) { const g=groups.get(e.congregation_id); const month=e.date.slice(0,7); if(!months.has(month)) months.set(month,{month,gross:0,expenses:0}); const m=months.get(month); if(e.kind==='despesa') { total.expenses+=e.amount_cents;g.expenses+=e.amount_cents;m.expenses+=e.amount_cents;types.set(e.expense_type_name,(types.get(e.expense_type_name)||0)+e.amount_cents); } else {total.gross+=e.amount_cents;g.gross+=e.amount_cents;m.gross+=e.amount_cents;total[e.kind==='dizimo'?'tithes':'offerings']+=e.amount_cents;} } total.net=total.gross-total.expenses; for(const g of groups.values()) g.net=g.gross-g.expenses; return {total,congregations:[...groups.values()],expense_types:[...types].map(([name,total])=>({name,total})),months:[...months.values()].sort((a,b)=>a.month.localeCompare(b.month))}; }
function signatureImage(value) {
  if(value==='') return '';
  if(typeof value!=='string'||value.length>1_400_000) fail(400,'Assinatura inválida. Use PNG, JPEG ou WebP de até 1 MB.');
  const match=value.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if(!match) fail(400,'Formato de assinatura inválido. Use PNG, JPEG ou WebP.');
  const bytes=Buffer.from(match[2],'base64');
  const valid=match[1]==='png'?bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):match[1]==='jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP';
  if(!valid||bytes.length>1_048_576) fail(400,'Arquivo de assinatura inválido ou maior que 1 MB.');
  return value;
}
function saveMember(user,data,memberId) {
  const fields=['name','congregation_id','cpf','rg','phone','email','birth_date','baptism_date','marital_status','position','address','nationality','birthplace','father','mother','photo','active','signature'];
  const c=congregation(user,data.congregation_id);
  const old=memberId?db.prepare('SELECT * FROM members WHERE id=?').get(memberId):null;
  if(memberId) { if(!old) fail(404,'Membro não encontrado.'); scope(user,old.congregation_id); }
  const cpf=optional(data.cpf).replace(/\D/g,''); if(cpf&&!validCpf(cpf)) fail(400,'CPF inválido.');
  const photo=data.photo||'';
  if(typeof photo!=='string'||(photo&&!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(photo))||photo.length>1_400_000) fail(400,'Foto inválida. Use PNG, JPEG ou WebP de até 1 MB.');
  const signature=data.signature===undefined?(old?.signature||''):signatureImage(data.signature);
  const values=[required(data.name,'Nome'),c,cpf,optional(data.rg),optional(data.phone),optional(data.email),date(data.birth_date,true),date(data.baptism_date,true),optional(data.marital_status),optional(data.position)||'Membro',optional(data.address),optional(data.nationality)||'Brasileira',optional(data.birthplace),optional(data.father),optional(data.mother),photo,data.active===false||data.active===0?0:1,signature];
  let key=memberId;
  if(memberId) db.prepare(`UPDATE members SET ${fields.map(f=>`${f}=?`).join(',')} WHERE id=?`).run(...values,memberId);
  else key=Number(db.prepare(`INSERT INTO members(${fields.join(',')}) VALUES(${fields.map(()=>'?').join(',')})`).run(...values).lastInsertRowid);
  audit(user,memberId?'update':'create','members',key); return {id:key};
}
function receiptData(user,entryId) {
  const entry=db.prepare(`SELECT e.*,m.name member_name,c.name congregation_name,u.name treasurer_name,u.signature treasurer_signature
    FROM entries e JOIN members m ON m.id=e.member_id JOIN congregations c ON c.id=e.congregation_id JOIN users u ON u.id=e.created_by WHERE e.id=?`).get(entryId);
  if(!entry) fail(404,'Dízimo não encontrado.'); scope(user,entry.congregation_id);
  if(entry.kind!=='dizimo') fail(400,'Comprovante disponível apenas para dízimos.');
  if(entry.voided_at) fail(409,'Não é possível emitir comprovante de um dízimo estornado.');
  if(entry.receipt_snapshot) return {...JSON.parse(entry.receipt_snapshot),issued:true};
  return {id:entry.id,member_name:entry.member_name,congregation_name:entry.congregation_name,date:entry.date,created_at:entry.created_at,amount_cents:entry.amount_cents,method:entry.method,treasurer_name:entry.treasurer_name,treasurer_signature:entry.treasurer_signature,issued:false};
}
function validCpf(cpf) { if(!/^\d{11}$/.test(cpf)||/^(\d)\1+$/.test(cpf)) return false; return [9,10].every(n=>{let s=0;for(let i=0;i<n;i++)s+=Number(cpf[i])*(n+1-i);const d=(s*10)%11;return Number(cpf[n])===(d===10?0:d);}); }

export const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('X-Frame-Options','DENY');res.setHeader('Referrer-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  try {
    const url=new URL(req.url,'http://localhost'); const path=url.pathname; const method=req.method;
    if(path.startsWith('/api/')) {
      if(!['GET','HEAD'].includes(method)&&req.headers.origin&&req.headers.origin!==`http://${req.headers.host}`&&req.headers.origin!==`https://${req.headers.host}`) fail(403,'Origem não autorizada.');
      if(path==='/api/status'&&method==='GET') return json(res,200,{needs_setup:!db.prepare('SELECT id FROM users LIMIT 1').get()});
      if(path==='/api/setup'&&method==='POST') {
        if(db.prepare('SELECT id FROM users LIMIT 1').get()) fail(409,'Configuração inicial já realizada.');
        if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) fail(403,'A configuração inicial deve ser feita neste computador.');
        const b=await body(req); const email=required(b.email,'E-mail').toLowerCase(); if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400,'E-mail inválido.');const password=required(b.password,'Senha');if(password.length<10)fail(400,'Use uma senha de pelo menos 10 caracteres.');
        atomic(()=>{if(db.prepare('SELECT id FROM users LIMIT 1').get())fail(409,'Configuração inicial já realizada.');db.prepare('INSERT INTO congregations(name,kind) VALUES(?,?)').run(required(b.church_name,'Nome da sede'),'sede');db.prepare('INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)').run(required(b.name,'Nome'),email,passwordHash(password),'admin');for(const n of ['Água e energia','Aluguel','Manutenção','Ação social','Material de escritório'])db.prepare('INSERT INTO expense_types(name) VALUES(?)').run(n);});return json(res,201,{ok:true});
      }
      if(path==='/api/login'&&method==='POST') { const key=req.socket.remoteAddress;const a=attempts.get(key)||{count:0,until:Date.now()+900000};if(a.until<Date.now()){a.count=0;a.until=Date.now()+900000;}if(a.count>=10)fail(429,'Muitas tentativas. Aguarde 15 minutos.');const b=await body(req);const u=db.prepare('SELECT * FROM users WHERE email=? AND active=1').get(String(b.email||'').toLowerCase().trim());if(!u||typeof b.password!=='string'||!passwordOk(b.password,u.password)){a.count++;attempts.set(key,a);fail(401,'E-mail ou senha incorretos.');}attempts.delete(key);const token=randomBytes(32).toString('hex');db.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now());db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(tokenHash(token),u.id,Date.now()+8*3600000);return json(res,200,publicUser(u),{'Set-Cookie':cookie(token,28800,req)}); }
      const user=getUser(req);
      if(path==='/api/document-settings'&&method==='GET') return json(res,200,db.prepare('SELECT pastor_name,pastor_signature FROM document_settings WHERE id=1').get());
      if(path==='/api/document-settings'&&method==='PUT') {
        if(user.role!=='admin'||user.congregation_id!==null) fail(403,'A assinatura do pastor é gerenciada pela administração da sede.');
        const b=await body(req); const signature=signatureImage(b.pastor_signature); const name=optional(b.pastor_name,200);
        atomic(()=>{db.prepare('UPDATE document_settings SET pastor_name=?,pastor_signature=? WHERE id=1').run(name,signature);audit(user,'update','document_settings',1);});
        return json(res,200,{ok:true});
      }
      if(path==='/api/my-signature'&&method==='PUT') {
        if(!['admin','tesoureiro'].includes(user.role)) fail(403,'Apenas administração e tesouraria podem cadastrar assinatura de tesoureiro.');
        const b=await body(req);const signature=signatureImage(b.signature);
        atomic(()=>{db.prepare('UPDATE users SET signature=? WHERE id=?').run(signature,user.id);audit(user,'update','users',user.id);});
        return json(res,200,{ok:true});
      }
      const receiptMatch=path.match(/^\/api\/entries\/(\d+)\/receipt$/);
      if(receiptMatch&&['GET','POST'].includes(method)) {
        const entryId=id(receiptMatch[1]);
        if(method==='GET') return json(res,200,receiptData(user,entryId));
        if(!writers.entries.includes(user.role)) fail(403,'A emissão de comprovantes é restrita à tesouraria e à administração.');
        const receipt=atomic(()=>{
          const data=receiptData(user,entryId);if(data.issued) return data;
          if(!data.treasurer_signature) fail(400,'Cadastre a assinatura do responsável por este lançamento antes de emitir o comprovante.');
          const snapshot={...data,issued_at:new Date().toISOString(),issued:true};
          db.prepare('UPDATE entries SET receipt_snapshot=? WHERE id=?').run(JSON.stringify(snapshot),entryId);
          audit(user,'issue_receipt','entries',entryId);return snapshot;
        });
        return json(res,200,receipt);
      }
      if(path==='/api/me'&&method==='GET') return json(res,200,publicUser(user));
      if(path==='/api/logout'&&method==='POST') { const raw=req.headers.cookie.split(';').map(x=>x.trim()).find(x=>x.startsWith('onechurch='))?.slice(10);db.prepare('DELETE FROM sessions WHERE token=?').run(tokenHash(raw));return json(res,200,{ok:true},{'Set-Cookie':cookie('',0,req)}); }
      if(path==='/api/bootstrap'&&method==='GET') { const scoped=user.congregation_id;return json(res,200,{user:publicUser(user),congregations:db.prepare(scoped?'SELECT * FROM congregations WHERE id=?':'SELECT * FROM congregations ORDER BY kind DESC,name').all(...(scoped?[scoped]:[])),expense_types:db.prepare('SELECT * FROM expense_types ORDER BY name').all()}); }
      if(path==='/api/members'&&method==='GET') { const args=user.congregation_id?[user.congregation_id]:[];return json(res,200,db.prepare(`SELECT m.*, c.name congregation_name FROM members m JOIN congregations c ON c.id=m.congregation_id ${user.congregation_id?'WHERE m.congregation_id=?':''} ORDER BY m.name`).all(...args)); }
      if(path==='/api/entries'&&method==='GET') return json(res,200,records(user,url));
      if(path==='/api/reports'&&method==='GET') return json(res,200,report(user,url));
      if(path==='/api/users'&&method==='GET') {if(user.role!=='admin')fail(403,'Acesso exclusivo da administração.');return json(res,200,db.prepare('SELECT id,name,email,role,congregation_id,active,signature FROM users ORDER BY name').all());}
      if(path==='/api/audit'&&method==='GET') {if(user.role!=='admin')fail(403,'Acesso exclusivo da administração.');return json(res,200,db.prepare('SELECT a.*,u.name user_name FROM audit a LEFT JOIN users u ON u.id=a.user_id ORDER BY a.id DESC LIMIT 200').all());}
      const match=path.match(/^\/api\/(members|congregations|expense_types|entries|users)(?:\/(\d+))?(?:\/(void))?$/);
      if(match&&['POST','PUT'].includes(method)) {
        const [,entity,key,action]=match; const entityId=key?id(key):null;
        if(!writers[entity].includes(user.role))fail(403,'Seu perfil não permite esta ação.');
        if(entity==='users'&&user.congregation_id!==null)fail(403,'Usuários são gerenciados pela administração da sede.');
        const b=await body(req); const result=atomic(()=>{
          if(entity==='members'&&!action&&((method==='POST'&&!entityId)||(method==='PUT'&&entityId))) return saveMember(user,b,entityId);
          if(entity==='entries'&&action==='void'&&method==='POST'&&entityId) { const old=db.prepare('SELECT * FROM entries WHERE id=?').get(entityId);if(!old)fail(404,'Lançamento não encontrado.');scope(user,old.congregation_id);if(old.voided_at)fail(409,'Lançamento já estornado.');db.prepare('UPDATE entries SET voided_at=CURRENT_TIMESTAMP,void_reason=? WHERE id=?').run(required(b.reason,'Motivo do estorno'),entityId);audit(user,'void','entries',entityId);return {ok:true}; }
          if(entity==='users'&&method==='PUT'&&entityId&&!action) {
            const old=db.prepare('SELECT * FROM users WHERE id=?').get(entityId);if(!old)fail(404,'Usuário não encontrado.');
            const active=b.active===false||b.active===0?0:1;
            if(!roles.includes(b.role))fail(400,'Perfil inválido.');
            const c=b.congregation_id?congregation(user,b.congregation_id):null;
            if(b.role==='admin'&&c!==null)fail(400,'O perfil Administração é exclusivo da sede e deve abranger todas as congregações.');
            if(entityId===user.id&&(!active||b.role!=='admin'||c!==null))fail(400,'Você não pode remover seu próprio acesso de administrador.');
            let hash=old.password;
            if(b.password){const password=required(b.password,'Senha');if(password.length<10)fail(400,'Use uma senha de pelo menos 10 caracteres.');hash=passwordHash(password);}
            const email=required(b.email,'E-mail').toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'E-mail inválido.');
            db.prepare('UPDATE users SET name=?,email=?,role=?,congregation_id=?,active=?,password=? WHERE id=?').run(required(b.name,'Nome'),email,b.role,c,active,hash,entityId);
            if(b.signature!==undefined) db.prepare('UPDATE users SET signature=? WHERE id=?').run(signatureImage(b.signature),entityId);
            if(entityId!==user.id||b.password)db.prepare('DELETE FROM sessions WHERE user_id=?').run(entityId);
            audit(user,'update','users',entityId);return {id:entityId};
          }
          if(entity==='users'&&b.role==='admin'&&b.congregation_id)fail(400,'O perfil Administração é exclusivo da sede e deve abranger todas as congregações.');
          if(method!=='POST'||entityId||action)fail(405,'Operação não permitida.');
          let result;
          if(entity==='entries') { const c=congregation(user,b.congregation_id);if(!['dizimo','oferta','despesa'].includes(b.kind))fail(400,'Tipo de lançamento inválido.');if(!Number.isSafeInteger(b.amount_cents)||b.amount_cents<=0||b.amount_cents>999999999999)fail(400,'Informe um valor positivo com até duas casas decimais.');let member=b.member_id?id(b.member_id):null;let expense=b.expense_type_id?id(b.expense_type_id):null;if(b.kind==='despesa'){member=null;if(!expense||!db.prepare('SELECT id FROM expense_types WHERE id=?').get(expense))fail(400,'Selecione um tipo de despesa cadastrado.');}else{expense=null;if(b.kind==='dizimo'&&!member)fail(400,'Selecione o membro para o dízimo.');if(member){const m=db.prepare('SELECT * FROM members WHERE id=?').get(member);if(!m||!m.active)fail(400,'Selecione um membro ativo.');scope(user,m.congregation_id);if(m.congregation_id!==c)fail(400,'O membro deve pertencer à congregação selecionada.');}}if(!['pix','dinheiro','transferencia','cartao','outro'].includes(b.method))fail(400,'Forma de pagamento inválida.');result=db.prepare('INSERT INTO entries(kind,congregation_id,member_id,expense_type_id,amount_cents,date,description,method,created_by) VALUES(?,?,?,?,?,?,?,?,?)').run(b.kind,c,member,expense,b.amount_cents,date(b.date),optional(b.description),b.method,user.id); }
          if(entity==='congregations'){if(!['sede','congregacao'].includes(b.kind))fail(400,'Tipo inválido.');if(b.kind==='sede'&&db.prepare("SELECT id FROM congregations WHERE kind='sede'").get())fail(400,'A sede já está cadastrada.');result=db.prepare('INSERT INTO congregations(name,address,leader,kind) VALUES(?,?,?,?)').run(required(b.name,'Nome'),optional(b.address),optional(b.leader),b.kind);}
          if(entity==='expense_types')result=db.prepare('INSERT INTO expense_types(name) VALUES(?)').run(required(b.name,'Nome'));
          if(entity==='users'){if(!roles.includes(b.role))fail(400,'Perfil inválido.');const c=b.congregation_id?congregation(user,b.congregation_id):null;const password=required(b.password,'Senha');if(password.length<10)fail(400,'Use uma senha de pelo menos 10 caracteres.');const email=required(b.email,'E-mail').toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'E-mail inválido.');result=db.prepare('INSERT INTO users(name,email,password,role,congregation_id) VALUES(?,?,?,?,?)').run(required(b.name,'Nome'),email,passwordHash(password),b.role,c);}
          const newId=Number(result.lastInsertRowid);
          if(entity==='users'&&b.signature!==undefined) db.prepare('UPDATE users SET signature=? WHERE id=?').run(signatureImage(b.signature),newId);
          audit(user,'create',entity,newId);return {id:newId};
        });return json(res,201,result);
      }
      fail(404,'Recurso não encontrado.');
    }
    if(!['GET','HEAD'].includes(method))fail(405,'Método não permitido.');
    const requested=decodeURIComponent(path);if(requested.includes('..')||requested.includes('\\')||requested.includes('\0'))fail(404,'Arquivo não encontrado.');
    const file=join(ROOT,'public',requested==='/'?'index.html':requested);if(!existsSync(file))fail(404,'Arquivo não encontrado.');const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(method==='HEAD'?undefined:readFileSync(file));
  } catch(error) { if(!error.status)console.error(error); const conflict=String(error.message).includes('UNIQUE constraint');json(res,error.status||(conflict?409:500),{error:conflict?'Já existe um cadastro com esses dados.':error.status?error.message:'Não foi possível concluir a operação.'}); }
});
if(process.env.NODE_ENV!=='test') server.listen(Number(process.env.PORT)||3000,process.env.HOST||'127.0.0.1',()=>console.log(`OneChurch: http://${process.env.HOST||'127.0.0.1'}:${process.env.PORT||3000}`));
