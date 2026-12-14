import {StripedRows} from './StripedRows';
import {RecordChoice} from './RecordChoice';
import {usePage,useDebounced,fetchPage} from '../lib/pagination';
import {PageControls} from './Pagination';
import {MemberChoice} from './MemberChoice';
import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Text,View} from 'react-native';
import type {Congregation,Member} from '../types';
import {client} from '../lib/supabase';
import {today} from '../lib/finance';
import {agendaError,assignmentRoles,assignmentStatuses,eventDate,eventLocalDate,eventTime,type ChurchEvent,type Assignment,type AssignmentHistory} from '../lib/agenda';
import {Button,Choice,colors,Editor,Field,Panel,ui} from './ui';
import type {Department} from '../lib/organization';
import {RotationManager,PorterSuggestion} from './RotationManager';

export function AgendaManager({members,congregations,initialDepartment='',onMinutes}:{onMinutes?:(event:ChurchEvent)=>void;members:Member[];congregations:Congregation[];initialDepartment?:string}){
  const [month,setMonth]=useState(today().slice(0,7)),[period,setPeriod]=useState(month),[events,setEvents]=useState<ChurchEvent[]>([]),[assignments,setAssignments]=useState<Assignment[]>([]),[history,setHistory]=useState<AssignmentHistory[]>([]),[expanded,setExpanded]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [editor,setEditor]=useState<{kind:'event';event?:ChurchEvent}|{kind:'assignment';event:ChurchEvent;assignment?:Assignment}|null>(null);
  const [departments,setDepartments]=useState<Department[]>([]),[departmentFilter,setDepartmentFilter]=useState(initialDepartment);
  useEffect(()=>{setDepartmentFilter(initialDepartment);},[initialDepartment]);
  const eventFilter=(()=>{const [y=2026,m=1]=period.split('-').map(Number);return {from:period+'-01T00:00:00-03:00',to:(m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`)+'-01T00:00:00-03:00',department:departmentFilter};})();
  const eventPage=usePage<ChurchEvent & {porters_current:number;pending_count:number}>('events',eventFilter);
  const assignmentPage=usePage<Assignment & {member_name:string;planned_name:string}>('assignments',{event:expanded},Boolean(expanded));
  const historyPage=usePage<AssignmentHistory & {member_name:string;previous_name:string}>('assignment_history',{event:expanded},Boolean(expanded));
  useEffect(()=>{setEvents(eventPage.rows);},[eventPage.rows]);
  useEffect(()=>{setAssignments(assignmentPage.rows);},[assignmentPage.rows]);
  useEffect(()=>{setHistory(historyPage.rows);},[historyPage.rows]);
  useEffect(()=>{void fetchPage<Department>('departments',{},0,50).then(r=>setDepartments(r.rows)).catch(e=>setError(agendaError(e)));},[]);
  const name=(id:string|null)=>members.find(m=>m.id===id)?.name||'—';
  async function load(){eventPage.refresh();assignmentPage.refresh();historyPage.refresh();}

  async function publication(event:ChurchEvent,published:boolean,cancelled:boolean){setBusy(true);setError('');try{const {error}=await client().rpc('set_event_publication',{p_id:event.id,p_published:published,p_cancelled:cancelled});if(error)throw error;await load();setNotice('Agenda atualizada.');}catch(e){setError(agendaError(e));}finally{setBusy(false);}}
  async function saved(){setEditor(null);setNotice('Salvo com sucesso.');await load();}
  return <>
    <RotationManager members={members} congregations={congregations}/>
    <View style={[ui.row,{marginBottom:16}]}><Field label="Mês da agenda (AAAA-MM)" value={month} onChangeText={setMonth} maxLength={7}/><Button title="Consultar mês" secondary onPress={()=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(month))setPeriod(month);else setError('Informe um mês válido: AAAA-MM.');}}/><Button title="+ Novo culto / evento" disabled={busy||!congregations.length} onPress={()=>setEditor({kind:'event'})}/></View>
    <Text style={[ui.muted,{marginBottom:18}]}>Monte a escala e publique os compromissos que deseja mostrar no site e no aplicativo. Horários de Brasília.</Text>
    {error?<Text accessibilityRole="alert" style={[ui.error,{marginBottom:16}]}>{error}</Text>:null}{notice?<Text style={[ui.muted,{marginBottom:16}]}>{notice}</Text>:null}{busy?<ActivityIndicator color={colors.orange}/>:null}
    {!busy&&!events.length?<Panel title="Agenda do mês"><Text style={ui.empty}>Nenhum compromisso cadastrado neste mês.</Text></Panel>:null}
    <Choice label="Departamento da agenda" value={departmentFilter} onChange={setDepartmentFilter} items={[{id:'',name:'Todos os departamentos e cultos gerais'},...departments]}/>
    <StripedRows>{events.filter(e=>!departmentFilter||e.department_id===departmentFilter||departments.find(d=>d.id===e.department_id)?.parent_id===departmentFilter).map(e=>{const list=assignments.filter(a=>a.event_id===e.id),porters=list.filter(a=>a.role==='portaria'&&a.status!=='absent');return <Panel key={e.id} title={e.title}>
      <Text style={[ui.text,{fontWeight:'700'}]}>{eventDate(e.starts_at)} · {eventTime(e.starts_at)} às {eventTime(e.ends_at)}</Text><Text style={ui.muted}>{congregations.find(c=>c.id===e.congregation_id)?.name} · {e.is_published?'Publicado':'Rascunho'}{e.status==='cancelled'?' · CANCELADO':''}{e.series_id?' · Série semanal':''}</Text>{e.location?<Text style={ui.muted}>{e.location}</Text>:null}{e.department_id?<Text style={ui.muted}>Departamento: {departments.find(d=>d.id===e.department_id)?.name}</Text>:null}
      <Text style={ui.muted}>Portaria: {('porters_current' in e?Number(e.porters_current):0)}/{e.porters_needed} · {Math.max(0,e.porters_needed-('porters_current' in e?Number(e.porters_current):0))} vaga(s) · {('pending_count' in e?Number(e.pending_count):0)} confirmação(ões) pendente(s)</Text>
      <View style={ui.row}>{onMinutes?<Button title="Ata do culto" secondary onPress={()=>onMinutes(e)}/>:null}<Button title="Editar ocorrência" secondary disabled={busy} onPress={()=>setEditor({kind:'event',event:e})}/><Button title={expanded===e.id?'Fechar escala':'Montar escala'} secondary onPress={()=>setExpanded(expanded===e.id?'':e.id)}/><Button title={e.is_published?'Despublicar':'Publicar'} disabled={busy} onPress={()=>publication(e,!e.is_published,e.status==='cancelled')}/><Button title={e.status==='cancelled'?'Reativar':'Cancelar compromisso'} secondary disabled={busy} onPress={()=>publication(e,e.is_published,e.status!=='cancelled')}/></View>
      {expanded===e.id?<View style={{gap:14,marginTop:12,borderTopWidth:1,borderColor:colors.border,paddingTop:18}}>
        <Text style={ui.h2}>Equipe e participações</Text>{!list.length?<Text style={ui.muted}>Ainda não há pessoas escaladas.</Text>:null}
        <PorterSuggestion event={e} onSaved={load}/>
        <StripedRows>{list.map(a=><View key={a.id} style={{padding:14,borderWidth:1,borderColor:colors.border,borderRadius:9,gap:6}}><Text style={ui.text}>{assignmentRoles[a.role]} · {('member_name' in a?String(a.member_name):'—')}</Text><Text style={ui.muted}>{assignmentStatuses[a.status]} · Previsto originalmente: {('planned_name' in a?String(a.planned_name):'—')}</Text><Button title="Confirmar / registrar atuação" secondary disabled={busy||e.status==='cancelled'} onPress={()=>setEditor({kind:'assignment',event:e,assignment:a})}/></View>)}</StripedRows>
        <PageControls data={assignmentPage}/><PageControls data={historyPage}/><Button title="+ Adicionar pessoa à escala" secondary disabled={busy||e.status==='cancelled'} onPress={()=>setEditor({kind:'assignment',event:e})}/>
        {history.length?<><Text style={ui.h2}>Histórico recente da escala</Text><StripedRows>{history.map(h=><Text key={h.id} style={[ui.muted,{fontSize:12}]}>{eventDate(h.changed_at)} {eventTime(h.changed_at)} · {('member_name' in h?String(h.member_name):'—')} · {assignmentStatuses[h.status as keyof typeof assignmentStatuses]||h.status}{h.previous_member_id&&h.previous_member_id!==h.member_id?` (antes: ${('previous_name' in h?String(h.previous_name):'—')})`:''} · {h.reason||'Atualização da situação'}</Text>)}</StripedRows></>:null}
      </View>:null}
    </Panel>;})}</StripedRows>
    <PageControls data={eventPage}/>
    {editor?.kind==='event'?<EventEditor event={editor.event} congregations={congregations} departments={departments} initialDepartment={departmentFilter} onClose={()=>setEditor(null)} onSaved={saved}/>:null}
    {editor?.kind==='assignment'?<AssignmentEditor event={editor.event} assignment={editor.assignment} members={members} onClose={()=>setEditor(null)} onSaved={saved}/>:null}
  </>;
}

function EventEditor({event,congregations,departments,initialDepartment,onClose,onSaved}:{event?:ChurchEvent;congregations:Congregation[];departments:Department[];initialDepartment:string;onClose:()=>void;onSaved:()=>Promise<void>}){
  const [values,setValues]=useState(()=>({department_id:event?.department_id||initialDepartment||'',congregation_id:event?.congregation_id||departments.find(d=>d.id===initialDepartment)?.congregation_id||congregations[0]?.id||'',title:event?.title||'',public_description:event?.public_description||'',internal_notes:event?.internal_notes||'',location:event?.location||congregations[0]?.address||'',date:event?eventLocalDate(event.starts_at):today(),start_time:event?eventTime(event.starts_at):'18:30',end_time:event?eventTime(event.ends_at):'20:30',weeks:'1',porters_needed:String(event?.porters_needed??2),show_leader:event?.show_leader?'1':'0'}));
  const [busy,setBusy]=useState(false),[error,setError]=useState('');const set=(key:keyof typeof values,value:string)=>setValues(previous=>({...previous,[key]:value}));
  async function submit(){setBusy(true);setError('');try{if(!values.title.trim()||!values.congregation_id||!/^\d{4}-\d{2}-\d{2}$/.test(values.date)||![values.start_time,values.end_time].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t)))throw Error('Informe título, congregação, data e horários válidos.');const {error}=await client().rpc('save_church_event',{p_id:event?.id||null,p_data:{...values,weeks:Number(values.weeks),porters_needed:Number(values.porters_needed),show_leader:values.show_leader==='1'}});if(error)throw error;await onSaved();}catch(e){setError(agendaError(e));}finally{setBusy(false);}}
  return <Editor title={event?'Editar esta ocorrência':'Novo culto / evento'} onClose={onClose} onSave={submit} busy={busy} error={error}>
    <Field label="Título *" value={values.title} onChangeText={v=>set('title',v)} maxLength={200}/><RecordChoice label="Congregação *" value={values.congregation_id} disabled={Boolean(event)} onChange={v=>{set('congregation_id',v);if(departments.find(d=>d.id===values.department_id)?.congregation_id&&departments.find(d=>d.id===values.department_id)?.congregation_id!==v)set('department_id','');set('location',congregations.find(c=>c.id===v)?.address||'');}} kind="congregations"/>
    <Choice label="Departamento organizador" value={values.department_id} onChange={v=>set('department_id',v)} items={[{id:'',name:'Culto / evento geral'},...departments.filter(d=>(d.active||d.id===event?.department_id)&&(!d.congregation_id||d.congregation_id===values.congregation_id))]}/>
    <Field label="Data (AAAA-MM-DD) *" value={values.date} onChangeText={v=>set('date',v)} maxLength={10}/><Field label="Início (HH:MM) *" value={values.start_time} onChangeText={v=>set('start_time',v)} maxLength={5}/><Field label="Fim (HH:MM) *" value={values.end_time} onChangeText={v=>set('end_time',v)} maxLength={5}/>
    {!event?<Choice label="Repetição semanal" value={values.weeks} onChange={v=>set('weeks',v)} items={Array.from({length:12},(_,i)=>({id:String(i+1),name:i?`${i+1} ocorrências semanais`:'Somente esta data'}))}/>:<Text style={ui.muted}>A alteração vale apenas para esta ocorrência; as outras datas da série permanecem como foram cadastradas.</Text>}
    <Field label="Local público" value={values.location} onChangeText={v=>set('location',v)} maxLength={300}/><Choice label="Porteiros necessários" value={values.porters_needed} onChange={v=>set('porters_needed',v)} items={Array.from({length:21},(_,i)=>({id:String(i),name:String(i)}))}/><Choice label="Exibir o nome do dirigente na agenda pública?" value={values.show_leader} onChange={v=>set('show_leader',v)} items={[{id:'0',name:'Não'},{id:'1',name:'Sim' }]}/>
    <Field label="Descrição pública" multiline value={values.public_description} onChangeText={v=>set('public_description',v)} maxLength={3000}/><Field label="Observações internas" multiline value={values.internal_notes} onChangeText={v=>set('internal_notes',v)} maxLength={3000}/><Text style={ui.muted}>As observações internas e a escala de portaria ficam na gestão. Se este compromisso já estiver publicado, suas informações públicas serão atualizadas ao salvar.</Text>
  </Editor>;
}
function AssignmentEditor({event,assignment,members,onClose,onSaved}:{event:ChurchEvent;assignment?:Assignment;members:Member[];onClose:()=>void;onSaved:()=>Promise<void>}){
  const available=members.filter(m=>m.active&&m.congregation_id===event.congregation_id);
  const [member,setMember]=useState(assignment?.actual_member_id||assignment?.planned_member_id||available[0]?.id||''),[role,setRole]=useState(assignment?.role||'dirigente'),[status,setStatus]=useState(assignment?.status||'pending'),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function submit(){setBusy(true);setError('');try{if(!member)throw Error('Selecione um membro ativo da congregação.');const {error}=assignment?await client().rpc('update_event_assignment',{p_id:assignment.id,p_status:status,p_actual_member_id:member,p_reason:reason}):await client().rpc('assign_event_member',{p_event_id:event.id,p_role:role,p_member_id:member});if(error)throw error;await onSaved();}catch(e){setError(agendaError(e));}finally{setBusy(false);}}
  return <Editor title={assignment?'Registrar participação':'Adicionar à escala'} onClose={onClose} onSave={submit} busy={busy} error={error}>
    <Text style={ui.text}>{event.title} · {eventDate(event.starts_at)} às {eventTime(event.starts_at)}</Text><Choice label="Função" value={role} disabled={Boolean(assignment)} onChange={v=>setRole(v as Assignment['role'])} items={Object.entries(assignmentRoles).map(([id,name])=>({id,name}))}/><MemberChoice label={assignment?'Responsável / quem efetivamente atuou':'Membro *'} value={member} onChange={setMember} congregation={event.congregation_id}/>
    {assignment?<><Text style={ui.muted}>Previsto originalmente: {('planned_name' in assignment?String(assignment.planned_name):'—')}</Text><Choice label="Situação" value={status} onChange={v=>setStatus(v as Assignment['status'])} items={Object.entries(assignmentStatuses).map(([id,name])=>({id,name}))}/><Field label="Motivo da substituição ou falta" value={reason} onChangeText={setReason} multiline maxLength={500}/></>:null}
    <Text style={ui.muted}>Conflitos de horário e vínculo com a congregação são verificados ao salvar. A escala original é mantida no histórico.</Text>
  </Editor>;
}
