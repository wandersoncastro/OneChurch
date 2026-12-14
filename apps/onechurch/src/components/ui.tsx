import React from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions, type TextInputProps, type StyleProp, type ViewStyle } from 'react-native';
import { Picker } from '@react-native-picker/picker';

export const colors={orange:'#c4470a',navy:'#202c3b',text:'#253045',muted:'#738094',border:'#e8ebf1',background:'#f5f6fa',green:'#238168',red:'#bf4b43'};
export const ui=StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',gap:12,flexWrap:'wrap'},
  card:{backgroundColor:'#fff',borderWidth:1,borderColor:colors.border,borderRadius:13,padding:24,gap:14,marginBottom:18},
  title:{fontSize:28,fontWeight:'700',color:colors.text,letterSpacing:-0.7},
  h2:{fontSize:17,fontWeight:'700',color:colors.text},
  text:{fontSize:16,color:colors.text,lineHeight:23},
  muted:{fontSize:14,color:colors.muted,lineHeight:22},
  label:{fontSize:14,fontWeight:'700',color:'#596579',marginBottom:7},
  field:{minHeight:46,borderWidth:1,borderColor:'#dfe4ec',borderRadius:9,paddingHorizontal:13,paddingVertical:11,fontSize:16,color:colors.text,backgroundColor:'#fff'},
  fieldWrap:{marginBottom:16,flexGrow:1,minWidth:180},
  button:{backgroundColor:colors.orange,paddingHorizontal:18,paddingVertical:12,borderRadius:9,minHeight:44,alignItems:'center',justifyContent:'center'},
  buttonText:{fontSize:14,color:'#fff',fontWeight:'700'},
  secondary:{backgroundColor:'#fff',borderColor:colors.border,borderWidth:1},
  danger:{backgroundColor:'#fff0ed'},
  badge:{alignSelf:'flex-start',paddingHorizontal:9,paddingVertical:5,borderRadius:6,backgroundColor:'#fff1e5'},
  badgeText:{fontSize:12,color:'#a83b08',fontWeight:'700'},
  error:{fontSize:14,color:colors.red,lineHeight:22},
  empty:{paddingVertical:30,textAlign:'center',fontSize:15,color:colors.muted,lineHeight:24},
});
export function Button({title,onPress,secondary=false,danger=false,disabled=false}:{title:string;onPress:()=>void;secondary?:boolean;danger?:boolean;disabled?:boolean}){
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[ui.button,secondary&&ui.secondary,danger&&ui.danger,{opacity:disabled?0.5:pressed?0.75:1}]}><Text style={[ui.buttonText,secondary&&{color:colors.text},danger&&{color:colors.red}]}>{title}</Text></Pressable>;
}
export function Field({label,...props}:TextInputProps&{label:string}){
  if(/^(Nome|Participante)/i.test(label)){const change=props.onChangeText;props={...props,autoCapitalize:'characters',onChangeText:value=>change?.(value.toLocaleUpperCase('pt-BR'))};}
  const date=Platform.OS==='web'&&label.includes('AAAA-MM-DD')&&!label.includes('HH:MM');
  return <View style={ui.fieldWrap}><Text style={ui.label}>{date?label.replace(' (AAAA-MM-DD)',''):label}</Text>{date?React.createElement('input',{type:'date','aria-label':label.replace(' (AAAA-MM-DD)',''),value:props.value||'',disabled:props.editable===false,onInput:(event:React.FormEvent<HTMLInputElement>)=>props.onChangeText?.(event.currentTarget.value),onChange:(event:React.ChangeEvent<HTMLInputElement>)=>props.onChangeText?.(event.target.value),style:{boxSizing:'border-box',width:'100%',minWidth:0,minHeight:46,border:'1px solid #dfe4ec',borderRadius:9,padding:'10px 12px',fontSize:16,color:colors.text,backgroundColor:'#fff',fontFamily:'inherit'}}):<TextInput accessibilityLabel={label} placeholderTextColor="#9aa3b2" style={ui.field} {...props}/>}</View>;
}
export function Choice({label,value,onChange,items,disabled=false}:{label:string;value:string;onChange:(value:string)=>void;items:{id:string;name:string}[];disabled?:boolean}){
  const {fontScale}=useWindowDimensions();
  // Android's native item has 16dp top/bottom padding; 44dp clips its text.
  // Allow the scaled text line plus that padding instead of shrinking the font.
  const height=Platform.OS==='android'?Math.ceil(32+24*Math.max(1,fontScale)):Platform.OS==='ios'?216:44;
  return <View style={ui.fieldWrap}><Text style={ui.label}>{label}</Text><View style={[ui.field,{paddingVertical:0,paddingHorizontal:0,minHeight:height+2}]}><Picker accessibilityLabel={label} prompt={label} enabled={!disabled} selectedValue={value} onValueChange={value=>onChange(String(value))} dropdownIconColor={colors.text} style={{color:colors.text,height,width:'100%',borderWidth:0,backgroundColor:'transparent'}}>{items.map(item=><Picker.Item key={item.id} label={item.name} value={item.id}/>)}</Picker></View></View>;
}
export function Panel({title,children,style}:{title:string;children:React.ReactNode;style?:StyleProp<ViewStyle>}){return <View style={[ui.card,{padding:0,gap:0,overflow:'hidden',marginBottom:24},style]}><View style={{paddingVertical:22,paddingHorizontal:24,borderBottomWidth:1,borderColor:'#f1f2f6'}}><Text style={ui.h2}>{title}</Text></View><View style={{padding:24,gap:14}}>{children}</View></View>;}
export function Badge({children}:{children:React.ReactNode}){const name=String(children);const tone=name==='Oferta'?{bg:'#eff3ff',fg:'#637ac0'}:name==='Despesa'?{bg:'#fff0ed',fg:'#c76c53'}:['Estornado','Inativo'].includes(name)?{bg:'#f0f1f3',fg:'#778091'}:{bg:'#fff4df',fg:'#a47722'};return <View style={[ui.badge,{backgroundColor:tone.bg}]}><Text style={[ui.badgeText,{color:tone.fg}]}>{children}</Text></View>;}
export function Editor({title,children,onClose,onSave,busy,error,readOnly=false,footer}:{title:string;children:React.ReactNode;onClose:()=>void;onSave?:()=>void;busy?:boolean;error?:string;readOnly?:boolean;footer?:React.ReactNode}){
  const {width}=useWindowDimensions();const columns=width>760;
  const fields=React.Children.toArray(children).filter(child=>React.isValidElement(child));
  return <Modal visible animationType="fade" transparent onRequestClose={()=>{if(!busy)onClose();}}><View style={styles.backdrop}><View style={styles.dialog}>
    <View style={[ui.row,{justifyContent:'space-between',paddingVertical:23,paddingHorizontal:28,borderBottomWidth:1,borderColor:colors.border}]}><Text accessibilityRole="header" style={ui.h2}>{title}</Text><Pressable accessibilityRole="button" accessibilityLabel="Fechar cadastro" onPress={onClose} disabled={busy} style={{padding:10}}><Text style={{fontSize:22,color:colors.muted}}>×</Text></Pressable></View>
    <ScrollView style={{flexShrink:1,minHeight:0}} contentContainerStyle={{padding:columns?28:20}} keyboardShouldPersistTaps="handled"><View style={{flexDirection:'row',flexWrap:'wrap',columnGap:18,rowGap:2}}>{fields.map((child,index)=>{const props=(child as React.ReactElement<{label?:string;multiline?:boolean}>).props;const field=props.label!==undefined;const full=!field||props.multiline||/Nome completo|Endereço|assinatura|Foto|senha|Motivo/i.test(props.label||'');return <View key={child.key||index} style={{width:columns&&!full?'48%':'100%',flexGrow:columns&&!full?1:0,minWidth:0}}>{child}</View>;})}</View>{error?<Text accessibilityRole="alert" style={ui.error}>{error}</Text>:null}</ScrollView>
    <View style={[ui.row,{justifyContent:'flex-end',paddingVertical:18,paddingHorizontal:columns?28:16,borderTopWidth:1,borderColor:colors.border,backgroundColor:'#fafbfc'}]}>{footer}<Button title={readOnly||!onSave?'Fechar':'Cancelar'} secondary onPress={onClose} disabled={busy}/>{onSave&&!readOnly?<><Button title={busy?'Salvando…':'Salvar'} onPress={onSave} disabled={busy}/>{busy?<ActivityIndicator color={colors.orange}/>:null}</>:null}</View>
  </View></View></Modal>;
}
const styles=StyleSheet.create({backdrop:{flex:1,backgroundColor:'#17203388',alignItems:'center',justifyContent:'center',padding:16},dialog:{backgroundColor:'#fff',borderRadius:16,maxHeight:'92%',width:'100%',maxWidth:720,overflow:'hidden'}});
