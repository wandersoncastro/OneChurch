// The official standalone bundle avoids tslib 1.x package-export interop in Metro.
import * as PdfLibBundle from 'pdf-lib/dist/pdf-lib.min.js';
const {PDFDocument,StandardFonts,rgb,PrintScaling}=PdfLibBundle.default||PdfLibBundle;

export const CARD_SIZE_MM={width:85.6,height:53.9};
const mm=value=>value*72/25.4;

export async function buildCardPdf(front,back){
  const pdf=await PDFDocument.create();
  pdf.setTitle('Carteirinha de membro · OneChurch');
  pdf.setCreator('OneChurch');
  pdf.catalog.getOrCreateViewerPreferences().setPrintScaling(PrintScaling.None);
  const page=pdf.addPage([mm(210),mm(297)]);
  const font=await pdf.embedFont(StandardFonts.Helvetica);
  const [frontImage,backImage]=await Promise.all([pdf.embedPng(front),pdf.embedPng(back)]);
  const width=mm(CARD_SIZE_MM.width),height=mm(CARD_SIZE_MM.height),left=mm(12),gap=0,top=mm(25);
  page.drawText('Carteirinha de membro - frente e verso',{x:left,y:page.getHeight()-mm(14),font,size:11,color:rgb(.15,.19,.27)});
  for(const [index,image] of [frontImage,backImage].entries()){
    const x=left+index*(width+gap),y=page.getHeight()-top-height;
    page.drawImage(image,{x,y,width,height});
    page.drawRectangle({x,y,width,height,borderColor:rgb(.8,.8,.8),borderWidth:.25});
  }
  page.drawText('Formato 85,6 x 53,9 mm. Imprima em tamanho real (100%), sem ajustar a pagina.',{x:left,y:page.getHeight()-top-height-mm(10),font,size:8,color:rgb(.35,.39,.45)});
  return pdf.save();
}

export function cardPrintHtml(front,back){
  // Only generated PNG data URLs are accepted; member data is already flattened into the image.
  if(![front,back].every(value=>/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value)))throw new Error('Imagem de carteirinha inválida.');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Carteirinha de membro</title><style>@page{size:A4;margin:12mm}body{margin:0;font-family:Arial,sans-serif;color:#253045}h1{font-size:14pt;margin:0 0 10mm}.cards{display:flex;gap:0}.cards img{width:85.6mm;height:53.9mm;display:block;outline:.2mm solid #ddd;print-color-adjust:exact;-webkit-print-color-adjust:exact}p{font-size:9pt;margin-top:10mm}</style></head><body><h1>Carteirinha de membro · Frente e verso</h1><div class="cards"><img src="${front}" alt="Frente"><img src="${back}" alt="Verso"></div><p>Formato 85,6 × 53,9 mm · Frente e verso unidos para dobrar · Escala 100%, sem ajustar à página.</p></body></html>`;
}
