import React, { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Text, View, useWindowDimensions, type ImageSourcePropType } from 'react-native';
import type { Congregation, Member, Settings } from '../types';
import { mediaUrl } from '../lib/supabase';
import { prepareCard, printCard, saveCardPdf } from '../lib/card-export';
import type { CardExport } from '../lib/card-export-types';
import { Button, Choice, colors, Panel, ui } from './ui';

const CARD_WIDTH=324,CARD_HEIGHT=204;
const font=Platform.OS==='ios'||Platform.OS==='web'?'Arial':'sans-serif';
const date=(value:string|null)=>value?value.split('-').reverse().join('/'):'—';
const cpf=(value:string)=>value.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4');
type Images={photo:string;memberSignature:string;pastorSignature:string};
type FaceProps={side:'front'|'back';member:Member;settings:Settings;images:Images;onLoad:(id:string)=>void;onError:(message:string)=>void};

function CardText({children,x,y,width,size=9,bold=false,center=false,height=12}:{children:React.ReactNode;x:number;y:number;width:number;size?:number;bold?:boolean;center?:boolean;height?:number}){
  return <Text style={{position:'absolute',left:x,top:y,width,height,fontFamily:font,fontSize:size,lineHeight:size+1.5,fontWeight:bold?'700':'400',color:'#20252c',textAlign:center?'center':'left'}}>{children||'—'}</Text>;
}
function CardField({label,value,x,y,width=80}:{label:string;value:string;x:number;y:number;width?:number}){
  return <><CardText x={x} y={y} width={width} size={7}>{label}</CardText><CardText x={x} y={y+10} width={width} size={Math.min(9,width/Math.max(value.length,1)/.55)} height={13}>{value||'—'}</CardText></>;
}
function Wave(){return <View pointerEvents="none" style={{position:'absolute',left:-30,top:170,width:390,height:90,borderTopLeftRadius:190,borderTopRightRadius:120,backgroundColor:'#ffcd4b',transform:[{rotate:'-7deg'}],overflow:'hidden'}}><View style={{position:'absolute',left:55,top:8,width:380,height:90,borderTopLeftRadius:190,backgroundColor:'#ff9b24'}}/><View style={{position:'absolute',left:195,top:15,width:220,height:100,borderTopLeftRadius:150,backgroundColor:'#ef6337'}}/></View>;}

