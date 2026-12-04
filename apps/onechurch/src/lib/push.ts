import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import {AppState,Platform} from 'react-native';
import {client} from './supabase';
const projectId=Constants.expoConfig?.extra?.eas?.projectId as string|undefined;
export const pushAvailable=Boolean(Platform.OS==='android'&&projectId&&process.env.EXPO_PUBLIC_PUSH_ENABLED==='true');
if(pushAvailable)Notifications.setNotificationHandler({handleNotification:async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:true,shouldSetBadge:false})});
export function listenForPush(onOpen:(congregationId:string)=>void){
  if(!pushAvailable)return ()=>{};
  let live=true;
  const open=async(response:Notifications.NotificationResponse|null)=>{if(!response||!live)return;const id=response.notification.request.identifier;const branch=response.notification.request.content.data?.congregationId;if(typeof branch!=='string'||!/^[a-f0-9-]{36}$/i.test(branch))return;if(await AsyncStorage.getItem('onechurch.last-push-open')===id||!live)return;await AsyncStorage.setItem('onechurch.last-push-open',id);if(live)onOpen(branch);};
  const sync=async()=>{try{const branches=JSON.parse(await AsyncStorage.getItem('onechurch.followed-congregations.v1')||'[]');if(Array.isArray(branches))await syncPush(branches.filter(b=>typeof b==='string'));}catch{/* Retry on the next foreground transition; never log device capabilities. */}};
  const listener=Notifications.addNotificationResponseReceivedListener(r=>{void open(r).catch(()=>{});});
  const tokenListener=Notifications.addPushTokenListener(()=>{void sync();});
  const foreground=AppState.addEventListener('change',s=>{if(s==='active')void sync();});
  void Notifications.getLastNotificationResponseAsync().then(open).catch(()=>{});void sync();
  return ()=>{live=false;listener.remove();tokenListener.remove();foreground.remove();};
}
type Registration={id:string;secret:string;token:string;enabled:boolean};
const key='onechurch.push-device.v1';
async function read():Promise<Registration|null>{const raw=await AsyncStorage.getItem(key);return raw?JSON.parse(raw):null;}
async function register(device:Registration,branches:string[]){const {error}=await client().functions.invoke('push-register',{body:{id:device.id,secret:device.secret,token:device.token,congregations:branches,active:device.enabled}});if(error)throw Error('Não foi possível atualizar as notificações. Tente novamente.');await AsyncStorage.setItem(key,JSON.stringify(device));}
export async function syncPush(branches:string[]){const stored=await read();if(!stored?.enabled||!pushAvailable)return;if(!(await Notifications.getPermissionsAsync()).granted){await register({...stored,enabled:false},[]);return;}const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;await register({...stored,token},branches);}
export async function enablePush(branches:string[]){
  if(!pushAvailable)throw Error('As notificações ainda não estão disponíveis nesta versão.');
  if(!Device.isDevice)throw Error('Ative as notificações em um aparelho físico.');
  if(!branches.length)throw Error('Siga uma congregação primeiro.');
  if(Platform.OS==='android')await Notifications.setNotificationChannelAsync('agenda',{name:'Agenda da igreja',importance:Notifications.AndroidImportance.DEFAULT});
  let permission=await Notifications.getPermissionsAsync();if(!permission.granted)permission=await Notifications.requestPermissionsAsync();
  if(!permission.granted)throw Error('Permita as notificações nas configurações do aparelho para receber os avisos.');
  const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
  const existing=await read();const bytes=Crypto.getRandomBytes(32);const secret=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
  // Persist capability before networking so an interrupted request can be retried.
  const device={id:existing?.id||Crypto.randomUUID(),secret:existing?.secret||secret,token,enabled:true};
  await AsyncStorage.setItem(key,JSON.stringify({...device,enabled:false}));await register(device,branches);
}
export async function disablePush(){const stored=await read();if(stored)await register({...stored,enabled:false},[]);}
