import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currencyWords } from '../apps/onechurch/src/lib/currency.mjs';
test('receipt currency uses exact Brazilian reais and centavos',()=>{assert.equal(currencyWords(10001),'cem reais e um centavo');assert.equal(currencyWords(1),'um centavo');assert.equal(currencyWords(100000000),'um milhão de reais');assert.throws(()=>currencyWords(-1));});
