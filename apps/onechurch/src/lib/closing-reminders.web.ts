export const closingRemindersAvailable=false;
export async function disableClosingReminders(){}
export async function enableClosingReminders(_owner:string):Promise<{enabled:boolean;next:string|null}>{throw Error('Ative os lembretes pelo aplicativo Android ou iOS.');}
export async function syncClosingReminders(_owner:string):Promise<{enabled:boolean;next:string|null}>{return {enabled:false,next:null};}
export function listenForClosingReminder(_onOpen:()=>void){return()=>{};}
