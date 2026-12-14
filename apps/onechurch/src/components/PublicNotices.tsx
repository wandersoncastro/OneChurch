import {StripedRows} from './StripedRows';
import {usePage,useDebounced,fetchPage} from '../lib/pagination';
import {PageControls} from './Pagination';
import {MemberChoice} from './MemberChoice';
import React,{useEffect,useState} from 'react';
import {AppState,Text,View} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {client} from '../lib/supabase';
import {agendaError,eventDate,eventTime} from '../lib/agenda';
import {Button,Panel,ui} from './ui';
import {enablePush,disablePush,pushAvailable,syncPush} from '../lib/push';
type Notice={id:string;congregation_id:string;congregation_name:string;title:string;body:string;created_at:string};
const key='onechurch.followed-congregations.v1';
export function PublicNotices({congregations}:{congregations:{id:string;name:string}[]}){
  const [following,setFollowing]=useState<string[]>([]),[notices,setNotices]=useState<Notice[]>([]),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const list=usePage<Notice>('public_notices',{following},ready);
  useEffect(()=>{setNotices(list.rows);},[list.rows]);
  async function load(){list.refresh();}

  useEffect(()=>{let live=true;void AsyncStorage.getItem(key).then(v=>{if(live){try{const parsed=JSON.parse(v||'[]');if(Array.isArray(parsed))setFollowing(parsed.filter(x=>typeof x==='string'));}catch{}setReady(true);}});void load();const timer=setInterval(()=>{void load();},60000);return()=>{live=false;clearInterval(timer);};},[]);
  const branchPage=usePage<{id:string;name:string}>('public_congregations');
  const branches=branchPage.rows;
  useEffect(()=>{if(!ready)return;const refresh=()=>{void syncPush(following).catch(e=>setError(agendaError(e)));void load();};refresh();const listener=AppState.addEventListener('change',s=>{if(s==='active')refresh();});return()=>listener.remove();},[ready,following]);
  async function toggle(id:string){setBusy(true);setError('');try{const next=following.includes(id)?following.filter(v=>v!==id):[...following,id];await AsyncStorage.setItem(key,JSON.stringify(next));setFollowing(next);await syncPush(next);}catch(e){setError(agendaError(e));}finally{setBusy(false);}}
  async function push(enable:boolean){setBusy(true);setError('');try{if(enable)await enablePush(following);else await disablePush();setMessage(enable?'Notificações ativadas neste aparelho.':'Notificações neste aparelho desativadas.');}catch(e){setError(agendaError(e));}finally{setBusy(false);}}
  return <><Panel title="Congregações que você acompanha"><Text style={ui.muted}>Escolha as congregações para acompanhar novos compromissos, alterações e cancelamentos. Sua escolha fica salva neste aparelho.</Text><StripedRows>{branches.map(c=><View key={c.id} style={ui.row}><Text style={[ui.text,{flex:1}]}>{c.name}</Text><Button title={following.includes(c.id)?'Deixar de seguir':'Seguir'} secondary disabled={busy||!ready} onPress={()=>toggle(c.id)}/></View>)}</StripedRows><PageControls data={branchPage}/>{!branches.length?<Text style={ui.muted}>As congregações aparecerão quando a igreja publicar sua agenda.</Text>:null}{pushAvailable?<View style={ui.row}><Button title="Ativar notificações neste aparelho" disabled={busy||!following.length} onPress={()=>push(true)}/><Button title="Desativar notificações" secondary disabled={busy} onPress={()=>push(false)}/></View>:<Text style={ui.muted}>Os avisos estão disponíveis nesta tela. As notificações com o aplicativo fechado serão disponibilizadas em uma próxima atualização.</Text>}{message?<Text style={ui.text}>{message}</Text>:null}{error?<Text accessibilityRole="alert" style={ui.error}>{error}</Text>:null}</Panel><Text style={ui.h2}>Avisos das congregações seguidas</Text><StripedRows>{notices.filter(n=>following.includes(n.congregation_id)).map(n=><Panel key={n.id} title={n.title}><Text style={ui.text}>{n.body}</Text><Text style={ui.muted}>{eventDate(n.created_at)} · {eventTime(n.created_at)}</Text></Panel>)}</StripedRows>{!notices.some(n=>following.includes(n.congregation_id))?<Text style={ui.empty}>{following.length?'Nenhum aviso recente das congregações seguidas.':'Siga uma congregação para acompanhar os avisos.'}</Text>:null}<PageControls data={list}/></>;
}
