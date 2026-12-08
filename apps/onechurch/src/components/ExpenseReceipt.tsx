import React,{useState} from 'react';
import {Text,View} from 'react-native';
import {client} from '../lib/supabase';
import {pickExpenseFile,useExpenseFile,uploadExpenseFile,openExpenseFile,type ExpenseFile} from '../lib/expense-files';
import {orgError} from '../lib/organization';
import {Button,Editor,ui} from './ui';
export function ExpenseFilePicker({file,onChange,disabled=false}:{file:ExpenseFile|null;onChange:(file:ExpenseFile|null)=>void;disabled?:boolean}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 async function pick(){setBusy(true);setError('');try{const selected=await pickExpenseFile();if(selected)onChange(selected);}catch(e){setError(orgError(e));}finally{setBusy(false);}}
 return <View style={{gap:9,marginBottom:16}}><Text style={ui.label}>Comprovante da despesa · opcional</Text><Text style={ui.muted}>{file?`${file.name} · ${(file.size/1024/1024).toFixed(2)} MB`:'Você pode salvar a despesa sem comprovante. Aceita PNG, JPEG, WebP ou PDF, até 10 MB.'}</Text><View style={ui.row}><Button title={file?'Trocar comprovante':'Selecionar comprovante'} secondary disabled={disabled||busy} onPress={pick}/>{file?<Button title="Remover seleção" secondary disabled={disabled||busy} onPress={()=>onChange(null)}/>:null}</View>{error?<Text style={ui.error}>{error}</Text>:null}</View>;
}
type Info={attachment:{path:string;filename:string;mime:string;size_bytes:number;created_at:string}|null;can_attach:boolean};
export function ExpenseReceiptAction({entryId}:{entryId:string}){
 const [open,setOpen]=useState(false),[info,setInfo]=useState<Info|null>(null),[file,setFile]=useExpenseFile(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function load(){setBusy(true);setError('');setOpen(true);try{const r=await client().rpc('expense_receipt_info',{p_entry:entryId});if(r.error)throw r.error;setInfo(r.data);}catch(e){setError(orgError(e));}finally{setBusy(false);}}
 async function save(){setBusy(true);setError('');try{if(!file)throw Error('Selecione o comprovante.');const data=await uploadExpenseFile(file);file.submitted=true;const r=await client().rpc('attach_expense_receipt',{p_entry:entryId,p_file:data});if(r.error)throw r.error;setFile(null);await load();}catch(e){setError(orgError(e));}finally{setBusy(false);}}
 async function view(){if(!info?.attachment)return;setBusy(true);setError('');try{await openExpenseFile(info.attachment.path);}catch(e){setError(orgError(e));}finally{setBusy(false);}}
 function close(){setOpen(false);setFile(null);setError('');}
 if(!/^[0-9a-f-]{36}$/i.test(entryId))return null;
 return <><Button title="Comprovante da despesa" secondary onPress={load} disabled={busy}/>{open?<Editor title="Comprovante da despesa" onClose={close} onSave={info?.can_attach?save:undefined} busy={busy} error={error}>{info?.attachment?<><Text style={ui.text}>{info.attachment.filename}</Text><Text style={ui.muted}>{info.attachment.mime==='application/pdf'?'PDF':'Imagem'} · {(info.attachment.size_bytes/1024/1024).toFixed(2)} MB · Anexado em {new Date(info.attachment.created_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'})}</Text><Button title="Abrir comprovante" disabled={busy} onPress={view}/><Text style={ui.muted}>O arquivo é privado e o link de acesso é temporário. O comprovante original é preservado, inclusive após um estorno.</Text></>:info?<><Text style={ui.text}>Esta despesa ainda não possui comprovante.</Text>{info.can_attach?<ExpenseFilePicker file={file} onChange={setFile} disabled={busy}/>:<Text style={ui.muted}>Só a tesouraria autorizada pode anexar, em uma competência aberta e antes do estorno. A despesa continua válida sem o arquivo.</Text>}</>:<Text style={ui.muted}>Consultando comprovante…</Text>}</Editor>:null}</>;
}
