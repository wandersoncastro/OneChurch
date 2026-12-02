import { toBlob } from 'html-to-image';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
type ReceiptRef=RefObject<ComponentRef<typeof View>|null>;
export type ShareResult='shared'|'downloaded'|'cancelled';
const prepared=new WeakMap<object,File>();
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
export async function prepareReceipt(ref:ReceiptRef,name='comprovante-dizimo.png'){
  if(!ref.current)throw new Error('Aguarde o comprovante carregar.');
  const node=ref.current as unknown as HTMLElement;
  const blob=await toBlob(node,{pixelRatio:3,cacheBust:false,backgroundColor:'#ffffff'});
  if(!blob)throw new Error('Não foi possível gerar o PNG.');
  prepared.set(node,new File([blob],name,{type:'image/png'}));
}
function receiptFile(ref:ReceiptRef){const file=ref.current&&prepared.get(ref.current);if(!file)throw new Error('Aguarde a preparação da imagem do comprovante.');return file;}
export async function shareReceipt(ref:ReceiptRef):Promise<ShareResult>{
  const file=receiptFile(ref);
  if(navigator.share&&navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file],title:'Comprovante de dízimo'});return 'shared';}
    catch(error){if(error instanceof Error&&error.name==='AbortError')return 'cancelled';throw new Error('Não foi possível compartilhar. Use Baixar PNG e anexe a imagem no WhatsApp.');}
  }
  download(file,file.name);return 'downloaded';
}
export async function downloadReceipt(ref:ReceiptRef){const file=receiptFile(ref);download(file,file.name);}
export async function shareCsv(contents:string){download(new Blob([contents],{type:'text/csv;charset=utf-8'}),'onechurch-lancamentos.csv');}
