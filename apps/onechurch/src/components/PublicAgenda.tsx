import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,AppState,Image,RefreshControl,ScrollView,Text,View,useWindowDimensions} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {client,configured} from '../lib/supabase';
import {agendaError,eventDate,eventTime,type PublicEvent} from '../lib/agenda';
import {Button,Choice,colors,Panel,ui} from './ui';
import {PublicNotices} from './PublicNotices';
import {listenForPush} from '../lib/push';

export function PublicAgenda({onEnter}:{onEnter:()=>void}){
  const {width}=useWindowDimensions();
  const [events,setEvents]=useState<PublicEvent[]>([]),[tab,setTab]=useState<'home'|'agenda'|'congregations'|'notices'>('home'),[branch,setBranch]=useState(''),[loading,setLoading]=useState(false),[error,setError]=useState('');
  useEffect(()=>listenForPush(id=>{setBranch(id);setTab('agenda');}),[]);
  const refresh=useCallback(async()=>{if(!configured)return;setLoading(true);setError('');try{
    const rows:PublicEvent[]=[];let offset=0;
    while(true){const {data,error}=await client().from('public_agenda_entries').select('id,congregation_id,congregation_name,title,description,location,starts_at,ends_at,status,leader_name,department_name').gte('ends_at',new Date().toISOString()).order('starts_at').order('id').range(offset,offset+999);if(error)throw error;rows.push(...data as PublicEvent[]);if(data.length<1000)break;offset+=1000;}
    setEvents(rows);
  }catch(e){setEvents([]);setError(agendaError(e));}finally{setLoading(false);}},[]);
  useEffect(()=>{void refresh();const timer=setInterval(()=>{void refresh();},60000);const listener=AppState.addEventListener('change',state=>{if(state==='active')void refresh();});return()=>{clearInterval(timer);listener.remove();};},[refresh]);
  const congregations=[...new Map(events.map(e=>[e.congregation_id,{id:e.congregation_id,name:e.congregation_name}])).values()];
  const visible=events.filter(e=>!branch||e.congregation_id===branch);
  const shown=tab==='home'?visible.filter(e=>e.status!=='cancelled').slice(0,3):visible;
  return <SafeAreaView style={{flex:1,backgroundColor:colors.background}}>
    <View style={[ui.row,{padding:16,backgroundColor:'#fff',borderBottomWidth:1,borderColor:colors.border,justifyContent:'space-between'}]}><Image source={require('../../assets/onechurch-brand.png')} accessibilityLabel="OneChurch" resizeMode="contain" style={{width:width<400?180:240,height:64}}/><Button title="Entrar / Gestão" secondary onPress={onEnter}/></View>
    <ScrollView refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh}/>} contentContainerStyle={{padding:width>760?38:16,gap:16,width:'100%',maxWidth:1100,alignSelf:'center',paddingBottom:40}}>
      <View style={ui.row}><Button title="Início" secondary={tab!=='home'} onPress={()=>setTab('home')}/><Button title="Agenda" secondary={tab!=='agenda'} onPress={()=>setTab('agenda')}/><Button title="Congregações" secondary={tab!=='congregations'} onPress={()=>setTab('congregations')}/><Button title="Avisos" secondary={tab!=='notices'} onPress={()=>setTab('notices')}/></View>
      <View style={{gap:10,paddingVertical:18}}><Text style={{fontSize:12,fontWeight:'700',letterSpacing:2,color:colors.orange}}>UMA IGREJA CONECTADA</Text><Text accessibilityRole="header" style={[ui.title,{fontSize:width>760?38:29}]}>{tab==='home'?'Bem-vindo à sua igreja':tab==='agenda'?'Agenda de cultos e eventos':tab==='notices'?'Avisos da igreja':'Nossas congregações'}</Text><Text style={ui.muted}>Acompanhe os compromissos publicados pela igreja. A consulta é aberta, sem precisar entrar na sua conta.</Text></View>
      {congregations.length>1&&tab!=='congregations'?<Choice label="Congregação" value={branch} onChange={setBranch} items={[{id:'',name:'Todas as congregações'},...congregations]}/>:null}
      {!configured?<Text style={ui.muted}>A agenda ficará disponível quando o ambiente da igreja estiver configurado.</Text>:null}
      {error?<View style={{gap:10}}><Text accessibilityRole="alert" style={ui.error}>{error}</Text><Button title="Tentar novamente" secondary onPress={refresh}/></View>:null}
      {loading&&!events.length?<ActivityIndicator color={colors.orange}/>:null}
      {tab==='notices'?<PublicNotices congregations={congregations}/>:tab==='congregations'?<>{congregations.map(c=><Panel key={c.id} title={c.name}><Text style={ui.muted}>Veja os locais e horários nos compromissos desta congregação.</Text><Button title="Ver agenda" secondary onPress={()=>{setBranch(c.id);setTab('agenda');}}/></Panel>)}{!loading&&!congregations.length?<Text style={ui.empty}>As congregações aparecerão aqui quando houver compromissos publicados.</Text>:null}</>:<>
        <Text style={ui.h2}>{tab==='home'?'Próximos encontros':'Compromissos publicados'}</Text>
        {shown.map(e=><Panel key={e.id} title={e.title}><Text style={{fontSize:16,fontWeight:'700',color:e.status==='cancelled'?colors.red:colors.orange}}>{e.status==='cancelled'?'CANCELADO · ':''}{eventDate(e.starts_at)} · {eventTime(e.starts_at)} às {eventTime(e.ends_at)}</Text><Text style={ui.text}>{e.congregation_name}</Text>{e.department_name?<Text style={ui.muted}>Departamento: {e.department_name}</Text>:null}{e.location?<Text style={ui.muted}>Local: {e.location}</Text>:null}{e.description?<Text style={ui.text}>{e.description}</Text>:null}{e.leader_name?<Text style={ui.muted}>Dirigente: {e.leader_name}</Text>:null}</Panel>)}
        {!loading&&!shown.length&&!error?<Text style={ui.empty}>Nenhum compromisso publicado para os próximos dias. Volte em breve para acompanhar a agenda.</Text>:null}
        {tab==='home'&&shown.length?<Button title="Ver agenda completa" secondary onPress={()=>setTab('agenda')}/>:null}
      </>}
      <Text style={[ui.muted,{fontSize:12,textAlign:'center'}]}>Horários de Brasília · OneChurch</Text>
    </ScrollView>
  </SafeAreaView>;
}
