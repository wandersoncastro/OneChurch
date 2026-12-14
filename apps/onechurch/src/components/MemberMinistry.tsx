import {StripedRows} from './StripedRows';
import {usePage,fetchPage} from '../lib/pagination';
import {PageControls} from './Pagination';
import {RecordChoice} from './RecordChoice';
import React,{useEffect,useState} from 'react';
import {Text,View} from 'react-native';
import type {Congregation,Member} from '../types';
import {client} from '../lib/supabase';
import {today} from '../lib/finance';
import {shareCsv} from '../lib/share';
import {csvRows,dateLabel,ministries,orgError,type MinistryChange} from '../lib/organization';
import {Button,Choice,Editor,Field,Panel,ui} from './ui';

export function MemberMinistry({member,onClose,onChanged}:{member:Member;onClose:()=>void;onChanged:()=>Promise<void>}){
 const [rows,setRows]=useState<MinistryChange[]>([]),[role,setRole]=useState('auxiliar'),[date,setDate]=useState(today()),[reason,setReason]=useState(''),[correction,setCorrection]=useState(''),[correctionReason,setCorrectionReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const list=usePage<MinistryChange>('ministry_history',{member:member.id});
 const [current,setCurrent]=useState<{position:string;since_date:string|null}>({position:member.position,since_date:null});
 useEffect(()=>{setRows(list.rows);void client().rpc('ministry_summary',{p_member:member.id}).then(r=>{if(r.error)setError(orgError(r.error));else setCurrent(r.data);});},[list.rows,member.id]);
 async function load(){list.refresh();}

 async function save(voidId?:string){setBusy(true);setError('');try{const {error}=voidId?await client().rpc('void_ministry_change',{p_id:voidId,p_reason:correctionReason}):await client().rpc('record_ministry_change',{p_member:member.id,p_ministry:role,p_date:date,p_reason:reason});if(error)throw error;setCorrection('');setCorrectionReason('');setReason('');await load();await onChanged();}catch(e){setError(orgError(e));}finally{setBusy(false);}}
 const sinceDate=current.since_date;
 return <Editor title={`Funções e histórico · ${member.name}`} onClose={onClose} readOnly busy={busy} error={error}>
  <View style={{gap:12}}><Text style={ui.text}>Função atual: {current.position}</Text><Text style={ui.muted}>{sinceDate?`Vigente desde ${dateLabel(sinceDate)}`:'Sem data de vigência cadastrada. O cargo anterior foi preservado; informe as datas reais.'}</Text>
   <Text style={ui.h2}>Registrar função ministerial</Text><Choice label="Função" value={role} onChange={setRole} items={Object.entries(ministries).map(([id,name])=>({id,name}))}/><Field label="Vigência (AAAA-MM-DD)" value={date} onChangeText={setDate}/><Field label="Observação / motivo" value={reason} onChangeText={setReason} multiline maxLength={500}/><Text style={ui.muted}>É permitido pular níveis e cadastrar mudanças antigas. A função atual vem da mudança mais recente pela data de vigência.</Text><Button title="Registrar mudança" onPress={()=>save()} disabled={busy}/>
   <Text style={ui.h2}>Histórico completo</Text><StripedRows>{rows.map(r=><View key={r.id} style={{borderTopWidth:1,borderColor:'#e8ebf1',paddingVertical:12,gap:8}}><Text style={ui.text}>{dateLabel(r.effective_date)} · {ministries[r.ministry]}{r.voided_at?' · ANULADO':''}</Text><Text style={ui.muted}>{r.reason||'Sem observação'} · Registrado em {new Date(r.recorded_at).toLocaleDateString('pt-BR')}</Text>{r.voided_at?<Text style={ui.muted}>Correção: {r.void_reason}</Text>:<Button title="Anular registro incorreto" secondary disabled={busy} onPress={()=>setCorrection(r.id)}/>} {correction===r.id?<><Field label="Motivo da correção" value={correctionReason} onChangeText={setCorrectionReason} maxLength={500}/><Button title="Confirmar anulação" disabled={busy||correctionReason.trim().length<3} onPress={()=>save(r.id)}/></>:null}</View>)}</StripedRows>
   <PageControls data={list}/>{!rows.length?<Text style={ui.muted}>Nenhuma mudança registrada.</Text>:null}
  </View>
 </Editor>;
}
type ReportRow={id:string;name:string;active:boolean;congregation_name:string;position:string;since_date:string|null;years:number|null;months:number|null;days:number|null};
export function MinistryReport({congregations}:{congregations:Congregation[]}){
 const [date,setDate]=useState(today()),[branch,setBranch]=useState(''),[role,setRole]=useState(''),[rows,setRows]=useState<ReportRow[]>([]),[total,setTotal]=useState(0),[page,setPage]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function query(offset:number){const r=await client().rpc('ministry_report',{p_reference:date,p_congregation:branch||null,p_ministry:role||null,p_offset:offset,p_limit:25});if(r.error)throw r.error;return r.data as {total:number;rows:ReportRow[]};}
 async function load(next=0){setBusy(true);setError('');try{const data=await query(next*25);setRows(data.rows);setTotal(data.total);setPage(next);}catch(e){setError(orgError(e));}finally{setBusy(false);}}
 async function exportReport(){setBusy(true);setError('');try{const all:ReportRow[]=[];for(let offset=0;;offset+=25){const data=await query(offset);all.push(...data.rows);if(all.length>=data.total)break;}await shareCsv(csvRows([['Membro','Congregação','Função','Desde','Anos completos','Meses adicionais','Dias totais','Ativo','Data de referência'],...all.map(r=>[r.name,r.congregation_name,r.position,r.since_date||'Não informada',r.years,r.months,r.days,r.active?'Sim':'Não',date])]));}catch(e){setError(orgError(e));}finally{setBusy(false);}}
 return <Panel title="Tempo nas funções ministeriais"><Text style={ui.muted}>Consulte a função em uma data e os anos completos desde a mudança. Datas desconhecidas continuam indicadas como não informadas.</Text><View style={ui.row}><Field label="Referência (AAAA-MM-DD)" value={date} onChangeText={setDate}/><RecordChoice label="Congregação" value={branch} onChange={setBranch} kind="congregations"/><Choice label="Função" value={role} onChange={setRole} items={[{id:'',name:'Todas'},...Object.entries(ministries).map(([id,name])=>({id,name}))]}/></View><View style={ui.row}><Button title="Consultar" disabled={busy} onPress={()=>load()}/><Button title="Exportar relatório CSV" secondary disabled={busy} onPress={exportReport}/></View>{error?<Text accessibilityRole="alert" style={ui.error}>{error}</Text>:null}<Text style={ui.muted}>{total} registro(s)</Text><StripedRows>{rows.map(r=><View key={r.id} style={{gap:4,paddingVertical:10,borderTopWidth:1,borderColor:'#e8ebf1'}}><Text style={ui.text}>{r.name} · {r.position}{!r.active?' · Inativo':''}</Text><Text style={ui.muted}>{r.congregation_name} · {r.since_date?`Desde ${dateLabel(r.since_date)} · ${r.years} ano(s) e ${r.months} mês(es) · ${r.days} dias`:'Data da função não informada'}</Text></View>)}</StripedRows><View style={ui.row}><Button title="Anterior" secondary disabled={busy||!page} onPress={()=>load(page-1)}/><Button title="Próxima" secondary disabled={busy||(page+1)*25>=total} onPress={()=>load(page+1)}/></View></Panel>;
}
