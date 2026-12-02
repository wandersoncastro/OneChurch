import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument, PDFDict, PDFName, PrintScaling } from 'pdf-lib';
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
});

test('card printing uses the physical card dimensions and self-contained images',()=>{
  const html=cardPrintHtml(png,png);
  assert.match(html,/width:85\.6mm;height:53\.9mm/);
  assert.match(html,/@page\{size:A4/);
  assert.equal((html.match(/data:image\/png;base64,/g)||[]).length,2);
  assert.doesNotMatch(html,/https?:\/\//);
  assert.throws(()=>cardPrintHtml('https://example.com/image.png',png),/inválida/);
  assert.throws(()=>cardPrintHtml(png,'"><script>alert(1)</script>'),/inválida/);
});
