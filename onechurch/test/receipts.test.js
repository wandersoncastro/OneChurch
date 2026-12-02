import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currencyWords } from '../public/receipts.js';
test('valor por extenso em português mantém reais e centavos exatos',()=>{
  for(const [cents,expected] of [[0,'zero reais'],[1,'um centavo'],[99,'noventa e nove centavos'],[100,'um real'],[101,'um real e um centavo'],[10000,'cem reais'],[10001,'cem reais e um centavo'],[100000,'mil reais'],[101000,'mil e dez reais'],[100000000,'um milhão de reais'],[100000001,'um milhão de reais e um centavo'],[200000000000,'dois bilhões de reais']])assert.equal(currencyWords(cents),expected);
  for(const value of [-1,1.5,NaN,1_000_000_000_000])assert.throws(()=>currencyWords(value));
});
