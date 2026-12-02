import { toBlob } from 'html-to-image';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),5000);}
export async function shareReceipt(ref:RefObject<ComponentRef<typeof View>|null>){
  if(!ref.current)throw new Error('Aguarde o comprovante carregar.');
  const blob=await toBlob(ref.current as unknown as HTMLElement,{pixelRatio:3,cacheBust:false,backgroundColor:'#ffffff'});
  if(!blob)throw new Error('Não foi possível gerar o PNG.');
  // Download is dependable across desktop browsers; the PNG can be attached in WhatsApp.
  download(blob,'comprovante-dizimo.png');
}
export async function shareCsv(contents:string){download(new Blob([contents],{type:'text/csv;charset=utf-8'}),'onechurch-lancamentos.csv');}
