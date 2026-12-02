import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { colors, ui } from './ui';

export type TableColumn={title:string;flex?:number;right?:boolean};
export function DataTable({columns,rows,empty='Nenhum registro encontrado.'}:{columns:TableColumn[];rows:{id:string;cells:React.ReactNode[]}[];empty?:string}){
  if(!rows.length)return <Text style={ui.empty}>{empty}</Text>;
  return <ScrollView horizontal style={{marginHorizontal:-24}} contentContainerStyle={{flexGrow:1}}><View style={{flex:1,minWidth:columns.length*155}}>
    <View style={{flexDirection:'row',backgroundColor:'#fcfcfe'}}>{columns.map((c,i)=><Text key={i} style={{flex:c.flex||1,minWidth:130,paddingHorizontal:16,paddingVertical:14,fontSize:12,color:colors.muted,fontWeight:'600',textAlign:c.right?'right':'left'}}>{c.title}</Text>)}</View>
    {rows.map(row=><View key={row.id} style={{flexDirection:'row',alignItems:'center',borderTopWidth:1,borderColor:'#f0f2f6'}}>{row.cells.map((cell,i)=><View key={i} style={{flex:columns[i]?.flex||1,minWidth:130,paddingHorizontal:16,paddingVertical:17,gap:5,alignItems:columns[i]?.right?'flex-end':'stretch'}}>{typeof cell==='string'?<Text style={[ui.text,{fontSize:14}]}>{cell}</Text>:cell}</View>)}</View>)}
  </View></ScrollView>;
}
