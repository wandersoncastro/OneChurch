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
export function fileDataUrl(file){
  if(!file)return Promise.resolve('');
  if(!['image/png','image/jpeg','image/webp'].includes(file.type))return Promise.reject(new Error('Use uma imagem PNG, JPEG ou WebP.'));
  if(file.size>1024*1024)return Promise.reject(new Error('A imagem deve ter no máximo 1 MB.'));
  return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Não foi possível ler a imagem.'));reader.readAsDataURL(file);});
}
async function loadImage(src){const image=new Image();image.src=src;await image.decode();return image;}
export async function signatureDataUrl(file){
  const data=await fileDataUrl(file);if(!data)return '';
  const image=await loadImage(data);
  if(image.naturalWidth*image.naturalHeight>25_000_000)throw new Error('Reduza as dimensões da assinatura para até 25 megapixels.');
  // Remove empty margins so the handwriting fits the signature box without distortion.
  const scale=Math.min(1,1600/image.naturalWidth,800/image.naturalHeight);
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);let left=canvas.width,right=-1,top=canvas.height,bottom=-1;
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const i=(y*canvas.width+x)*4;const [r,g,b,a]=pixels.data.subarray(i,i+4);if(a>30&&Math.min(r,g,b)<225){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}if(r>245&&g>245&&b>245)pixels.data[i+3]=0;}
  if(right<left)throw new Error('Não foi encontrado um traço de assinatura nesta imagem.');
  ctx.putImageData(pixels,0,0);const output=document.createElement('canvas');output.width=right-left+9;output.height=bottom-top+9;
  output.getContext('2d').drawImage(canvas,left,top,right-left+1,bottom-top+1,4,4,right-left+1,bottom-top+1);
  const result=output.toDataURL('image/png');if(result.length>1_400_000)throw new Error('Reduza o tamanho da assinatura.');return result;
}
export async function renderReceiptPng(receipt){
  const canvas=document.createElement('canvas');canvas.width=1000;canvas.height=2400;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,1000,2400);
  const margin=70,width=860;
  ctx.fillStyle='#e96722';ctx.fillRect(0,0,1000,14);
  const logo=await loadImage('/assets/slide1_pic1.png');
  const logoScale=Math.min(760/logo.naturalWidth,175/logo.naturalHeight);const lw=logo.naturalWidth*logoScale,lh=logo.naturalHeight*logoScale;
  ctx.drawImage(logo,(1000-lw)/2,45,lw,lh);
  ctx.textAlign='center';ctx.fillStyle='#172033';ctx.font='bold 36px Arial';ctx.fillText('Comprovante de Dízimo',500,270);
  ctx.fillStyle='#667085';ctx.font='22px Arial';ctx.fillText('ID: '+String(receipt.id).padStart(6,'0'),500,310);
  ctx.strokeStyle='#e1e4e9';ctx.beginPath();ctx.moveTo(margin,345);ctx.lineTo(930,345);ctx.stroke();
  ctx.textAlign='left';let y=390;
  function wrap(text,maxWidth,font){ctx.font=font;const words=String(text).split(/\s+/),lines=[];let line='';for(const word of words){if(ctx.measureText(word).width>maxWidth){if(line){lines.push(line);line='';}let segment='';for(const character of word){if(segment&&ctx.measureText(segment+character).width>maxWidth){lines.push(segment);segment='';}segment+=character;}line=segment;}else if(line&&ctx.measureText(line+' '+word).width>maxWidth){lines.push(line);line=word;}else line+=(line?' ':'')+word;}if(line)lines.push(line);return lines;}
  function field(label,value){ctx.fillStyle='#667085';ctx.font='20px Arial';ctx.fillText(label,margin,y);y+=34;ctx.fillStyle='#172033';for(const line of wrap(value,width,'26px Arial')){ctx.fillText(line,margin,y);y+=34;}y+=22;}
  field('Nome',receipt.member_name);field('Igreja',receipt.congregation_name);field('Data',receipt.date.slice(0,10).split('-').reverse().join('/'));
  ctx.fillStyle='#fff4e9';ctx.fillRect(margin,y-12,width,88);ctx.fillStyle='#172033';ctx.font='bold 34px Arial';ctx.fillText('Valor: '+new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(receipt.amount_cents/100),margin+24,y+43);y+=115;
  field('Valor por extenso',currencyWords(receipt.amount_cents));
  // Size the final receipt around the text, including unusually long names.
  const requiredHeight=Math.max(1300,y+310);
  if(requiredHeight!==canvas.height){const copy=document.createElement('canvas');copy.width=1000;copy.height=canvas.height;copy.getContext('2d').drawImage(canvas,0,0);canvas.height=requiredHeight;ctx.fillStyle='#fff';ctx.fillRect(0,0,1000,requiredHeight);ctx.drawImage(copy,0,0);}
  const signature=await loadImage(receipt.treasurer_signature);const box={x:250,y:canvas.height-265,w:500,h:105};
  const ratio=Math.min(box.w/signature.naturalWidth,box.h/signature.naturalHeight);const sw=signature.naturalWidth*ratio,sh=signature.naturalHeight*ratio;
  ctx.drawImage(signature,box.x+(box.w-sw)/2,box.y+(box.h-sh)/2,sw,sh);
  ctx.strokeStyle='#667085';ctx.beginPath();ctx.moveTo(230,box.y+box.h+8);ctx.lineTo(770,box.y+box.h+8);ctx.stroke();
  ctx.textAlign='center';ctx.fillStyle='#172033';ctx.font='22px Arial';ctx.fillText('Assinatura do Tesoureiro',500,box.y+box.h+43);
  const name=receipt.treasurer_name;let size=20;ctx.font='20px Arial';while(size>10&&ctx.measureText(name).width>800){ctx.font=`${--size}px Arial`;}ctx.fillStyle='#667085';ctx.fillText(name,500,box.y+box.h+75);
  ctx.font='16px Arial';ctx.fillText('Documento gerado a partir do lançamento registrado no OneChurch.',500,canvas.height-35);
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Não foi possível gerar a imagem.')),'image/png'));
}
