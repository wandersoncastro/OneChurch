import React from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { Picker } from '@react-native-picker/picker';

export const colors={orange:'#e96722',navy:'#222a3c',text:'#273449',muted:'#748095',border:'#e5e9ef',background:'#f5f6fa',green:'#238168',red:'#bf4b43'};
export const ui=StyleSheet.create({
  row:{flexDirection:'row',alignItems:'center',gap:12,flexWrap:'wrap'},
  card:{backgroundColor:'#fff',borderWidth:1,borderColor:colors.border,borderRadius:14,padding:22,gap:14,marginBottom:18},
  title:{fontSize:25,fontWeight:'700',color:colors.text,letterSpacing:-0.7},
  h2:{fontSize:17,fontWeight:'700',color:colors.text},
  text:{fontSize:16,color:colors.text,lineHeight:23},
  muted:{fontSize:14,color:colors.muted,lineHeight:22},
  label:{fontSize:14,color:'#596579',marginBottom:7},
  field:{minHeight:46,borderWidth:1,borderColor:'#dfe4ec',borderRadius:9,paddingHorizontal:13,paddingVertical:11,fontSize:16,color:colors.text,backgroundColor:'#fff'},
  fieldWrap:{marginBottom:16,flexGrow:1,minWidth:180},
  button:{backgroundColor:colors.orange,paddingHorizontal:18,paddingVertical:12,borderRadius:9,minHeight:44,alignItems:'center',justifyContent:'center'},
  buttonText:{fontSize:14,color:'#fff',fontWeight:'700'},
  secondary:{backgroundColor:'#fff',borderColor:colors.border,borderWidth:1},
  danger:{backgroundColor:'#fff0ed'},
  badge:{alignSelf:'flex-start',paddingHorizontal:9,paddingVertical:5,borderRadius:6,backgroundColor:'#fff1e5'},
  badgeText:{fontSize:12,color:'#bb6424',fontWeight:'700'},
  error:{fontSize:14,color:colors.red,lineHeight:22},
  empty:{paddingVertical:30,textAlign:'center',fontSize:15,color:colors.muted,lineHeight:24},
});
export function Button({title,onPress,secondary=false,danger=false,disabled=false}:{title:string;onPress:()=>void;secondary?:boolean;danger?:boolean;disabled?:boolean}){
  return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>[ui.button,secondary&&ui.secondary,danger&&ui.danger,{opacity:disabled?0.5:pressed?0.75:1}]}><Text style={[ui.buttonText,secondary&&{color:colors.text},danger&&{color:colors.red}]}>{title}</Text></Pressable>;
}
export function Field({label,...props}:TextInputProps&{label:string}){return <View style={ui.fieldWrap}><Text style={ui.label}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor="#9aa3b2" style={ui.field} {...props}/></View>;}
export function Choice({label,value,onChange,items,disabled=false}:{label:string;value:string;onChange:(value:string)=>void;items:{id:string;name:string}[];disabled?:boolean}){
  return <View style={ui.fieldWrap}><Text style={ui.label}>{label}</Text><View style={[ui.field,{paddingVertical:0,paddingHorizontal:0}]}><Picker accessibilityLabel={label} enabled={!disabled} selectedValue={value} onValueChange={value=>onChange(String(value))} style={{color:colors.text,height:44,borderWidth:0,backgroundColor:'transparent'}}>{items.map(item=><Picker.Item key={item.id} label={item.name} value={item.id}/>)}</Picker></View></View>;
}
export function Panel({title,children}:{title:string;children:React.ReactNode}){return <View style={ui.card}><Text style={ui.h2}>{title}</Text>{children}</View>;}
export function Badge({children}:{children:React.ReactNode}){return <View style={ui.badge}><Text style={ui.badgeText}>{children}</Text></View>;}
export function Editor({title,children,onClose,onSave,busy,error,readOnly=false}:{title:string;children:React.ReactNode;onClose:()=>void;onSave?:()=>void;busy?:boolean;error?:string;readOnly?:boolean}){
  return <Modal visible animationType="fade" transparent onRequestClose={onClose}><View style={styles.backdrop}><View style={styles.dialog}><View style={[ui.row,{justifyContent:'space-between',padding:22,borderBottomWidth:1,borderColor:colors.border}]}><Text accessibilityRole="header" style={ui.h2}>{title}</Text><Button title="Fechar" secondary onPress={onClose} disabled={busy}/></View><ScrollView contentContainerStyle={{padding:22}} keyboardShouldPersistTaps="handled">{children}{error?<Text accessibilityRole="alert" style={ui.error}>{error}</Text>:null}</ScrollView>{onSave&&!readOnly?<View style={[ui.row,{justifyContent:'flex-end',padding:18,borderTopWidth:1,borderColor:colors.border}]}>{busy?<ActivityIndicator color={colors.orange}/>:null}<Button title={busy?'Salvando…':'Salvar'} onPress={onSave} disabled={busy}/></View>:null}</View></View></Modal>;
}
const styles=StyleSheet.create({backdrop:{flex:1,backgroundColor:'#17203388',alignItems:'center',justifyContent:'center',padding:16},dialog:{backgroundColor:'#fff',borderRadius:16,maxHeight:'92%',width:'100%',maxWidth:720,overflow:'hidden'}});
