import React from 'react';
import {DatabaseSelect,type SelectRecord} from './DatabaseSelect';
export function RecordChoice<T extends SelectRecord>(props:{kind:string;label:string;value:string;onChange:(id:string,row?:T)=>void;filter?:Record<string,unknown>;disabled?:boolean}){
 return <DatabaseSelect<T> {...props}/>;
}
