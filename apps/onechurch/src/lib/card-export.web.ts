import { toPng } from 'html-to-image';
import { buildCardPdf, cardsPrintHtml } from './card-pdf.mjs';
import { cardFilename, type CardExport, type CardRef } from './card-export-types';

export async function prepareCard(front:CardRef,back:CardRef,name:string):Promise<CardExport>{
  if(!front.current||!back.current)throw new Error('Aguarde a prévia carregar.');
  const options={pixelRatio:4,backgroundColor:'#ffffff',cacheBust:false};
  const [frontPng,backPng]=await Promise.all([toPng(front.current as unknown as HTMLElement,options),toPng(back.current as unknown as HTMLElement,options)]);
  return {front:frontPng,back:backPng,pdf:await buildCardPdf(frontPng,backPng),filename:cardFilename(name)};
}
export async function saveCardPdf(card:CardExport){
  const blob=new Blob([new Uint8Array(card.pdf)],{type:'application/pdf'}),url=URL.createObjectURL(blob);
  const link=document.createElement('a');link.href=url;link.download=card.filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
export async function printCard(card:CardExport){
  const frame=document.createElement('iframe');frame.title='Impressão da carteirinha';frame.style.cssText='position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0';document.body.append(frame);
  try{
    await new Promise<void>((resolve,reject)=>{frame.onload=()=>resolve();frame.onerror=()=>reject(new Error('Não foi possível abrir a impressão. Use Salvar PDF.'));frame.srcdoc=cardsPrintHtml(card.cards||[{front:card.front,back:card.back}]);});
    const doc=frame.contentDocument;if(!doc||!frame.contentWindow)throw new Error('Use Salvar PDF para imprimir pelo leitor de PDF.');
    await Promise.all([...doc.images].map(img=>img.decode()));
    frame.contentWindow.focus();frame.contentWindow.print();
  }finally{setTimeout(()=>frame.remove(),60000);}
}
