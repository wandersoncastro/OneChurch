import { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';

export async function shareReceipt(ref:RefObject<ComponentRef<typeof View>|null>){
  if(!await Sharing.isAvailableAsync())throw new Error('O compartilhamento não está disponível neste aparelho.');
  const uri=await captureRef(ref,{format:'png',quality:1,width:1000,result:'tmpfile'});
  await Sharing.shareAsync(uri,{mimeType:'image/png',UTI:'public.png',dialogTitle:'Compartilhar comprovante de dízimo'});
}
export async function shareCsv(contents:string){
  const file=new File(Paths.cache,'onechurch-lancamentos.csv');file.write(contents);
  await Sharing.shareAsync(file.uri,{mimeType:'text/csv',UTI:'public.comma-separated-values-text'});
}
