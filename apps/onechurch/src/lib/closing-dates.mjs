// Calendar reminders use Brasília time, independently of the device timezone.
export function nextClosingDates(now=new Date(),count=12){
 const local=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'numeric'}).formatToParts(now);
 const year=Number(local.find(p=>p.type==='year')?.value),month=Number(local.find(p=>p.type==='month')?.value)-1;
 const dates=[];
 for(let n=0;dates.length<count&&n<count+2;n++){
  const start=new Date(Date.UTC(year,month+n,1)),day=1+(6-start.getUTCDay()+7)%7;
  const target=Date.UTC(start.getUTCFullYear(),start.getUTCMonth(),day,9);let timestamp=target;
  for(let attempt=0;attempt<2;attempt++){
   const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',hourCycle:'h23'}).formatToParts(new Date(timestamp));
   const get=type=>Number(parts.find(p=>p.type===type)?.value);
   const offset=Date.UTC(get('year'),get('month')-1,get('day'),get('hour'),get('minute'),get('second'))-timestamp;
   timestamp=target-offset;
  }
  if(timestamp>now.getTime())dates.push({key:`${start.getUTCFullYear()}-${String(start.getUTCMonth()+1).padStart(2,'0')}`,date:new Date(timestamp)});
 }
 return dates;
}
