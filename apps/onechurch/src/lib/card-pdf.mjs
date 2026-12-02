// The official standalone bundle avoids tslib 1.x package-export interop in Metro.
import * as PdfLibBundle from 'pdf-lib/dist/pdf-lib.min.js';
const {PDFDocument,StandardFonts,rgb,PrintScaling}=PdfLibBundle.default||PdfLibBundle;

export const CARD_SIZE_MM={width:85.6,height:53.9};
const mm=value=>value*72/25.4;

export async function buildCardPdf(front,back){return buildCardsPdf([{front,back}]);}

function validateCards(cards){
  if(!Array.isArray(cards)||cards.length<1||cards.length>5)throw new Error('Selecione de 1 a 5 membros por folha A4.');
}

export async function buildCardsPdf(cards){
  validateCards(cards);
  const pdf=await PDFDocument.create();
  pdf.setTitle('Carteirinha de membro · OneChurch');
  pdf.setCreator('OneChurch');
  pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const page=pdf.addPage([mm(210),mm(297)]);
  const font=await pdf.embedFont(StandardFonts.Helvetica);
  const width=mm(CARD_SIZE_MM.width),height=mm(CARD_SIZE_MM.height),left=mm(19.4),top=mm(12);
  for(const [row,card] of cards.entries()){
    const images=await Promise.all([pdf.embedPng(card.front),pdf.embedPng(card.back)]);
    for(const [index,image] of images.entries()){
      const x=left+index*width,y=page.getHeight()-top-row*(height+mm(1))-height;
      page.drawImage(image,{x,y,width,height});
      page.drawRectangle({x,y,width,height,borderColor:rgb(.8,.8,.8),borderWidth:.25});
    }
  }
  page.drawText('A4 - Tamanho real (100%). Recorte cada par e dobre ao meio.',{x:left,y:mm(7),font,size:8,color:rgb(.35,.39,.45)});
  return pdf.save();
}

export function cardPrintHtml(front,back){return cardsPrintHtml([{front,back}]);}
export function cardsPrintHtml(cards){
  validateCards(cards);
  // Only generated PNG data URLs are accepted; member data is already flattened into the image.
  if(!cards.flatMap(card=>[card.front,card.back]).every(value=>/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value)))throw new Error('Imagem de carteirinha inválida.');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Carteirinhas</title><style>@page{size:A4;margin:12mm 19.4mm 10mm}body{margin:0;font-family:Arial,sans-serif}.cards{display:flex;gap:0}.cards{margin-bottom:1mm;break-inside:avoid}.cards img{width:85.6mm;height:53.9mm;display:block;outline:.2mm solid #ddd;print-color-adjust:exact;-webkit-print-color-adjust:exact}p{font-size:8pt;margin:3mm 0 0}</style></head><body>${cards.map(card=>`<div class="cards"><img src="${card.front}" alt="Frente"><img src="${card.back}" alt="Verso"></div>`).join('')}</body></html>`;
}
