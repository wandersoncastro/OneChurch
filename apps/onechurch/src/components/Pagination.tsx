import React from 'react';
import {ActivityIndicator,Text,View} from 'react-native';
import {PAGE_SIZE} from '../lib/pagination';
import {Button,colors,ui} from './ui';
export function Pagination({page,total,onPage,loading=false,error='',size=PAGE_SIZE}:{page:number;total:number;onPage:(page:number)=>void;loading?:boolean;error?:string;size?:number}){
 return <View style={{gap:10,marginVertical:12}}>{error?<Text accessibilityRole="alert" style={ui.error}>{error}</Text>:null}<View style={ui.row}>{loading?<ActivityIndicator color={colors.orange}/>:null}<Button title="Anterior" secondary disabled={loading||page===0} onPress={()=>onPage(page-1)}/><Text accessibilityLiveRegion="polite" style={ui.muted}>{total?`${page*size+1}–${Math.min((page+1)*size,total)} de ${total} · Página ${page+1}`:loading?'Carregando…':'Nenhum registro'}</Text><Button title="Próxima" secondary disabled={loading||(page+1)*size>=total} onPress={()=>onPage(page+1)}/></View></View>;
}
export function PageControls({data}:{data:{page:number;total:number;loading:boolean;error:string;setPage:(p:number)=>void}}){return <Pagination page={data.page} total={data.total} onPage={data.setPage} loading={data.loading} error={data.error}/>;}
