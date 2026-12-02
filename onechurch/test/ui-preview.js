// Isolated UI fixture: never opens or modifies the church's database.
import { readFileSync } from 'node:fs';
process.env.NODE_ENV='test';process.env.DB_PATH=':memory:';
const { server }=await import('../server.js');
await new Promise(resolve=>server.listen(3102,'127.0.0.1',resolve));
const url='http://127.0.0.1:3102';
let cookie='';
async function post(path,body,method='POST'){
  const response=await fetch(url+'/api'+path,{method,headers:{'Content-Type':'application/json',Cookie:cookie},body:JSON.stringify(body)});
  const result=await response.json();if(!response.ok)throw new Error(JSON.stringify(result));
  if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];return result;
}
const credentials={name:'Administrador de teste',email:'preview@example.test',password:'SomenteTesteLocal123!',church_name:'Igreja de teste · Sede'};
await post('/setup',credentials);await post('/login',credentials);
const signature='data:image/png;base64,'+readFileSync(new URL('../public/assets/slide1_pic3.png',import.meta.url)).toString('base64');
await post('/my-signature',{signature},'PUT');
await post('/document-settings',{pastor_name:'Pastor de teste',pastor_signature:signature},'PUT');
await post('/members',{name:'Membro de teste',congregation_id:1,position:'Membro',phone:'',signature});
await post('/entries',{kind:'dizimo',congregation_id:1,member_id:1,amount_cents:123456,date:'2026-12-01',method:'pix'});
console.log('Prévia isolada: '+url+' · preview@example.test · SomenteTesteLocal123!');
