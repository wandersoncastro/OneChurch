import {StripedRows} from './StripedRows';
import {usePage,useDebounced,fetchPage} from '../lib/pagination';
import {PageControls} from './Pagination';
import {MemberChoice} from './MemberChoice';
import React, { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import type { Congregation, Member, Settings } from '../types';
import { mediaUrl } from '../lib/supabase';
import { prepareCard, printCard, saveCardPdf } from '../lib/card-export';
import { buildCardsPdf } from '../lib/card-pdf.mjs';
import type { CardExport } from '../lib/card-export-types';
import { Button, Field, colors, Panel, ui } from './ui';

const CARD_WIDTH=324,CARD_HEIGHT=204;
const font=Platform.OS==='ios'||Platform.OS==='web'?'Arial':'sans-serif';
const date=(value:string|null)=>value?value.split('-').reverse().join('/'):'';
const cpf=(value:string)=>value.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4');
type Images={photo:string;memberSignature:string;pastorSignature:string};
type FaceProps={side:'front'|'back';member:Member;settings:Settings;images:Images;onLoad:(id:string)=>void;onError:(message:string)=>void};

type CardTextProps={children:React.ReactNode;x:number;y:number;width:number;height?:number;size?:number;weight?:number;center?:boolean;color?:string;family?:string;leading?:number};
function CardText({children,x,y,width,height=10,size=8,weight=850,center=false,color='#000000',family="'Poppins Semi-Bold', Arial, sans-serif",leading=1.2}:CardTextProps){
  const content=children||'';
  if(Platform.OS==='web')return React.createElement('div',{style:{position:'absolute',left:x,top:y,width,height,fontFamily:family,fontSize:size,lineHeight:leading,fontWeight:weight,color,textAlign:center?'center':'left',whiteSpace:'normal',overflow:'visible'}},...String(content).split('\n').flatMap((line,index)=>index?[React.createElement('br',{key:index}),line]:[line]));
  return <Text style={{position:'absolute',left:x,top:y,width,height,fontFamily:font,fontSize:size,lineHeight:size*leading,fontWeight:weight>=800?'800':weight>=700?'700':'400',color,textAlign:center?'center':'left',overflow:'visible'}}>{content}</Text>;
}

const CardFace=forwardRef<React.ComponentRef<typeof View>,FaceProps>(function CardFace({side,member,images,onLoad,onError},ref){
  function image(id:string,source:ImageSourcePropType,x:number,y:number,width:number,height:number){return <Image key={id} source={source} accessibilityLabel={id==='photo'?(images.photo?'Foto do membro':'Imagem institucional · membro sem foto'):id==='memberSignature'?'Assinatura do membro':id==='pastorSignature'?'Assinatura do pastor':undefined} resizeMode={id==='photo'||id.startsWith('background')?'cover':id.endsWith('Signature')?'contain':'stretch'} onLoad={()=>onLoad(id)} onError={()=>onError('Não foi possível carregar uma das imagens da carteirinha. Tente novamente.')} style={{position:'absolute',left:x,top:y,width,height,...(id==='photo'?{borderRadius:50}:{})}}/>;}
  return <View ref={ref} collapsable={false} accessibilityLabel={side==='front'?'Frente da carteirinha':'Verso da carteirinha'} style={{width:CARD_WIDTH,height:CARD_HEIGHT,backgroundColor:'#fff',overflow:'hidden'}}>
    {side==='front'?<>
      {image('backgroundFront',require('../../assets/member-card-front.png'),0,0,324,204)}
      <CardText x={0} y={138} width={324} height={17} size={10.8} leading={.5} weight={700} center color="#FF5423" family="'Oswald', sans-serif">{member.name.toUpperCase()}</CardText>
      <CardText x={90} y={150} width={144} height={16} size={9.5} weight={700} center color="#FF7814" family="'Poppins', Arial, sans-serif">{member.position.toUpperCase()}</CardText>
      {image('photo',images.photo?{uri:images.photo}:require('../../assets/member-card-placeholder.png'),10,22,100,100)}
      <CardText x={133} y={58} width={24} weight={700} color="#747474">RG</CardText>
      <CardText x={240} y={58} width={24} weight={700} color="#747474" family="'Poppins Bold', Arial, sans-serif">CPF</CardText>
      <CardText x={133} y={67} width={66}>{member.rg}</CardText>
      <CardText x={240} y={67} width={76}>{cpf(member.cpf)}</CardText>
      <CardText x={133} y={81} width={100} weight={700} color="#747474">DATA DE NASCIMENTO</CardText>
      <CardText x={133} y={107} width={57} weight={700} color="#747474">ESTADO CÍVIL</CardText>
      <CardText x={133} y={92} width={74}>{date(member.birth_date)}</CardText>
      <CardText x={240} y={81} width={75} weight={700} color="#747474">DATA DO BATISMO</CardText>
      <CardText x={133} y={115} width={53}>{member.marital_status}</CardText>
      <CardText x={240} y={92} width={74}>{date(member.baptism_date)}</CardText>
      {image('header',require('../../assets/slide1_pic1.png'),117,1,198,49)}
      {image('qr',require('../../assets/slide1_pic2.png'),284,167,30,30)}
      {image('emblem1',require('../../assets/slide1_pic3.png'),197,166,60,34)}
      {image('emblem2',require('../../assets/slide1_pic4.png'),240,164,38,34)}
    </>:<>
      {image('backgroundBack',require('../../assets/member-card-back.png'),0,0,324,204)}
      {images.memberSignature?image('memberSignature',{uri:images.memberSignature},81,73,162,26):null}
      <CardText x={81} y={95} width={162} center weight={700}>_________________________________________</CardText>
      <CardText x={81} y={103} width={162} center>Assinatura do Portador</CardText>
      {images.pastorSignature?image('pastorSignature',{uri:images.pastorSignature},81,115,162,24):null}
      <CardText x={81} y={134} width={162} center weight={700}>_________________________________________</CardText>
      <CardText x={81} y={142} width={162} center>Assinatura do Pastor Presidente</CardText>
      <CardText x={23} y={10} width={66} weight={700} color="#747474">NACIONALIDADE</CardText>
      <CardText x={23} y={19} width={66}>{member.nationality}</CardText>
      <CardText x={200} y={10} width={66} weight={700} color="#747474">NATURALIDADE</CardText>
      <CardText x={200} y={19} width={66}>{member.birthplace}</CardText>
      <CardText x={23} y={40} width={66} weight={700} color="#747474">FILIAÇÃO</CardText>
      <CardText x={23} y={49} width={180}>{member.father}</CardText>
      <CardText x={23} y={58} width={180}>{member.mother}</CardText>
      <CardText x={53} y={188} width={218} height={14} size={6} center weight={700}>{'Esta carteira tem validade enquanto o membro obedecer aos princípios\nestabelecidos na palavra de Deus e estiver em comunhão com a igreja.'}</CardText>
      {image('backLogo',require('../../assets/slide2_pic5.png'),283,144,39,57)}
    </>}
  </View>;
});

function CardPreview({member,settings,onRetry,onPrepared,documentKey}:{member:Member;settings:Settings;onRetry:()=>void;onPrepared:(key:string,card:CardExport)=>void;documentKey:string}){
  const {width}=useWindowDimensions(),front=useRef<React.ComponentRef<typeof View>>(null),back=useRef<React.ComponentRef<typeof View>>(null);
  const [images,setImages]=useState<Images|null>(null),[loaded,setLoaded]=useState<Set<string>>(new Set()),[error,setError]=useState(''),[document,setDocument]=useState<CardExport|null>(null),[busy,setBusy]=useState(false);
  useEffect(()=>{let live=true;Promise.all([mediaUrl(member.photo_path),mediaUrl(member.signature_path),mediaUrl(settings.pastor_signature_path)]).then(([photo,memberSignature,pastorSignature])=>{if(live)setImages({photo:photo||'',memberSignature:memberSignature||'',pastorSignature:pastorSignature||''});}).catch(e=>{if(live)setError(e.message||'Não foi possível carregar a foto e assinaturas.');});return()=>{live=false;};},[member.photo_path,member.signature_path,settings.pastor_signature_path]);
  const markLoaded=useCallback((id:string)=>setLoaded(previous=>previous.has(id)?previous:new Set([...previous,id])),[]);
  const required=['header','qr','emblem1','emblem2','backLogo','backgroundFront','backgroundBack','photo',...(member.signature_path?['memberSignature']:[]),...(settings.pastor_signature_path?['pastorSignature']:[])];
  const allLoaded=Boolean(images)&&required.every(key=>loaded.has(key));
  useEffect(()=>{if(!allLoaded||error)return;let live=true;prepareCard(front,back,member.name).then(value=>{if(live)setDocument(value);}).catch(e=>{if(live)setError(e.message||'Não foi possível preparar o PDF.');});return()=>{live=false;};},[allLoaded,error,member.name]);
  useEffect(()=>{if(document)onPrepared(documentKey,document);},[document,onPrepared,documentKey]);
  async function action(kind:'print'|'pdf'){if(!document)return;setBusy(true);try{if(kind==='print')await printCard(document);else await saveCardPdf(document);}catch(e){setError(e instanceof Error?e.message:'Não foi possível exportar a carteirinha.');}finally{setBusy(false);}}
  const scale=Math.min(1,Math.max(.1,(width-64)/CARD_WIDTH));
  const missing=[!member.photo_path?'foto':null,!member.signature_path?'assinatura do membro':null,!settings.pastor_signature_path?'assinatura do pastor':null].filter(Boolean);
  return <>
    <View style={[ui.row,{marginBottom:18}]}><Button title="Imprimir" onPress={()=>action('print')} disabled={!document||busy}/><Button title="Salvar PDF" secondary onPress={()=>action('pdf')} disabled={!document||busy}/>{!document&&!error?<View style={ui.row}><ActivityIndicator color={colors.orange}/><Text style={ui.muted}>Preparando carteirinha…</Text></View>:null}</View>
    {missing.length?<View style={{padding:16,backgroundColor:'#fff8e9',borderWidth:1,borderColor:'#f9e5b9',borderRadius:10,marginBottom:18}}><Text style={ui.muted}>Ainda não há {missing.join(', ')} cadastrada(s). A prévia usa a imagem institucional quando falta foto e mantém em branco as assinaturas ausentes. Confira o cadastro antes da impressão definitiva.</Text></View>:null}
    {error?<View style={{gap:12,marginBottom:18}}><Text accessibilityRole="alert" style={ui.error}>{error}</Text><Button title="Tentar carregar novamente" secondary onPress={onRetry}/></View>:null}
    <Panel title="Prévia · Frente e verso"><View style={[ui.row,{justifyContent:'center',alignItems:'flex-start',gap:0,backgroundColor:'#f2f4f8',paddingVertical:22,marginHorizontal:-24,marginTop:-24}]}>{images?(['front','back'] as const).map(side=><View key={side} style={{gap:12,alignItems:'center'}}><Text style={[ui.muted,{fontSize:12}]}>{side==='front'?'FRENTE':'VERSO'}</Text><View style={{width:CARD_WIDTH*scale,height:CARD_HEIGHT*scale}}><View style={{position:'absolute',left:0,top:0,width:CARD_WIDTH,height:CARD_HEIGHT,transform:[{scale}],transformOrigin:'top left'}}><CardFace ref={side==='front'?front:back} side={side} member={member} settings={settings} images={images} onLoad={markLoaded} onError={setError}/></View></View></View>):<ActivityIndicator color={colors.orange}/>}</View><Text style={[ui.muted,{fontSize:13,textAlign:'center'}]}>Formato 85,6 × 53,9 mm · Imprima em escala 100%, sem ajustar à página. Frente e verso unidos, sem espaço, para recortar e dobrar.</Text></Panel>
  </>;
}

export function MemberCards({members,congregations,settings,selected,onSelect,onManage}:{members:Member[];congregations:Congregation[];settings:Settings;selected:Member|null;onSelect:(member:Member)=>void;onManage:()=>void}){

  const [ids,setIds]=useState<string[]>(()=>[selected?.id||''].filter(Boolean));
  const [revision,setRevision]=useState(0),[documents,setDocuments]=useState<Record<string,CardExport>>({}),[sheet,setSheet]=useState<CardExport|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[search,setSearch]=useState('');
  const list=usePage<Member>('members',{active:true,search:useDebounced(search)});
  const [chosenMembers,setChosenMembers]=useState<Record<string,Member>>(()=>selected?{[selected.id]:selected}:{});
  const active=list.rows;
  useEffect(()=>{if(selected?.id){setChosenMembers(p=>({...p,[selected.id]:selected}));setIds([selected.id]);}},[selected?.id]);
  const remember=useCallback((key:string,card:CardExport)=>setDocuments(previous=>({...previous,[key]:card})),[]);
  const chosen=ids.map(id=>chosenMembers[id]).filter((m):m is Member=>Boolean(m));
  const keyFor=(m:Member)=>JSON.stringify([m,settings,revision]);
  const keys=chosen.map(keyFor),key=JSON.stringify(keys);
  const ready=keys.length>0&&keys.every(k=>documents[k]);
  useEffect(()=>{setDocuments(previous=>Object.fromEntries(keys.filter(k=>previous[k]).map(k=>[k,previous[k]!])));},[key]);
  useEffect(()=>{setSheet(null);if(!ready)return;let live=true;const cards=keys.map(k=>documents[k]!);buildCardsPdf(cards).then(pdf=>{if(live)setSheet({front:cards[0]!.front,back:cards[0]!.back,cards,pdf,filename:'carteirinhas-a4.pdf'});}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[key,ready,documents]);
  async function exportSheet(print:boolean){if(!sheet)return;setBusy(true);setError('');try{if(print)await printCard(sheet);else await saveCardPdf(sheet);}catch(e){setError(e instanceof Error?e.message:'Não foi possível gerar a folha A4.');}finally{setBusy(false);}}
  function toggle(member:Member){setError('');if(ids.includes(member.id)){setIds(ids.filter(id=>id!==member.id));setChosenMembers(p=>Object.fromEntries(Object.entries(p).filter(([id])=>id!==member.id)));return;}if(chosen.length>=5){setError('Você pode selecionar até 5 membros por folha A4.');return;}setChosenMembers(p=>({...p,[member.id]:member}));setIds([...chosen.map(m=>m.id),member.id]);}
  return <>
    <Panel title="Selecionar membros para impressão">
      <Text style={ui.muted}>Marque até 5 membros. Cada carteirinha ocupa uma linha da folha A4, com frente e verso unidos para dobrar.</Text>
      <Field label="Buscar membro para impressão" value={search} onChangeText={setSearch} placeholder="Digite o nome do membro…"/>
      <StripedRows>{active.map(m=><Pressable key={m.id} accessibilityRole="checkbox" accessibilityState={{checked:ids.includes(m.id)}} onPress={()=>toggle(m)} style={[ui.row,{padding:12,borderWidth:1,borderColor:ids.includes(m.id)?colors.orange:colors.border,borderRadius:8}]}><Text style={{fontSize:22,color:colors.orange}}>{ids.includes(m.id)?'☑':'☐'}</Text><View style={{flex:1}}><Text style={ui.text}>{m.name}</Text><Text style={ui.muted}>{congregations.find(c=>c.id===m.congregation_id)?.name}</Text></View></Pressable>)}</StripedRows>
      <PageControls data={list}/><Text style={ui.text}>{chosen.length} de 5 membros selecionados</Text>
      <View style={ui.row}><Button title="Imprimir folha A4" disabled={!sheet||busy} onPress={()=>exportSheet(true)}/><Button title="Salvar folha A4 em PDF" secondary disabled={!sheet||busy} onPress={()=>exportSheet(false)}/><Button title="Limpar seleção" secondary onPress={()=>{setIds([]);setChosenMembers({});setDocuments({});}}/></View>
      {chosen.length&&!sheet&&!error?<Text style={ui.muted}>Preparando folha A4…</Text>:null}
      {error?<Text accessibilityRole="alert" style={ui.error}>{error}</Text>:null}
    </Panel>
    {chosen.map(m=><View key={keyFor(m)}><Text style={[ui.h2,{marginBottom:12}]}>{m.name}</Text><CardPreview member={m} settings={settings} documentKey={keyFor(m)} onPrepared={remember} onRetry={()=>setRevision(value=>value+1)}/></View>)}
  </>;
}
