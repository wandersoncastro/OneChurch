import React,{useEffect,useState} from 'react';
import {Text,View} from 'react-native';
import {fetchPage,useDebounced,usePage} from '../lib/pagination';
import {Button,Field,ui} from './ui';
import {PageControls} from './Pagination';
export function RecordChoice<T extends {id:string;name?:string;title?:string}>({kind,label,value,onChange,filter={},disabled=false}:{kind:string;label:string;value:string;onChange:(id:string,row?:T)=>void;filter?:Record<string,unknown>;disabled?:boolean}){
 const filterKey=JSON.stringify(filter);
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[selected,setSelected]=useState<T|null>(null),term=useDebounced(search),data=usePage<T>(kind,{...filter,search:term},open&&!disabled);
 useEffect(()=>{let live=true;if(!value){setSelected(null);return;}void fetchPage<T>(kind,{...JSON.parse(filterKey),id:value},0,1).then(r=>{if(live)setSelected(r.rows[0]||null);}).catch(()=>{});return()=>{live=false;};},[kind,value,filterKey]);
 return <View style={{gap:8,marginBottom:16}}><Text style={ui.label}>{label}</Text><Text style={ui.text}>{selected?.id===value?selected.name||selected.title:value?'Selecionado':'Selecione'}</Text><View style={ui.row}><Button title={open?'Fechar busca':'Buscar / selecionar'} secondary disabled={disabled} onPress={()=>setOpen(!open)}/>{value?<Button title="Limpar seleção" secondary disabled={disabled} onPress={()=>onChange('')}/>:null}</View>{open&&!disabled?<><Field label="Buscar" value={search} onChangeText={setSearch}/>{data.rows.map(p=><Button key={p.id} title={p.name||p.title||p.id} secondary onPress={()=>{setSelected(p);onChange(p.id,p);setOpen(false);}}/>)}<PageControls data={data}/></>:null}</View>;
}
