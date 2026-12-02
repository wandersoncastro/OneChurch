import { captureRef } from 'react-native-view-shot';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as Print from 'expo-print';
import { buildCardPdf } from './card-pdf.mjs';
import { cardFilename, type CardExport, type CardRef } from './card-export-types';

export async function prepareCard(front:CardRef,back:CardRef,name:string):Promise<CardExport>{
  const options={format:'png' as const,result:'base64' as const,width:1296,quality:1};
  const [f,b]=await Promise.all([captureRef(front,options),captureRef(back,options)]);
  const frontPng='data:image/png;base64,'+f,backPng='data:image/png;base64,'+b;
  return {front:frontPng,back:backPng,pdf:await buildCardPdf(frontPng,backPng),filename:cardFilename(name)};
}
function pdfFile(card:CardExport){const file=new File(Paths.cache,card.filename);file.write(card.pdf);return file;}
export async function saveCardPdf(card:CardExport){if(!await Sharing.isAvailableAsync())throw new Error('O compartilhamento de arquivos não está disponível neste aparelho.');await Sharing.shareAsync(pdfFile(card).uri,{mimeType:'application/pdf',UTI:'com.adobe.pdf',dialogTitle:'Salvar carteirinha PDF'});}
export async function printCard(card:CardExport){await Print.printAsync({uri:pdfFile(card).uri});}