const CardFace=forwardRef<React.ComponentRef<typeof View>,FaceProps>(function CardFace({side,member,settings,images,onLoad,onError},ref){
  function image(id:string,source:ImageSourcePropType,x:number,y:number,width:number,height:number,cover=false){return <Image key={id} source={source} accessibilityLabel={id==='photo'?'Foto do membro':id==='memberSignature'?'Assinatura do membro':id==='pastorSignature'?'Assinatura do pastor':undefined} resizeMode={cover?'cover':'contain'} onLoad={()=>onLoad(id)} onError={()=>onError('Não foi possível carregar uma das imagens da carteirinha. Tente novamente.')} style={{position:'absolute',left:x,top:y,width,height,...(id==='photo'?{borderRadius:4}:{} )}}/>;}
  return <View ref={ref} collapsable={false} accessibilityLabel={side==='front'?'Frente da carteirinha':'Verso da carteirinha'} style={{width:CARD_WIDTH,height:CARD_HEIGHT,backgroundColor:'#fff',overflow:'hidden',borderRadius:7}}>
    <Wave/>
    {side==='front'?<>
      {image('header',require('../../assets/slide1_pic1.png'),117,4,198,49)}
      {images.photo?image('photo',{uri:images.photo},14,14,92,109,true):<View style={{position:'absolute',left:14,top:14,width:92,height:109,borderRadius:4,backgroundColor:'#eef0f2',alignItems:'center',justifyContent:'center'}}><Text style={{fontSize:10,color:'#8791a1'}}>Sem foto</Text></View>}
      <CardField label="RG" value={member.rg} x={133} y={56} width={95}/>
      <CardField label="CPF" value={cpf(member.cpf)} x={240} y={56} width={76}/>
      <CardField label="DATA DE NASCIMENTO" value={date(member.birth_date)} x={133} y={79} width={100}/>
      <CardField label="DATA DO BATISMO" value={date(member.baptism_date)} x={240} y={79} width={77}/>
      <CardField label="ESTADO CIVIL" value={member.marital_status} x={133} y={104} width={100}/>
      <CardText x={5} y={130} width={314} size={Math.min(11,Math.max(5.5,314/Math.max(1,member.name.length)/.57))} bold center height={17}>{member.name.toUpperCase()}</CardText>
      <CardText x={20} y={148} width={284} size={9} center>{member.position.toUpperCase()}</CardText>
      {image('qr',require('../../assets/slide1_pic2.png'),284,167,30,30)}
      {image('emblem1',require('../../assets/slide1_pic3.png'),197,166,60,34)}
      {image('emblem2',require('../../assets/slide1_pic4.png'),240,164,38,34)}
    </>:<>
      <CardField label="NACIONALIDADE" value={member.nationality} x={23} y={10} width={145}/>
      <CardField label="NATURALIDADE" value={member.birthplace} x={188} y={10} width={125}/>
      <CardText x={23} y={40} width={280} size={7}>FILIAÇÃO</CardText>
      <CardText x={23} y={50} width={280} size={8.5}>{member.father}</CardText>
      <CardText x={23} y={61} width={280} size={8.5}>{member.mother}</CardText>
      {images.memberSignature?image('memberSignature',{uri:images.memberSignature},81,78,162,28):null}
      <View style={{position:'absolute',left:81,top:108,width:162,height:.6,backgroundColor:'#6a6a6a'}}/>
      <CardText x={81} y={111} width={162} size={7.5} center>Assinatura do Portador</CardText>
      {images.pastorSignature?image('pastorSignature',{uri:images.pastorSignature},81,121,162,25):null}
      <View style={{position:'absolute',left:81,top:147,width:162,height:.6,backgroundColor:'#6a6a6a'}}/>
      <CardText x={70} y={150} width={184} size={7.5} center>Assinatura do Pastor Presidente</CardText>
      {settings.pastor_name?<CardText x={54} y={162} width={218} size={6.5} center>{settings.pastor_name}</CardText>:null}
      {image('backLogo',require('../../assets/slide2_pic5.png'),283,144,39,57)}
      <CardText x={22} y={185} width={250} size={5.8} center height={18}>Esta carteira tem validade enquanto o membro obedecer aos princípios estabelecidos na palavra de Deus e estiver em comunhão com a igreja.</CardText>
    </>}
  </View>;
});

