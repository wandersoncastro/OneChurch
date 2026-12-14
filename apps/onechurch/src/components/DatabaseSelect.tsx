import React,{useEffect,useId,useRef,useState} from 'react';
import {ActivityIndicator,Platform,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import {fetchPage,useDebounced,usePage} from '../lib/pagination';
import {colors,ui} from './ui';
import {PageControls} from './Pagination';
export type SelectRecord={id:string;name?:string;title?:string;starts_at?:string;date?:string};
export function DatabaseSelect<T extends SelectRecord>({kind,label,value,onChange,filter={},lookupFilter,disabled=false}:{kind:string;label:string;value:string;onChange:(id:string,row?:T)=>void;filter?:Record<string,unknown>;lookupFilter?:Record<string,unknown>;disabled?:boolean}){
 const id=useId().replace(/:/g,''),input=useRef<React.ElementRef<typeof TextInput>>(null),blurTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const [open,setOpen]=useState(false),[search,setSearch]=useState(''),[selected,setSelected]=useState<T|null>(null),[lookupError,setLookupError]=useState(''),[highlight,setHighlight]=useState(-1);
 const term=useDebounced(search),scope=JSON.stringify(filter),lookup=JSON.stringify(lookupFilter??filter),data=usePage<T>(kind,{...filter,search:term},open&&!disabled);
 const pending=search!==term||data.loading,rows=pending?[]:data.rows;
 const name=(row:T)=>{const title=row.name||row.title||row.id,raw=row.starts_at||row.date;if(!raw)return title;const date=new Date(raw.length===10?raw+'T12:00:00Z':raw);return Number.isNaN(date.getTime())?title:title+' · '+date.toLocaleDateString('pt-BR',{timeZone:'America/Sao_Paulo'});};
 useEffect(()=>{let live=true;const controller=new AbortController();setLookupError('');if(!value){setSelected(null);return;}void fetchPage<T>(kind,{...JSON.parse(lookup),id:value},0,1,controller.signal).then(r=>{if(live){setSelected(r.rows[0]||null);if(!r.rows.length)setLookupError('A seleção não está disponível na sua abrangência.');}}).catch(()=>{if(live)setLookupError('Não foi possível carregar a seleção. Abra a lista para tentar novamente.');});return()=>{live=false;controller.abort();};},[kind,value,lookup]);
 useEffect(()=>{setHighlight(-1);},[term,data.page,scope]);
 useEffect(()=>()=>{if(blurTimer.current)clearTimeout(blurTimer.current);},[]);
 useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
 function cancelBlur(){if(blurTimer.current)clearTimeout(blurTimer.current);}
 function close(){cancelBlur();setOpen(false);setSearch('');setHighlight(-1);input.current?.blur();}
 function choose(row:T){setSelected(row);setLookupError('');onChange(row.id,row);close();}
 function focus(){cancelBlur();if(!open)setSearch('');setOpen(true);}
 function clear(){setSelected(null);setLookupError('');onChange('');setSearch('');setHighlight(-1);setOpen(true);input.current?.focus();}
 const options=<ScrollView nativeID={Platform.OS==='web'?undefined:id+'-options'} style={{maxHeight:240}} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
    {rows.map((row,index)=><Pressable key={row.id} nativeID={id+'-'+row.id} {...(Platform.OS==='web'?{role:'option' as const,'aria-selected':row.id===value}:{accessibilityRole:'button' as const})} accessibilityLabel={name(row)} accessibilityState={{selected:row.id===value}} onPress={()=>choose(row)} style={{minHeight:46,paddingHorizontal:13,paddingVertical:12,flexDirection:'row',gap:10,alignItems:'center',backgroundColor:highlight===index?'#fce5d5':row.id===value?'#fff1e5':index%2?'#f3f6fb':'#fff',borderBottomWidth:1,borderBottomColor:'#edf0f5'}}><Text style={[ui.text,{flex:1,fontSize:15,fontWeight:row.id===value?'700':'400'}]}>{name(row)}</Text>{row.id===value?<Text style={{color:colors.orange}}>✓</Text>:null}</Pressable>)}
   </ScrollView>;
 const webInput=Platform.OS==='web'?{'aria-autocomplete':'list' as const,'aria-expanded':open,'aria-controls':open?id+'-options':undefined,'aria-activedescendant':highlight>=0&&rows[highlight]?id+'-'+rows[highlight]!.id:undefined}:{};
 return <View style={{marginBottom:16,minWidth:0,gap:6}}>
  <Text nativeID={id+'-label'} style={ui.label}>{label}</Text>
  <View style={[ui.field,{flexDirection:'row',paddingVertical:0,paddingRight:0,alignItems:'center',minWidth:0},open&&{borderColor:colors.orange},disabled&&{backgroundColor:'#f3f4f6'}]}>
   <TextInput ref={input} nativeID={id} accessibilityLabel={label} accessibilityRole={Platform.OS==='web'?'combobox':undefined} accessibilityState={{expanded:open,disabled}} {...webInput} editable={!disabled} value={open?search:selected?.id===value?name(selected):''} placeholder={value?'Carregando seleção…':'Selecione ou digite para buscar…'} placeholderTextColor="#8590a1" autoCorrect={false} autoCapitalize="none" onFocus={focus} onChangeText={text=>{cancelBlur();setSearch(text);setOpen(true);setHighlight(-1);}} onBlur={()=>{blurTimer.current=setTimeout(()=>{setOpen(false);setSearch('');setHighlight(-1);},180);}} onKeyPress={event=>{const key=event.nativeEvent.key;if(key==='Escape'){event.preventDefault();event.stopPropagation();close();}else if(key==='ArrowDown'||key==='ArrowUp'){event.preventDefault();setOpen(true);setHighlight(current=>Math.max(0,Math.min(rows.length-1,current+(key==='ArrowDown'?1:-1))));}else if(key==='Enter'&&open&&highlight>=0&&rows[highlight]){event.preventDefault();event.stopPropagation();choose(rows[highlight]!);}}} style={{flex:1,minWidth:0,minHeight:46,paddingVertical:11,fontSize:16,color:colors.text,...(Platform.OS==='web'?{outlineWidth:0}:{})}}/>
   {value&&!disabled?<Pressable accessibilityRole="button" accessibilityLabel={'Limpar '+label} onPress={clear} style={{minWidth:40,minHeight:46,justifyContent:'center',alignItems:'center'}}><Text style={{fontSize:21,color:colors.muted}}>×</Text></Pressable>:null}
   <Pressable accessibilityRole="button" accessibilityLabel={(open?'Fechar opções de ':'Abrir opções de ')+label} disabled={disabled} onPress={()=>{if(open)close();else{focus();input.current?.focus();}}} style={{minWidth:40,minHeight:46,justifyContent:'center',alignItems:'center'}}><Text style={{fontSize:16,color:colors.muted}}>{open?'▴':'▾'}</Text></Pressable>
  </View>
  {open&&!disabled?<View style={{borderWidth:1,borderColor:colors.border,borderRadius:9,overflow:'hidden',backgroundColor:'#fff'}}>
   {pending?<View style={{padding:16,flexDirection:'row',gap:10}}><ActivityIndicator color={colors.orange}/><Text style={ui.muted}>Buscando…</Text></View>:null}
   {Platform.OS==='web'?React.createElement('div',{id:id+'-options',role:'listbox','aria-label':'Opções de '+label},options):options}
   {!pending&&!rows.length&&!data.error?<Text style={[ui.muted,{padding:14}]}>Nenhuma opção encontrada.</Text>:null}
   <View style={{paddingHorizontal:10}}>{data.total>25||data.page>0?<PageControls data={{...data,loading:pending,setPage:page=>{cancelBlur();data.setPage(page);input.current?.focus();setOpen(true);}}}/>:data.error?<Text accessibilityRole="alert" style={[ui.error,{padding:10}]}>{data.error}</Text>:null}</View>
   <Pressable accessibilityRole="button" accessibilityLabel={'Fechar lista de '+label} onPress={close} style={{padding:10,alignItems:'center',borderTopWidth:1,borderColor:colors.border}}><Text style={{color:colors.orange,fontWeight:'600'}}>Fechar lista</Text></Pressable>
  </View>:null}
  {lookupError?<Text accessibilityRole="alert" style={ui.error}>{lookupError}</Text>:null}
 </View>;
}
