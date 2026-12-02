import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { Congregation, Entry, Member } from '../types';
import { money } from '../lib/finance';
import { Badge, colors, ui } from './ui';

export function EntryTable({entries,members,congregations}:{entries:Entry[];members:Member[];congregations:Congregation[]}){
  const cell={flex:1,minWidth:120,paddingHorizontal:16,paddingVertical:17};
  return entries.length?<ScrollView horizontal contentContainerStyle={{flexGrow:1}}><View style={{flex:1,minWidth:740}}>
    <View style={{flexDirection:'row',backgroundColor:'#fcfcfe'}}>{['Data','Membro / Descrição','Congregação','Tipo','Valor'].map((label,i)=><Text key={label} style={[cell,{fontSize:12,color:colors.muted,fontWeight:'600',flex:i===1?1.6:1,textAlign:i===4?'right':'left'}]}>{label}</Text>)}</View>
    {entries.map(e=><View key={e.id} style={{flexDirection:'row',alignItems:'center',borderTopWidth:1,borderColor:'#f0f2f6'}}>
      <Text style={[cell,ui.muted]}>{e.date.split('-').reverse().join('/')}</Text>
      <Text style={[cell,{flex:1.6,color:colors.text,fontSize:14,fontWeight:'600'}]}>{members.find(m=>m.id===e.member_id)?.name||e.description||'Lançamento'}</Text>
      <Text style={[cell,ui.muted]}>{congregations.find(c=>c.id===e.congregation_id)?.name}</Text>
      <View style={cell}><Badge>{e.voided_at?'Estornado':e.kind==='dizimo'?'Dízimo':e.kind==='oferta'?'Oferta':'Despesa'}</Badge></View>
      <Text style={[cell,{textAlign:'right',fontWeight:'600',fontSize:14,color:e.voided_at?colors.muted:e.kind==='despesa'?colors.red:colors.green}]}>{money(e.amount_cents)}</Text>
    </View>)}
  </View></ScrollView>:<Text style={ui.empty}>Nenhum lançamento neste período.</Text>;
}
