import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Button, ui } from './ui';
import { pickMedia } from '../lib/media';
import { mediaUrl } from '../lib/supabase';

export function MediaField({label,path,prefix,onChange,disabled=false}:{label:string;path:string;prefix:string;onChange:(path:string)=>void;disabled?:boolean}){
  const [url,setUrl]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  useEffect(()=>{let live=true;setUrl('');if(path)mediaUrl(path).then(url=>{if(live)setUrl(url);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[path]);
  async function select(){setBusy(true);setError('');try{const next=await pickMedia(prefix);if(next)onChange(next);}catch(e){setError(e instanceof Error?e.message:'Não foi possível carregar a imagem.');}finally{setBusy(false);}}
  return <View style={{marginBottom:20,gap:10}}><Text style={ui.label}>{label}</Text>{url?<Image accessibilityLabel={label} source={{uri:url}} resizeMode="contain" style={{width:'100%',height:110,backgroundColor:'#fff',borderWidth:1,borderColor:'#e5e9ef',borderRadius:8}}/>:<Text style={ui.muted}>Imagem não cadastrada</Text>}{!disabled?<View style={ui.row}><Button title={busy?'Enviando…':'Selecionar imagem'} secondary onPress={select} disabled={busy}/>{path?<Button title="Remover do cadastro" danger onPress={()=>onChange('')} disabled={busy}/>:null}</View>:null}{error?<Text style={ui.error}>{error}</Text>:null}</View>;
}
