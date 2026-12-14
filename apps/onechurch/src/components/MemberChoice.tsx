import React from 'react';
import type {OrgPerson} from '../lib/organization';
import {DatabaseSelect} from './DatabaseSelect';
export function MemberChoice({label='Membro',value,onChange,congregation='',active=true,disabled=false}:{label?:string;value:string;onChange:(id:string,person?:OrgPerson)=>void;congregation?:string;active?:boolean;disabled?:boolean}){
 return <DatabaseSelect<OrgPerson> kind="member_options" label={label} value={value} onChange={onChange} filter={{congregation,...(active?{active:true}:{})}} lookupFilter={{}} disabled={disabled}/>;
}
