import React, { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { mediaUrl } from '../lib/supabase';
import { ui } from './ui';

export function MediaPreview({path,label,photo=false}:{path:string;label:string;photo?:boolean}){
  const [url,setUrl]=useState(''),[failed,setFailed]=useState(false);
  useEffect(()=>{let live=true;setUrl('');setFailed(false);if(path)mediaUrl(path).then(value=>{if(live)setUrl(value);}).catch(()=>{if(live)setFailed(true);});return()=>{live=false;};},[path]);
  return <View style={photo?{width:38,height:38,borderRadius:19,overflow:'hidden',backgroundColor:'#f1f3f7',alignItems:'center',justifyContent:'center'}:{width:'100%',maxWidth:320,height:100,borderWidth:1,borderStyle:'dashed',borderColor:'#b8c0ce',borderRadius:6,backgroundColor:'#fff',alignItems:'center',justifyContent:'center',padding:8}}>
    {url?<Image source={{uri:url}} accessibilityLabel={label} resizeMode={photo?'cover':'contain'} style={{width:'100%',height:'100%'}}/>:<Text style={[ui.muted,{fontSize:photo?16:13,textAlign:'center'}]}>{photo?'◎':failed?'Não foi possível carregar a assinatura':path?'Carregando assinatura…':'Assinatura não cadastrada'}</Text>}
  </View>;
}
