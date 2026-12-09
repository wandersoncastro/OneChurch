import React from 'react';
import { Text, View } from 'react-native';
import type { Congregation, Entry, ExpenseType, Member } from '../types';
import { money } from '../lib/finance';
import { Badge, Button, colors, ui } from './ui';
import {ExpenseReceiptAction} from './ExpenseReceipt';
import { DataTable } from './DataTable';

export function EntryTable({entries,members,congregations,expenseTypes=[],departments=[],onReceipt,onVoid}:{entries:Entry[];members:Member[];congregations:Congregation[];expenseTypes?:ExpenseType[];departments?:{id:string;name:string}[];onReceipt?:(id:string)=>void;onVoid?:(entry:Entry)=>void}){
  const actions=Boolean(onReceipt||onVoid||entries.some(e=>e.kind==='despesa'&&/^[0-9a-f-]{36}$/i.test(e.id))),methods:Record<string,string>={pix:'Pix',dinheiro:'Dinheiro',transferencia:'Transferência',cartao:'Cartão',outro:'Outro'};
  return <DataTable columns={[{title:'Descrição / membro',flex:1.7},{title:'Congregação'},{title:'Tipo'},{title:'Data'},{title:'Valor',right:true},...(actions?[{title:'Ações',flex:1.5}]:[])]} empty="Nenhum lançamento neste período. Comece registrando um dízimo, oferta ou despesa." rows={entries.map(e=>({id:e.id,cells:[
    <View><Text style={[ui.text,{fontSize:14,fontWeight:'600'}]}>{e.member_name||members.find(m=>m.id===e.member_id)?.name||e.description||e.expense_type_name||expenseTypes.find(t=>t.id===e.expense_type_id)?.name||(e.kind==='oferta'?'Oferta sem identificação':'Dízimo')}</Text><Text style={[ui.muted,{fontSize:12,marginTop:5}]}>{e.voided_at?'Estornado: '+e.void_reason:e.description||e.expense_type_name||expenseTypes.find(t=>t.id===e.expense_type_id)?.name||methods[e.method]||e.method}</Text>{e.department_id?<Text style={[ui.muted,{fontSize:12}]}>Departamento: {e.department_name||departments.find(d=>d.id===e.department_id)?.name||'Departamento vinculado'}</Text>:null}</View>,
    e.congregation_name||congregations.find(c=>c.id===e.congregation_id)?.name||'—',
    <Badge>{e.voided_at?'Estornado':e.kind==='dizimo'?'Dízimo':e.kind==='oferta'?(e.project_id?'Arrecadação de projeto':'Oferta'):'Despesa'}</Badge>,
    e.date.split('-').reverse().join('/'),
    <Text style={{textAlign:'right',fontWeight:'600',fontSize:14,color:e.voided_at?colors.muted:e.kind==='despesa'?colors.red:colors.green}}>{e.kind==='despesa'?'− ':''}{money(e.amount_cents)}</Text>,
    ...(actions?[<View style={[ui.row,{gap:8}]}>{!e.voided_at&&e.kind==='dizimo'&&onReceipt?<Button title="Comprovante" secondary onPress={()=>onReceipt(e.id)}/>:null}{e.kind==='despesa'?<ExpenseReceiptAction entryId={e.id}/>:null}{!e.voided_at&&onVoid?<Button title="Estornar" danger onPress={()=>onVoid(e)}/>:null}</View>]:[])
  ]}))}/>;
}
