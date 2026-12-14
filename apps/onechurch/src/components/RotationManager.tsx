import {StripedRows} from './StripedRows';
import {usePage,fetchPage} from '../lib/pagination';
import {PageControls} from './Pagination';
import {MemberChoice} from './MemberChoice';
import {RecordChoice} from './RecordChoice';
import React,{useEffect,useState} from 'react';
import {Text,View} from 'react-native';
import type {Congregation,Member} from '../types';
import {client} from '../lib/supabase';
import {agendaError,eventDate,eventTime,type ChurchEvent} from '../lib/agenda';
import {Button,Choice,Editor,Field,Panel,ui} from './ui';

type Team={id:string;member_id:string;active:boolean;joined_at:string};
type Unavailable={id:string;member_id:string;starts_at:string;ends_at:string;reason:string;active:boolean};
export function RotationManager({members,congregations}:{members:Member[];congregations:Congregation[]}){
  const [open,setOpen]=useState(false),[branch,setBranch]=useState(congregations[0]?.id||''),[member,setMember]=useState(''),[team,setTeam]=useState<Team[]>([]),[unavailable,setUnavailable]=useState<Unavailable[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[editing,setEditing]=useState(false);
  const [start,setStart]=useState(''),[end,setEnd]=useState(''),[reason,setReason]=useState('');
  const eligible=members.filter(m=>m.active&&m.congregation_id===branch);
  const name=(id:string)=>members.find(m=>m.id===id)?.name||'Membro';
  const teamPage=usePage<Team & {member_name:string}>('team',{congregation:branch},open&&Boolean(branch));
  const unavailablePage=usePage<Unavailable & {member_name:string}>('unavailability',{congregation:branch},open&&Boolean(branch));
  useEffect(()=>{setTeam(teamPage.rows);},[teamPage.rows]);useEffect(()=>{setUnavailable(unavailablePage.rows);},[unavailablePage.rows]);
  async function load(){teamPage.refresh();unavailablePage.refresh();}
  async function mutate(action:()=>PromiseLike<{error:any}>){setBusy(true);setError('');try{const r=await action();if(r.error)throw r.error;await load();}catch(e){setError(agendaError(e));}finally{setBusy(false);}}
  async function saveAvailability(){setBusy(true);setError('');try{if(!member||![start,end].every(v=>/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(v)))throw Error('Escolha um membro e informe início e fim no formato AAAA-MM-DD HH:MM.');const {data,error}=await client().rpc('save_unavailability',{p_id:null,p_member_id:member,p_starts_at:start.replace(' ','T')+':00-03:00',p_ends_at:end.replace(' ','T')+':00-03:00',p_reason:reason,p_active:true});if(error)throw error;setEditing(false);setNotice(data.conflicts?`Atenção: ${data.conflicts} participação(ões) já escalada(s) nesse período. Revise e substitua essas pessoas na escala.`:'Indisponibilidade registrada.');await load();}catch(e){setError(agendaError(e));}finally{setBusy(false);}}
  return <Panel title="Rodízio de portaria"><Button title={open?'Fechar equipe e indisponibilidades':'Gerenciar equipe e indisponibilidades'} secondary onPress={()=>setOpen(!open)}/>{open?<>
    <Text style={ui.muted}>Primeiro quem nunca serviu; depois quem está há mais tempo sem servir. Em caso de empate, vale a data de entrada na equipe. Somente atuações registradas como realizadas contam para o rodízio.</Text>
    <RecordChoice label="Congregação da equipe" value={branch} onChange={setBranch} kind="congregations"/><MemberChoice label="Membro" value={member} onChange={setMember} congregation={branch}/>
    <View style={ui.row}><Button title="Incluir na equipe" disabled={busy||!member} onPress={()=>mutate(()=>client().rpc('set_porter_team',{p_congregation_id:branch,p_member_id:member,p_active:true}))}/><Button title="Registrar indisponibilidade" secondary disabled={busy||!member} onPress={()=>{setError('');setEditing(true);}}/></View>
    <StripedRows>{team.map(t=><View key={t.id} style={ui.row}><Text style={[ui.text,{flex:1}]}>{('member_name' in t?String(t.member_name):'Membro')} · {t.active?'Ativo':'Inativo'} · desde {eventDate(t.joined_at)}</Text><Button title={t.active?'Retirar da fila':'Reativar'} secondary disabled={busy} onPress={()=>mutate(()=>client().rpc('set_porter_team',{p_congregation_id:branch,p_member_id:t.member_id,p_active:!t.active}))}/></View>)}</StripedRows>
    <PageControls data={teamPage}/><Text style={ui.h2}>Indisponibilidades</Text><StripedRows>{unavailable.filter(u=>u.active&&new Date(u.ends_at)>new Date()).map(u=><View key={u.id} style={{gap:8}}><Text style={ui.text}>{('member_name' in u?String(u.member_name):'Membro')} · {eventDate(u.starts_at)} {eventTime(u.starts_at)} até {eventDate(u.ends_at)} {eventTime(u.ends_at)}</Text><Text style={ui.muted}>{u.reason}</Text><Button title="Cancelar indisponibilidade" secondary disabled={busy} onPress={()=>mutate(()=>client().rpc('save_unavailability',{p_id:u.id,p_member_id:u.member_id,p_starts_at:u.starts_at,p_ends_at:u.ends_at,p_reason:u.reason,p_active:false}))}/></View>)}</StripedRows>
    <PageControls data={unavailablePage}/>{notice?<Text accessibilityRole="alert" style={ui.text}>{notice}</Text>:null}{error&&!editing?<Text accessibilityRole="alert" style={ui.error}>{error}</Text>:null}
    {editing?<Editor title={`Indisponibilidade · ${name(member)}`} onClose={()=>setEditing(false)} onSave={saveAvailability} busy={busy} error={error}><Field label="Início (AAAA-MM-DD HH:MM)" value={start} onChangeText={setStart} placeholder="2026-12-10 18:00"/><Field label="Fim (AAAA-MM-DD HH:MM)" value={end} onChangeText={setEnd} placeholder="2026-12-10 22:00"/><Field label="Motivo interno" value={reason} onChangeText={setReason} maxLength={500}/><Text style={ui.muted}>Horários de Brasília. Participações já existentes serão sinalizadas para revisão.</Text></Editor>:null}
  </>:null}</Panel>;
}
type Candidate={member_id:string;name:string;last_service_at:string|null;reason:string|null};
type Suggestion={candidates:Candidate[];excluded:Candidate[];vacancies:number};
export function PorterSuggestion({event,onSaved}:{event:ChurchEvent;onSaved:()=>Promise<void>}){
  const [suggestion,setSuggestion]=useState<Suggestion|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  async function run(fill=false){setBusy(true);setError('');try{const {data,error}=await client().rpc(fill?'fill_event_porters':'suggest_event_porters',{p_event_id:event.id});if(error)throw error;if(fill){setNotice(`${data.added} pessoa(s) adicionada(s). ${data.vacancies} vaga(s) restante(s).`);setSuggestion(null);await onSaved();}else setSuggestion(data);}catch(e){setError(agendaError(e));}finally{setBusy(false);}}
  return <View style={{gap:10}}><Button title="Consultar sugestão do rodízio" secondary disabled={busy||event.status==='cancelled'||new Date(event.starts_at)<=new Date()} onPress={()=>run()}/>{suggestion?<><Text style={ui.h2}>Sugestão para as vagas de portaria</Text>{suggestion.candidates.map((c,i)=><Text key={c.member_id} style={ui.text}>{i+1}. {c.name} · {c.last_service_at?`última atuação: ${eventDate(c.last_service_at)}`:'nunca serviu'}</Text>)}<Text style={ui.muted}>{suggestion.vacancies} vaga(s) sem candidato disponível. Participações existentes serão preservadas.</Text>{suggestion.excluded.map(c=><Text key={c.member_id} style={ui.muted}>{c.name}: {c.reason}</Text>)}<Button title="Preencher vagas automaticamente" disabled={busy||!suggestion.candidates.length} onPress={()=>run(true)}/></>:null}{notice?<Text style={ui.text}>{notice}</Text>:null}{error?<Text accessibilityRole="alert" style={ui.error}>{error}</Text>:null}</View>;
}
