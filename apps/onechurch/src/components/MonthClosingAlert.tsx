import React,{useEffect,useState} from 'react';
import {AppState,Text,View} from 'react-native';
import {client} from '../lib/supabase';
import {orgError,dateLabel} from '../lib/organization';
import {Button,ui} from './ui';
type Alert={enabled:boolean;current_month:string;pending_month:string|null;due_on:string|null;is_due:boolean;days_overdue:number|null;open_past_count:number;current_is_open:boolean};
export function MonthClosingAlert({revision,onOpen}:{revision:string;onOpen:()=>void}){
 const [status,setStatus]=useState<Alert|null>(null),[error,setError]=useState('');
 useEffect(()=>{let live=true,request=0;async function refresh(){const version=++request;try{const r=await client().rpc('accounting_closing_alert');if(r.error)throw r.error;if(live&&version===request){setStatus(r.data);setError('');}}catch(e){if(live&&version===request)setError(orgError(e));}}void refresh();const timer=setInterval(()=>{void refresh();},60000);const foreground=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});return()=>{live=false;clearInterval(timer);foreground.remove();};},[revision]);
 if(error)return <View style={[ui.card,{backgroundColor:'#fff8ef',borderColor:'#f3dec9'}]}><Text style={ui.h2}>Não foi possível conferir o fechamento mensal</Text><Text style={ui.muted}>{error}</Text><Button title="Conferir competências" secondary onPress={onOpen}/></View>;
 if(!status||status.enabled&&!status.is_due)return null;
 return <View accessibilityRole="alert" style={[ui.card,{backgroundColor:'#fff8ef',borderColor:'#e7b274',gap:10}]}><Text style={ui.h2}>{status.enabled?'Atenção: fechamento mensal pendente':'Inicie o controle de fechamento mensal'}</Text><Text style={ui.text}>{status.enabled?`A competência ${status.pending_month?.slice(0,7).split('-').reverse().join('/')} continua aberta. Confira os lançamentos e feche o mês para manter as competências em dia.`:'Abra a primeira competência para que o sistema controle os meses e avise sobre fechamentos pendentes.'}</Text>{status.enabled?<Text style={ui.muted}>{status.open_past_count} competência(s) anterior(es) em aberto · lembrete desde {status.due_on?dateLabel(status.due_on):'—'}. {status.current_is_open?'O mês atual já está aberto; confira também o mês anterior reaberto.':'Ao fechar, o próximo mês será aberto automaticamente.'}</Text>:null}<Button title={status.enabled?'Conferir e fechar mês':'Abrir primeira competência'} onPress={onOpen}/><Text style={ui.muted}>O lembrete não fecha meses nem altera a data dos lançamentos. O fechamento continua sendo feito pelo administrador.</Text></View>;
}
