import {useEffect,useRef,useState} from 'react';
import {Platform,Linking} from 'react-native';
import * as Picker from 'expo-document-picker';
import * as Crypto from 'expo-crypto';
import {File} from 'expo-file-system';
import {client} from './supabase';
export type ExpenseFile={name:string;mime:string;size:number;bytes:Uint8Array;extension:string;path?:string;uploaded?:boolean;submitted?:boolean};
export async function pickExpenseFile():Promise<ExpenseFile|null>{
 const result=await Picker.getDocumentAsync({type:['image/png','image/jpeg','image/webp','application/pdf'],multiple:false,copyToCacheDirectory:true,base64:false});if(result.canceled)return null;
 const asset=result.assets[0];if(!asset)throw Error('Não foi possível ler o arquivo.');if(asset.size&&asset.size>10485760)throw Error('O comprovante deve ter até 10 MB.');
 const bytes=Platform.OS==='web'?new Uint8Array(await (asset.file?asset.file.arrayBuffer():fetch(asset.uri).then(r=>r.arrayBuffer())) as ArrayBuffer):await new File(asset.uri).bytes();
 if(!bytes.length||bytes.length>10485760)throw Error('Selecione um arquivo válido de até 10 MB.');
 const header=String.fromCharCode(...bytes.slice(0,12));let mime='',extension='';
 if(header.startsWith('%PDF-')){mime='application/pdf';extension='pdf';}else if(bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff){mime='image/jpeg';extension='jpg';}else if(bytes[0]===0x89&&header.slice(1,4)==='PNG'){mime='image/png';extension='png';}else if(header.startsWith('RIFF')&&header.slice(8,12)==='WEBP'){mime='image/webp';extension='webp';}else throw Error('Selecione uma imagem PNG, JPEG, WebP ou um PDF.');
 return {name:asset.name.slice(0,200)||`comprovante.${extension}`,mime,size:bytes.length,bytes,extension};
}
async function discard(file:ExpenseFile|null){if(file?.path&&!file.submitted)await client().storage.from('expense-receipts').remove([file.path]);}
export function useExpenseFile(){
 const [file,setFile]=useState<ExpenseFile|null>(null),reference=useRef<ExpenseFile|null>(null);
 useEffect(()=>()=>{void discard(reference.current).catch(()=>{});},[]);
 function replace(next:ExpenseFile|null){const old=reference.current;reference.current=next;setFile(next);if(old!==next)void discard(old).catch(()=>{});}
 return [file,replace] as const;
}
export async function uploadExpenseFile(file:ExpenseFile|null){
 if(!file)return null;
 if(!file.path){const {data,error}=await client().auth.getUser();if(error||!data.user)throw Error('Entre novamente para enviar o comprovante.');file.path=`${data.user.id}/${Crypto.randomUUID()}.${file.extension}`;}
 if(!file.uploaded){const {error}=await client().storage.from('expense-receipts').upload(file.path,new Uint8Array(file.bytes).buffer,{contentType:file.mime,upsert:false});if(error&&String((error as {statusCode?:string}).statusCode)!=='409')throw error;file.uploaded=true;}
 return {path:file.path,name:file.name,mime:file.mime,size:file.size};
}
export async function saveExpense(request:string,data:Record<string,unknown>,file:ExpenseFile|null){
 const attachment=await uploadExpenseFile(file);if(file)file.submitted=true;
 const r=await client().rpc('create_expense_with_receipt',{p_request:request,p_data:data,p_file:attachment});if(r.error)throw r.error;return r.data as string;
}
export async function openExpenseFile(path:string){const r=await client().storage.from('expense-receipts').createSignedUrl(path,120);if(r.error)throw r.error;await Linking.openURL(r.data.signedUrl);}
