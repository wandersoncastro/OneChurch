import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import type { Entry } from '../types';
import { money } from '../lib/finance';
import { colors, Panel, ui } from './ui';

export function FinancialChart({entries,trend}:{entries:Entry[];trend?:{month:string;gross:number;expenses:number}[]}){
  const months=new Map<string,{gross:number;expenses:number}>();
  for(const e of entries){
    if(e.voided_at)continue;
    const month=e.date.slice(0,7),row=months.get(month)||{gross:0,expenses:0};
    row[e.kind==='despesa'?'expenses':'gross']+=e.amount_cents;
    months.set(month,row);
  }
  const rows: [string,{gross:number;expenses:number}][]=trend?trend.map(t=>[t.month,t]):[...months].sort(([a],[b])=>a.localeCompare(b));
  const max=Math.max(1,...rows.flatMap(([,r])=>[r.gross,r.expenses]));
  return <Panel title="Movimentação financeira">
    <View style={[ui.row,{justifyContent:'flex-end'}]}><Text style={[ui.muted,{color:'#ce8329'}]}>■ Entradas</Text><Text style={ui.muted}>■ Despesas</Text></View>
    {rows.length?<ScrollView horizontal contentContainerStyle={{flexGrow:1}}><View style={{height:230,flex:1,minWidth:rows.length*68,flexDirection:'row',gap:18,paddingTop:20,paddingBottom:28,borderBottomWidth:1,borderColor:colors.border}}>
      {rows.map(([month,row])=><View key={month} accessible accessibilityLabel={`${month}: entradas ${money(row.gross)}, despesas ${money(row.expenses)}`} style={{flex:1,alignItems:'center',justifyContent:'flex-end'}}>
        <View style={{flexDirection:'row',alignItems:'flex-end',gap:5,height:'100%'}}>
          <View style={{width:24,height:`${Math.max(1,row.gross/max*100)}%`,backgroundColor:'#f5a33e',borderTopLeftRadius:5,borderTopRightRadius:5}}/>
          <View style={{width:24,height:`${Math.max(1,row.expenses/max*100)}%`,backgroundColor:'#e2e6ed',borderTopLeftRadius:5,borderTopRightRadius:5}}/>
        </View><Text style={{position:'absolute',bottom:-24,fontSize:12,color:colors.muted}}>{new Date(month+'-15T12:00:00').toLocaleDateString('pt-BR',{month:'short'})}/{month.slice(2)}</Text>
      </View>)}
    </View></ScrollView>:<View style={{minHeight:230,justifyContent:'center',alignItems:'center',gap:8}}><Text style={ui.h2}>A história financeira começa aqui</Text><Text style={[ui.muted,{textAlign:'center'}]}>Os lançamentos do período formarão este gráfico.</Text></View>}
  </Panel>;
}
