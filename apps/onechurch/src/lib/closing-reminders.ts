import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import {Platform} from 'react-native';
import {nextClosingDates} from './closing-dates.mjs';
const key='onechurch.month-closing-reminders.v1',prefix='onechurch-month-close-';
export const closingRemindersAvailable=Platform.OS==='android'||Platform.OS==='ios';
let queue:Promise<void>=Promise.resolve();
function serial<T>(fn:()=>Promise<T>){const result=queue.then(fn);queue=result.then(()=>{},()=>{});return result;}
async function clear(){
 const requests=await Notifications.getAllScheduledNotificationsAsync();
 for(const request of requests)if(request.identifier.startsWith(prefix))await Notifications.cancelScheduledNotificationAsync(request.identifier);
 await AsyncStorage.removeItem(key);
}
async function schedule(owner:string){
 const requests=await Notifications.getAllScheduledNotificationsAsync(),existing=new Set(requests.map(r=>r.identifier)),desired=nextClosingDates(),created:string[]=[];
 try{
  for(const item of desired){const identifier=prefix+item.key;if(existing.has(identifier))continue;
   await Notifications.scheduleNotificationAsync({identifier,content:{title:'OneChurch · Fechamento mensal',body:'Primeiro sábado: confira o fechamento do mês anterior e a abertura do próximo. Se já conferiu, nenhuma ação está pendente.',data:{type:'month_closing'},sound:'default'},trigger:{type:Notifications.SchedulableTriggerInputTypes.DATE,date:item.date,channelId:'accounting-reminders'}});created.push(identifier);
  }
  const wanted=new Set(desired.map(d=>prefix+d.key));for(const r of requests)if(r.identifier.startsWith(prefix)&&!wanted.has(r.identifier))await Notifications.cancelScheduledNotificationAsync(r.identifier);
  await AsyncStorage.setItem(key,owner);return {enabled:true,next:desired[0]?.date.toISOString()||null};
 }catch(e){for(const id of created)await Notifications.cancelScheduledNotificationAsync(id).catch(()=>{});throw e;}
}
export function disableClosingReminders(){return serial(clear);}
async function enable(owner:string){
 if(!closingRemindersAvailable)throw Error('Ative os lembretes pelo aplicativo Android ou iOS.');
 if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('accounting-reminders',{name:'Fechamento mensal',importance:Notifications.AndroidImportance.DEFAULT});
 let permission=await Notifications.getPermissionsAsync();if(!permission.granted)permission=await Notifications.requestPermissionsAsync();
 if(!permission.granted)throw Error('Permita as notificações do OneChurch nas configurações do aparelho para receber o lembrete.');
 return schedule(owner);
}
async function sync(owner:string){
 const previous=await AsyncStorage.getItem(key);if(previous!==owner){if(previous)await clear();return {enabled:false,next:null};}
 if(!(await Notifications.getPermissionsAsync()).granted){await clear();return {enabled:false,next:null};}
 return schedule(owner);
}
export function enableClosingReminders(owner:string){return serial(()=>enable(owner));}
export function syncClosingReminders(owner:string){return serial(()=>sync(owner));}
export function listenForClosingReminder(onOpen:()=>void){
 let live=true;async function open(response:Notifications.NotificationResponse|null){if(!live||response?.notification.request.content.data?.type!=='month_closing')return;
  const id=response.notification.request.identifier;if(await AsyncStorage.getItem(key+'.last-open')===id||!live)return;await AsyncStorage.setItem(key+'.last-open',id);if(live)onOpen();}
 const listener=Notifications.addNotificationResponseReceivedListener(r=>{void open(r).catch(()=>{});});void Notifications.getLastNotificationResponseAsync().then(open).catch(()=>{});
 return()=>{live=false;listener.remove();};
}
