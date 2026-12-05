export type ChurchEvent={id:string;department_id?:string|null;congregation_id:string;series_id:string|null;title:string;public_description:string;internal_notes:string;location:string;starts_at:string;ends_at:string;porters_needed:number;status:'scheduled'|'cancelled';is_published:boolean;show_leader:boolean};
export type Assignment={id:string;event_id:string;role:'dirigente'|'substituto'|'portaria';planned_member_id:string;actual_member_id:string|null;status:'pending'|'confirmed'|'completed'|'absent';completed_at:string|null};
export type AssignmentHistory={id:string;assignment_id:string;previous_member_id:string|null;member_id:string|null;status:string;reason:string;changed_at:string};
export type PublicEvent={id:string;department_name?:string|null;congregation_id:string;congregation_name:string;title:string;description:string;location:string;starts_at:string;ends_at:string;status:'scheduled'|'cancelled';leader_name:string|null};
export const assignmentRoles={dirigente:'Dirigente',substituto:'Dirigente substituto',portaria:'Portaria'};
export const assignmentStatuses={pending:'Pendente',confirmed:'Confirmado',completed:'Realizado',absent:'Falta'};
export const eventDate=(value:string)=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',dateStyle:'medium'}).format(new Date(value));
export const eventTime=(value:string)=>new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Sao_Paulo',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
export function eventLocalDate(value:string){const parts=new Intl.DateTimeFormat('en',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));const get=(name:string)=>parts.find(p=>p.type===name)?.value;return `${get('year')}-${get('month')}-${get('day')}`;}
export const agendaError=(error:unknown)=>String((error as {message?:string})?.message||'Não foi possível atualizar a agenda.');
