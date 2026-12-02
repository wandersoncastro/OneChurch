const units=['zero','um','dois','três','quatro','cinco','seis','sete','oito','nove'];
const teens=['dez','onze','doze','treze','quatorze','quinze','dezesseis','dezessete','dezoito','dezenove'];
const tens=['','','vinte','trinta','quarenta','cinquenta','sessenta','setenta','oitenta','noventa'];
const hundreds=['','cento','duzentos','trezentos','quatrocentos','quinhentos','seiscentos','setecentos','oitocentos','novecentos'];
function underThousand(n){
  if(n<10)return units[n];
  if(n<20)return teens[n-10];
  if(n<100)return tens[Math.floor(n/10)]+(n%10?' e '+units[n%10]:'');
  if(n===100)return 'cem';
  return hundreds[Math.floor(n/100)]+(n%100?' e '+underThousand(n%100):'');
}
function integerWords(n){
  if(n<1000)return underThousand(n);
  const scales=[[1_000_000_000,'bilhão','bilhões'],[1_000_000,'milhão','milhões'],[1000,'mil','mil']];
  const [scale,singular,plural]=scales.find(([value])=>n>=value);
  const count=Math.floor(n/scale),rest=n%scale;
  const prefix=scale===1000?(count===1?'mil':underThousand(count)+' mil'):integerWords(count)+' '+(count===1?singular:plural);
  return prefix+(rest?(rest<100||rest%100===0?' e ':', ')+integerWords(rest):'');
}
export function currencyWords(cents){
  if(!Number.isSafeInteger(cents)||cents<0||cents>999999999999)throw new Error('Valor fora do limite.');
  const reais=Math.floor(cents/100),fraction=cents%100,parts=[];
  if(reais||!fraction)parts.push(integerWords(reais)+(reais>=1_000_000&&reais%1_000_000===0?' de reais':reais===1?' real':' reais'));
  if(fraction)parts.push(integerWords(fraction)+(fraction===1?' centavo':' centavos'));
  return parts.join(' e ');
}
