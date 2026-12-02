// Read-only export: never changes the original SQLite database or hashes/passwords.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const file=resolve(process.argv[2]||'onechurch/data/onechurch.sqlite');
if(!existsSync(file))throw new Error('Banco antigo não encontrado. Informe o caminho como argumento.');
const db=new DatabaseSync(file,{readOnly:true});
const result={exported_at:new Date().toISOString(),congregations:db.prepare('select * from congregations').all(),members:db.prepare('select * from members').all(),expense_types:db.prepare('select * from expense_types').all(),entries:db.prepare('select * from entries').all(),users:db.prepare('select id,name,email,role,congregation_id,active from users').all(),document_settings:db.prepare('select * from document_settings').all()};
db.close();mkdirSync('migration-data',{recursive:true});const destination=resolve('migration-data/legacy-export.json');writeFileSync(destination,JSON.stringify(result,null,2));console.log('Exportação protegida pelo .gitignore: '+destination);
