import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Text, View, useWindowDimensions } from 'react-native';
import { mediaUrl } from '../lib/supabase';
import { downloadReceipt, prepareReceipt, shareReceipt } from '../lib/share';
import { money } from '../lib/finance';
import { currencyWords } from '../lib/currency.mjs';
import { Button, colors, Editor, ui } from './ui';
import type { Receipt } from '../types';

export function ReceiptView({receipt,onClose}:{receipt:Receipt;onClose:()=>void}){
  const {width}=useWindowDimensions();const receiptWidth=Math.min(350,Math.max(220,width-96));
  const ref=useRef<React.ComponentRef<typeof View>>(null);const [signature,setSignature]=useState(''),[ready,setReady]=useState(false),[imageReady,setImageReady]=useState(false),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{let live=true;mediaUrl(receipt.signature_path).then(url=>{if(live)setSignature(url);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[receipt.signature_path]);
  useEffect(()=>{setReady(false);if(!imageReady)return;let live=true;prepareReceipt(ref,'comprovante-dizimo-'+String(receipt.receipt_number).padStart(6,'0')+'.png').then(()=>{if(live)setReady(true);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[imageReady,receipt.receipt_number,receiptWidth]);
  async function download(){setBusy(true);setError('');try{await downloadReceipt(ref);}catch(e){setError(e instanceof Error?e.message:'Não foi possível baixar.');}finally{setBusy(false);}}
  async function share(){setBusy(true);setError('');try{setNotice('');const result=await shareReceipt(ref);if(result==='downloaded')setNotice('Este navegador não compartilha arquivos diretamente. A imagem foi baixada: abra o WhatsApp e anexe o PNG na conversa.');}catch(e){setError(e instanceof Error?e.message:'Não foi possível compartilhar.');}finally{setBusy(false);}}
  const line=(label:string,value:string)=><View style={{gap:3,marginBottom:12}}><Text style={{color:colors.muted,fontSize:11}}>{label}</Text><Text style={{color:colors.text,fontSize:14,lineHeight:19}}>{value}</Text></View>;
  return <Editor title="Comprovante de dízimo" onClose={onClose} error={error} busy={busy} footer={<><Button title={busy?'Aguarde…':ready?'Compartilhar / WhatsApp':'Preparando imagem…'} disabled={!ready||busy} onPress={share}/>{Platform.OS==='web'?<Button title="Baixar PNG" secondary disabled={!ready||busy} onPress={download}/>:null}</>}>
    <View style={{alignItems:'center',paddingBottom:12}}>
      <View ref={ref} collapsable={false} style={{width:receiptWidth,padding:20,backgroundColor:'#fff',borderTopWidth:5,borderColor:colors.orange}}>
        <Image source={require('../../assets/slide1_pic1.png')} resizeMode="contain" style={{width:receiptWidth-40,height:58,marginBottom:12}}/>
        <Text style={{textAlign:'center',fontWeight:'700',fontSize:19,color:colors.text}}>Comprovante de Dízimo</Text>
        <Text style={{textAlign:'center',fontSize:12,color:colors.muted,marginTop:6,marginBottom:16}}>ID: {String(receipt.receipt_number).padStart(6,'0')}</Text>
        {line('Nome',receipt.member_name)}{line('Igreja',receipt.congregation_name)}{line('Data',receipt.date.split('-').reverse().join('/'))}
        <View style={{padding:12,backgroundColor:'#fff4e9',marginBottom:12}}><Text style={{fontSize:20,fontWeight:'700',color:colors.text}}>Valor: {money(receipt.amount_cents)}</Text></View>
        {line('Valor por extenso',currencyWords(receipt.amount_cents))}
        <View style={{paddingTop:8,alignItems:'center',marginTop:4}}>{signature?<Image source={{uri:signature}} resizeMode="contain" onLoad={()=>setImageReady(true)} onError={()=>setError('Não foi possível carregar a assinatura. Reabra o comprovante.')} style={{width:Math.min(220,receiptWidth-40),height:48}}/>:<ActivityIndicator color={colors.orange}/>}<View style={{height:1,backgroundColor:'#9aa3b2',width:Math.min(250,receiptWidth-40),marginTop:6}}/><Text style={{fontSize:13,color:colors.text,marginTop:6}}>Assinatura do Tesoureiro</Text><Text style={{fontSize:12,color:colors.muted,marginTop:3,textAlign:'center'}}>{receipt.treasurer_name}</Text></View>
        <Text style={{textAlign:'center',fontSize:9,lineHeight:12,color:colors.muted,marginTop:16}}>Documento gerado a partir do lançamento registrado no OneChurch.</Text>
      </View>
    </View>{notice?<Text accessibilityRole="alert" style={ui.muted}>{notice}</Text>:null}
    <Text style={[ui.muted,{marginTop:12}]}>Escolha o WhatsApp e o destinatário no seletor do aparelho. Se o navegador não permitir compartilhar imagens, use Baixar PNG e anexe o arquivo na conversa.</Text>
  </Editor>;
}