function CardPreview({member,settings,onRetry}:{member:Member;settings:Settings;onRetry:()=>void}){
  const {width}=useWindowDimensions(),front=useRef<React.ComponentRef<typeof View>>(null),back=useRef<React.ComponentRef<typeof View>>(null);
  const [images,setImages]=useState<Images|null>(null),[loaded,setLoaded]=useState<Set<string>>(new Set()),[error,setError]=useState(''),[document,setDocument]=useState<CardExport|null>(null),[busy,setBusy]=useState(false);
  useEffect(()=>{let live=true;Promise.all([mediaUrl(member.photo_path),mediaUrl(member.signature_path),mediaUrl(settings.pastor_signature_path)]).then(([photo,memberSignature,pastorSignature])=>{if(live)setImages({photo:photo||'',memberSignature:memberSignature||'',pastorSignature:pastorSignature||''});}).catch(e=>{if(live)setError(e.message||'Não foi possível carregar a foto e assinaturas.');});return()=>{live=false;};},[member.photo_path,member.signature_path,settings.pastor_signature_path]);
  const markLoaded=useCallback((id:string)=>setLoaded(previous=>previous.has(id)?previous:new Set([...previous,id])),[]);
  const required=['header','qr','emblem1','emblem2','backLogo',...(member.photo_path?['photo']:[]),...(member.signature_path?['memberSignature']:[]),...(settings.pastor_signature_path?['pastorSignature']:[])];
  const allLoaded=Boolean(images)&&required.every(key=>loaded.has(key));
  useEffect(()=>{if(!allLoaded||error)return;let live=true;prepareCard(front,back,member.name).then(value=>{if(live)setDocument(value);}).catch(e=>{if(live)setError(e.message||'Não foi possível preparar o PDF.');});return()=>{live=false;};},[allLoaded,error,member.name]);
  async function action(kind:'print'|'pdf'){if(!document)return;setBusy(true);try{if(kind==='print')await printCard(document);else await saveCardPdf(document);}catch(e){setError(e instanceof Error?e.message:'Não foi possível exportar a carteirinha.');}finally{setBusy(false);}}
  const scale=Math.min(1,Math.max(.5,(width-100)/CARD_WIDTH));
  const missing=[!member.photo_path?'foto':null,!member.signature_path?'assinatura do membro':null,!settings.pastor_signature_path?'assinatura do pastor':null].filter(Boolean);
  return <>
    <View style={[ui.row,{marginBottom:18}]}><Button title="Imprimir" onPress={()=>action('print')} disabled={!document||busy}/><Button title="Salvar PDF" secondary onPress={()=>action('pdf')} disabled={!document||busy}/>{!document&&!error?<View style={ui.row}><ActivityIndicator color={colors.orange}/><Text style={ui.muted}>Preparando carteirinha…</Text></View>:null}</View>
    {missing.length?<View style={{padding:16,backgroundColor:'#fff8e9',borderWidth:1,borderColor:'#f9e5b9',borderRadius:10,marginBottom:18}}><Text style={ui.muted}>Ainda não há {missing.join(', ')} cadastrada(s). A prévia mantém esses espaços em branco. Confira o cadastro antes da impressão definitiva.</Text></View>:null}
    {error?<View style={{gap:12,marginBottom:18}}><Text accessibilityRole="alert" style={ui.error}>{error}</Text><Button title="Tentar carregar novamente" secondary onPress={onRetry}/></View>:null}
    <Panel title="Prévia · Frente e verso"><View style={[ui.row,{justifyContent:'center',alignItems:'flex-start',gap:26,backgroundColor:'#f2f4f8',paddingVertical:22,marginHorizontal:-24,marginTop:-24}]}>{images?(['front','back'] as const).map(side=><View key={side} style={{gap:12,alignItems:'center'}}><Text style={[ui.muted,{fontSize:12}]}>{side==='front'?'FRENTE':'VERSO'}</Text><View style={{width:CARD_WIDTH*scale,height:CARD_HEIGHT*scale}}><View style={{position:'absolute',left:0,top:0,width:CARD_WIDTH,height:CARD_HEIGHT,transform:[{scale}],transformOrigin:'top left'}}><CardFace ref={side==='front'?front:back} side={side} member={member} settings={settings} images={images} onLoad={markLoaded} onError={setError}/></View></View></View>):<ActivityIndicator color={colors.orange}/>}</View><Text style={[ui.muted,{fontSize:13,textAlign:'center'}]}>Formato 85,6 × 53,9 mm · Imprima em escala 100%, sem ajustar à página. O PDF contém a frente e o verso lado a lado em uma folha A4.</Text></Panel>
  </>;
}

export function MemberCards({members,congregations,settings,selected,onSelect,onManage}:{members:Member[];congregations:Congregation[];settings:Settings;selected:Member|null;onSelect:(member:Member)=>void;onManage:()=>void}){
  const active=members.filter(m=>m.active),selectedRecord=members.find(m=>m.id===selected?.id),member=selectedRecord?selectedRecord.active?selectedRecord:undefined:active[0];
  const [revision,setRevision]=useState(0);
  if(!member)return <Panel title="Carteirinhas de membro"><Text style={ui.empty}>{selectedRecord&&!selectedRecord.active?'Este membro está inativo. Reative o cadastro antes de emitir a carteirinha.':'Cadastre um membro ativo para gerar sua carteirinha.'}</Text><Button title="Abrir cadastro de membros" secondary onPress={onManage}/></Panel>;
  return <><View style={{maxWidth:440}}><Choice label="Selecione o membro" value={member.id} onChange={id=>{const next=active.find(m=>m.id===id);if(next)onSelect(next);}} items={active.map(m=>({id:m.id,name:m.name+' · '+(congregations.find(c=>c.id===m.congregation_id)?.name||'')}))}/></View><CardPreview key={JSON.stringify([member,settings,revision])} member={member} settings={settings} onRetry={()=>setRevision(value=>value+1)}/></>;
}
