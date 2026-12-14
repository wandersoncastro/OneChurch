import {rowColor} from './StripedRows';
import React,{useEffect,useState} from 'react';
import { ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { colors, ui } from './ui';
import {Pagination} from './Pagination';

export type TableColumn={title:string;flex?:number;right?:boolean};
export function DataTable({columns,rows:allRows,empty='Nenhum registro encontrado.'}:{columns:TableColumn[];rows:{id:string;cells:React.ReactNode[]}[];empty?:string}){
  const {width}=useWindowDimensions();
  const [page,setPage]=useState(0);useEffect(()=>{setPage(0);},[allRows.length]);
  const rows=allRows.slice(page*25,(page+1)*25),pager=allRows.length>25?<Pagination page={page} total={allRows.length} onPage={setPage}/>:null;
  if(!rows.length)return <Text style={ui.empty}>{empty}</Text>;
  if(width<=760)return <View style={{gap:16}}>{rows.map((row,index)=><View key={row.id} style={{borderWidth:1,borderColor:colors.border,borderRadius:10,padding:14,gap:14,minWidth:0,backgroundColor:rowColor(page*25+index)}}>{row.cells.map((cell,i)=><View key={i} style={{gap:5,minWidth:0}}><Text style={{fontSize:12,color:colors.muted,fontWeight:'600'}}>{columns[i]?.title}</Text>{typeof cell==='string'?<Text style={[ui.text,{fontSize:14}]}>{cell}</Text>:cell}</View>)}</View>)}{pager}</View>;
  return <View><ScrollView horizontal style={{marginHorizontal:-24}} contentContainerStyle={{flexGrow:1}}><View style={{flex:1,minWidth:columns.length*155}}>
    <View style={{flexDirection:'row',backgroundColor:'#fcfcfe'}}>{columns.map((c,i)=><Text key={i} style={{flex:c.flex||1,minWidth:130,paddingHorizontal:16,paddingVertical:14,fontSize:12,color:colors.muted,fontWeight:'600',textAlign:c.right?'right':'left'}}>{c.title}</Text>)}</View>
    {rows.map((row,index)=><View key={row.id} style={{flexDirection:'row',alignItems:'center',borderTopWidth:1,borderColor:'#e4e9f1',backgroundColor:rowColor(page*25+index)}}>{row.cells.map((cell,i)=><View key={i} style={{flex:columns[i]?.flex||1,minWidth:130,paddingHorizontal:16,paddingVertical:17,gap:5,alignItems:columns[i]?.right?'flex-end':'stretch'}}>{typeof cell==='string'?<Text style={[ui.text,{fontSize:14}]}>{cell}</Text>:cell}</View>)}</View>)}
  </View></ScrollView>{pager}</View>;
}
