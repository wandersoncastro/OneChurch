import React,{useEffect,useState} from 'react';
import {Text,View} from 'react-native';
import {fetchPage,useDebounced,usePage} from '../lib/pagination';
import type {OrgPerson} from '../lib/organization';
import {Button,Choice,Field,ui} from './ui';
import {PageControls} from './Pagination';
export function MemberChoice({label='Membro',value,onChange,congregation='',active=true,disabled=false}:{label?:string;value:string;onChange:(id:string,person?:OrgPerson)=>void;congregation?:string;active?:boolean;disabled?:boolean}){
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[selected,setSelected]=useState<OrgPerson|null>(null),term=useDebounced(search),data=usePage<OrgPerson>('member_options',{congregation,search:term,...(active?{active:true}:{})},open&&!disabled);
 useEffect(()=>{let live=true;if(!value){setSelected(null);return;}void fetchPage<OrgPerson>('member_options',{ids:[value]},0,1).then(r=>{if(live)setSelected(r.rows[0]||null);}).catch(()=>{});return()=>{live=false;};},[value]);
 return <View style={{gap:8,marginBottom:16}}><Text style={ui.label}>{label}</Text><Text style={ui.text}>{selected?.id===value?selected.name:value?'Membro selecionado':'Selecione'}</Text><View style={ui.row}><Button title={open?'Fechar busca':'Buscar membro'} secondary disabled={disabled} onPress={()=>setOpen(!open)}/>{value?<Button title="Limpar seleção" secondary disabled={disabled} onPress={()=>onChange('')}/>:null}</View>{open&&!disabled?<><Field label="Buscar por nome" value={search} onChangeText={setSearch}/>{data.rows.map(p=><Button key={p.id} title={p.name} secondary onPress={()=>{setSelected(p);onChange(p.id,p);setOpen(false);}}/>)}<PageControls data={data}/></>:null}</View>;
}
