import type {MinuteEvent,ServiceMinute} from './minutes';
import {minutesHtml} from './minutes-html';
export async function printMinutes(event:MinuteEvent,congregation:string,doc:ServiceMinute){
 const frame=document.createElement('iframe');frame.title='Impressão da ata';frame.style.cssText='position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0';document.body.append(frame);
 try{await new Promise<void>((resolve,reject)=>{frame.onload=()=>resolve();frame.onerror=()=>reject(Error('Não foi possível abrir a impressão da ata.'));frame.srcdoc=minutesHtml(event,congregation,doc);});if(!frame.contentWindow)throw Error('Impressão indisponível.');frame.contentWindow.focus();frame.contentWindow.print();}finally{setTimeout(()=>frame.remove(),60000);}
}
