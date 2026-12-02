import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
export type CardRef=RefObject<ComponentRef<typeof View>|null>;
export type CardExport={front:string;back:string;pdf:Uint8Array;filename:string;cards?:{front:string;back:string}[]};
export function cardFilename(name:string){return 'carteirinha-'+(name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,70)||'membro')+'.pdf';}
