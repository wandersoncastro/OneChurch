import type { Entry } from '../types';
export const money = (cents: number) => new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
export const today = () => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export function parseCents(raw: string) {
  const normalized=raw.trim().replace(',','.');
  if(!/^\d+(\.\d{1,2})?$/.test(normalized)) throw new Error('Informe o valor sem separador de milhar e com até duas casas decimais.');
  const [whole,fraction='']=normalized.split('.');const cents=Number(whole)*100+Number(fraction.padEnd(2,'0'));
  if(!Number.isSafeInteger(cents)||cents<1||cents>999999999999)throw new Error('Informe um valor positivo dentro do limite.');
  return cents;
}
export function csv(entries: Entry[],names: Map<string,string>) {
  const escape=(value: unknown)=>{let text=String(value??'');if(/^[=+\-@\t\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};
  return '\uFEFF'+[['Número','Data','Tipo','Congregação','Departamento','Membro','Descrição','Valor (R$)','Situação'],...entries.map(e=>[e.receipt_number,e.date,e.kind,names.get(e.congregation_id),names.get(e.department_id||''),names.get(e.member_id||''),e.description,(e.amount_cents/100).toFixed(2).replace('.',','),e.voided_at?'Estornado':'Válido'])].map(row=>row.map(escape).join(';')).join('\r\n');
}
