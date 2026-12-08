import React,{useState} from 'react';
import {Text} from 'react-native';
import {client} from '../lib/supabase';
import {orgError} from '../lib/organization';
import type {Member} from '../types';
import {Button,Editor,Field,ui} from './ui';

export function DeleteMember({member,onClose,onDeleted}:{member:Member;onClose:()=>void;onDeleted:()=>Promise<void>}){
 const [confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function remove(){if(confirmation.trim()!==member.name)return;setBusy(true);setError('');try{const r=await client().rpc('delete_member',{p_member:member.id});if(r.error)throw r.error;await onDeleted();}catch(e){setError(orgError(e));}finally{setBusy(false);}}
 return <Editor title="Excluir membro" onClose={onClose} busy={busy} error={error} footer={<Button title="Excluir membro" disabled={busy||confirmation.trim()!==member.name} onPress={remove}/>}><Text style={ui.text}>Deseja excluir o cadastro de {member.name}?</Text><Text style={ui.muted}>A exclusão é definitiva. Membros com dízimos, atas, funções ou outros registros vinculados devem ser inativados em Editar → Situação, preservando o histórico.</Text><Field label="Digite o nome completo para confirmar" value={confirmation} onChangeText={setConfirmation} editable={!busy}/></Editor>;
}
