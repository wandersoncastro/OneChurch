export const pushAvailable=false;
export function listenForPush(_onOpen:(congregationId:string)=>void){return ()=>{};}
export async function syncPush(_branches:string[]){}
export async function enablePush(_branches:string[]){throw Error('Use o aplicativo Android para ativar notificações neste aparelho.');}
export async function disablePush(){}
