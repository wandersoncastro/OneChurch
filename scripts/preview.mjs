import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { resolve, sep, extname } from 'node:path';
const root=resolve('apps/onechurch/dist');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.png':'image/png','.ico':'image/x-icon','.css':'text/css','.map':'application/json'};
await stat(resolve(root,'index.html'));
const server=http.createServer(async(req,res)=>{
  try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    let file=resolve(root,'.'+pathname);if(file!==root&&!file.startsWith(root+sep)){res.writeHead(404);return res.end();}
    if(pathname==='/')file=resolve(root,'index.html');
    let data;try{data=await readFile(file);}catch{if(extname(pathname)){res.writeHead(404);return res.end();}file=resolve(root,'index.html');data=await readFile(file);}
    res.writeHead(200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(data);
  }catch{res.writeHead(500);res.end('Não foi possível abrir a prévia.');}
});
server.listen(Number(process.env.PORT)||3100,'127.0.0.1',()=>console.log(`OneChurch Expo · http://127.0.0.1:${process.env.PORT||3100}`));
