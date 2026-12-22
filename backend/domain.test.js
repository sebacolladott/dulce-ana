import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, fiscalTotals, localDate, validCuit } from './domain.js';
test('IVA, descuento y totales se calculan en centavos',()=>{
 const lines=calculate([{id:'p',qty:2}],[{id:'p',name:'Producto',price:12100,stock:3,vat:21}],10);
 assert.deepEqual(fiscalTotals(lines,1),{total:21780,net:18000,tax:3780,groups:[{id:5,base:18000,tax:3780}]});
 assert.deepEqual(fiscalTotals(lines,11),{total:21780,net:21780,tax:0,groups:[]});
});
test('no se puede eludir el stock repitiendo un producto',()=>{
 assert.throws(()=>calculate([{id:'p',qty:2},{id:'p',qty:2}],[{id:'p',stock:3,price:100,vat:21}]),/Stock/);
 assert.throws(()=>calculate([{id:'p',qty:-1}],[]),/Cantidad/);
});
test('fecha argentina y validación CUIT',()=>{
 assert.equal(localDate(new Date('2026-11-12T02:00:00Z')),'2026-11-11');
 assert.equal(validCuit('20123456786'),true);
 assert.equal(validCuit('20123456789'),false);
});
test('importe libre conserva IVA, cantidad y descuento sin inventar stock',()=>{
 const lines=calculate([{id:'manual-1',manual:true,name:'Varios',price:12100,qty:3,vat:21}],[],10);
 assert.equal(lines[0].total,32670);assert.equal(fiscalTotals(lines,1).tax,5670);
 assert.throws(()=>calculate([{id:'manual-1',manual:true,name:'Varios',price:-1,qty:1,vat:21}],[]),/inválido/);
});
