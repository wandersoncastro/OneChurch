import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFDict, PDFName, PDFRawStream, decodePDFRawStream, PrintScaling } from 'pdf-lib';
import { buildCardPdf, CARD_SIZE_MM, cardPrintHtml } from '../apps/onechurch/src/lib/card-pdf.mjs';

const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aBz8AAAAASUVORK5CYII=';
test('member card PDF preserves front and back on one A4 page without print scaling',async()=>{
  const bytes=await buildCardPdf(png,png),pdf=await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(),1);
  const page=pdf.getPage(0);
  assert.ok(Math.abs(page.getWidth()-210*72/25.4)<.001);
  assert.ok(Math.abs(page.getHeight()-297*72/25.4)<.001);
  assert.equal(pdf.catalog.getOrCreateViewerPreferences().getPrintScaling(),PrintScaling.None);
  assert.equal(page.node.Resources().lookup(PDFName.of('XObject'),PDFDict).keys().length,2);
  assert.deepEqual(CARD_SIZE_MM,{width:85.6,height:53.9});
  const contents=page.node.Contents().asArray().map(ref=>Buffer.from(decodePDFRawStream(pdf.context.lookup(ref,PDFRawStream)).decode()).toString()).join('\n');
  const placements=[...contents.matchAll(/q\n([\s\S]*?)\nQ/g)].filter(([,block])=>/\/Image-\d+ Do/.test(block)).map(([,block])=>{
    let matrix=[1,0,0,1,0,0];
    for(const line of block.split('\n').filter(line=>line.endsWith(' cm'))){
      const [a,b,c,d,e,f]=matrix,[A,B,C,D,E,F]=line.split(' ').slice(0,6).map(Number);
      matrix=[a*A+c*B,b*A+d*B,a*C+c*D,b*C+d*D,a*E+c*F+e,b*E+d*F+f];
    }
    return matrix;
  });
  assert.equal(placements.length,2);
  assert.ok(Math.abs(placements[1][4]-(placements[0][4]+placements[0][0]))<.001,'the back starts exactly at the front edge for folding');
  assert.equal(placements[0][5],placements[1][5],'both faces share the same baseline');
});

test('card printing uses the physical card dimensions and self-contained images',()=>{
  const html=cardPrintHtml(png,png);
  assert.match(html,/width:85\.6mm;height:53\.9mm/);
  assert.match(html,/@page\{size:A4/);
  assert.match(html,/\.cards\{display:flex;gap:0\}/);
  assert.equal((html.match(/data:image\/png;base64,/g)||[]).length,2);
  assert.doesNotMatch(html,/https?:\/\//);
  assert.throws(()=>cardPrintHtml('https://example.com/image.png',png),/inválida/);
  assert.throws(()=>cardPrintHtml(png,'"><script>alert(1)</script>'),/inválida/);
});
