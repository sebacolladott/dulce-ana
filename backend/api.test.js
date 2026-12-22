import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp,rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { defaultTicketLayout } from './ticket-layout.js';
test('devoluciones y anulaciones internas',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'pan-test-'));
 let child;
 const start=async()=>{
  child=spawn(process.execPath,[process.env.PAN_TEST_BUNDLE?'runtime/server.cjs':'index.js'],{env:{...process.env,PAN_PORT:'38476',PAN_DATA_DIR:dir,ARCA_CERT_PATH:'',ARCA_KEY_PATH:''},stdio:['ignore','pipe','pipe']});
  await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);child.once('exit',code=>reject(new Error(`Server exited ${code}`)));});
 };
 const stop=()=>child.exitCode!==null||child.signalCode!==null?Promise.resolve():new Promise(resolve=>{child.once('exit',resolve);child.kill();});
 const api=async(endpoint,body,expected=200)=>{const r=await fetch('http://127.0.0.1:38476/api'+endpoint,{method:body===undefined?'GET':'POST',headers:{'X-Pan-Client':'desktop','Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});assert.equal(r.status,expected,await r.clone().text());return r.json();};
 try {
  await start();
  const product=await api('/products',{name:'Refund item',sku:'REFD',category:'General',price:1000,stock:5,vat:21});
  await api('/shifts/open',{opening:0});
  const sale=await api('/sales',{id:'refund-sale-001',items:[{id:product.id,qty:2}],payment:'Efectivo',mode:'internal',type:11,discount:0,received:2000});
  await api(`/sales/${sale.id}/refund`,{items:[{id:product.id,qty:2},{id:product.id,qty:2}]},400);
  await api(`/sales/${sale.id}/refund`,{reason:'Devolución por defecto'});
  await api(`/sales/${sale.id}/refund`,{},400);
  await api(`/sales/${sale.id}/cancel`,{},400);
  let state=await api('/state');assert.equal(state.products.find(p=>p.id===product.id).stock,5);assert.equal(state.sales.find(s=>s.parentId===sale.id)?.status,'refunded');
  const second=await api('/sales',{id:'cancel-sale-001',items:[{id:product.id,qty:1}],payment:'Efectivo',mode:'internal',type:11,discount:0,received:1000});
  await api(`/sales/${second.id}/cancel`,{reason:'Anulación manual'});
  state=await api('/state');assert.equal(state.sales.find(s=>s.id===second.id).status,'cancelled');assert.equal(state.products.find(p=>p.id===product.id).stock,5);
  const third=await api('/sales',{id:'previous-shift-sale',items:[{id:product.id,qty:1}],payment:'Efectivo',mode:'internal',type:11,discount:0,received:1000});
  const oldClose=await api('/shifts/close',{counted:1000});assert.equal(oldClose.expected,1000);
  await api('/sales/'+third.id+'/refund',{},400);
  const next=await api('/shifts/open',{opening:2000});
  await api('/sales/'+third.id+'/cancel',{},400);
  const returned=await api('/sales/'+third.id+'/refund',{});assert.equal(returned.shiftId,next.id);assert.equal(returned.total,-1000);
  const nextClose=await api('/shifts/close',{counted:1000});assert.equal(nextClose.expected,1000);
  state=await api('/state');assert.equal(state.shifts.find(s=>s.id===oldClose.id).expected,1000);
  const weighed = await api('/products', {
    name: 'Pan por kilo', sku: 'PAN-KG', barcode: '2000000000008',
    unit: 'kg', price: 100, stock: 2.005, vat: 21,
  });
  const untracked = await api('/products', {
    name: 'Bolsa sin inventario', sku: 'BOLSA', unit: 'bag',
    price: 100, stockTracked: false, vat: 21,
  });
  await api('/products', { ...untracked, sku: weighed.barcode }, 400);
  const locked = await api('/products', { ...weighed, barcodeLocked: true });
  assert.equal(locked.barcodeLocked, true);
  await api('/products', { ...locked, barcode: '2000000000015' }, 400);
  const unlocked = await api('/products', { ...locked, barcodeLocked: false, barcode: '2000000000015' });
  assert.equal(unlocked.barcode, '2000000000015');
  await api('/products', { ...unlocked, barcodeLocked: true });

  await api('/shifts/open', { opening: 0 });
  const sell = (id, items, expected = 200) => api('/sales', {
    id, items, payment: 'Efectivo', mode: 'internal', type: 11, received: 1000,
  }, expected);
  await sell('invalid-quantity', [{ id: untracked.id, qty: 0.5 }], 400);
  await sell('invalid-precision', [{ id: weighed.id, qty: 0.0005 }], 400);
  await sell('insufficient-fraction', [{ id: weighed.id, qty: 2.006 }], 400);
  const combined = await sell('weighed-no-stock', [
    { id: weighed.id, qty: 0.205 }, { id: weighed.id, qty: 0.8 },
    { id: untracked.id, qty: 1 },
  ]);
  assert.equal(combined.total, 201);
  assert.equal(combined.lines[0].qty, 1.005);
  assert.equal(combined.lines[0].unit, 'kg');
  assert.equal(combined.lines[1].stockTracked, false);
  state = await api('/state');
  assert.equal(state.products.find(p => p.id === weighed.id).stock, 1);
  assert.equal(state.products.find(p => p.id === untracked.id).stock, 0);
  await api(`/sales/${combined.id}/refund`, { items: [{ id: weighed.id, qty: 0.205 }] });
  state = await api('/state');
  assert.equal(state.products.find(p => p.id === weighed.id).stock, 1.205);
  await api('/shifts/close', { counted: 180 });
  const shift = await api('/shifts/open', { opening: 100 });
  const rule = { id: 'fixture-promo', name: 'Dos por quince', items: [{ id: product.id, qty: 2 }], price: 1500 };
  await api('/pricing', { promotions: [rule] });
  const purchase = { id: 'promotion-sale-001', shiftId: shift.id, items: [{ id: product.id, qty: 2 }], payment: 'Efectivo', mode: 'internal', type: 11, received: 1500 };
  await api('/sales', { ...purchase, pricingQuote: { total: 2000, applied: [] } }, 400);
  const promoted = await api('/sales', { ...purchase, pricingQuote: { total: 1500, applied: [{ id: rule.id, name: rule.name, savings: 500, count: 1 }] } });
  assert.equal(promoted.total, 1500);
  assert.equal(promoted.lines[0].tax, 260);
  const promoRefund = await api('/sales/' + promoted.id + '/refund', {});
  assert.equal(promoRefund.total, -1500);
  await api('/shifts/movements', { shiftId: shift.id, type: 'retiro', amount: 50, reason: 'Retiro de prueba' });
  await api('/shifts/close', { counted: 40 });
  const cashReport = await api('/cash-report?date=' + promoted.date);
  const shiftDetail = cashReport.shifts.find(item => item.id === shift.id);
  assert.equal(shiftDetail.expected.Efectivo, 50);
  assert.equal(shiftDetail.counted.Efectivo, 40);
  assert.equal(shiftDetail.entries.length, 2);
  assert.equal(cashReport.withdrawals, 50);
  assert.equal(cashReport.variance, -10);
  const exported = await api('/export');
  assert.equal((await api('/backups/preview', { backup: exported })).counts.product, 3);
  await stop();
 } finally {if(child&&child.exitCode===null)await stop();await rm(dir,{recursive:true,force:true});}
});

test('venta, persistencia, idempotencia, stock, caja y bloqueo fiscal',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'pan-test-'));
 const legacy={id:'main',width:80,fontSize:12,title:'Diseño anterior',header:'',footer:'Pie anterior',contact:'',logo:'',showCustomer:true,showSku:false};
 const seed=new DatabaseSync(path.join(dir,'pan.sqlite'));
 seed.exec('CREATE TABLE records (kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(kind,id))');
 seed.prepare('INSERT INTO records VALUES (?,?,?)').run('ticket','main',JSON.stringify(legacy));seed.close();

 let child;
 const start=async()=>{
  child=spawn(process.execPath,[process.env.PAN_TEST_BUNDLE?'runtime/server.cjs':'index.js'],{env:{...process.env,PAN_PORT:'38474',PAN_DATA_DIR:dir,ARCA_CERT_PATH:'',ARCA_KEY_PATH:''},stdio:['ignore','pipe','pipe']});
  await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);child.once('exit',code=>reject(new Error(`Server exited ${code}`)));});
 };
 const stop=()=>child.exitCode!==null||child.signalCode!==null?Promise.resolve():new Promise(resolve=>{child.once('exit',resolve);child.kill();});
 const api=async(endpoint,body,expected=200)=>{
  const r=await fetch('http://127.0.0.1:38474/api'+endpoint,{method:body===undefined?'GET':'POST',headers:{'X-Pan-Client':'desktop','Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
  assert.equal(r.status,expected,await r.clone().text());return r.json();
 };
 try {
  await start();
  const migrated=await api('/state');assert.equal(migrated.ticketDesigns.internal.title,'Diseño anterior');assert.equal(migrated.ticketDesigns.fiscal.title,'Diseño anterior');
  const p=await api('/products',{name:'Pan de prueba',sku:'TEST',category:'General',price:12100,stock:10,vat:21});
  await api('/shifts/open',{opening:10000});
  const sale={id:'test-sale-1234567',items:[{id:p.id,qty:2}],payment:'Efectivo',mode:'internal',type:11,discount:10};
  const s=await api('/sales',sale);assert.equal(s.total,21780);assert.equal(s.status,'internal');
  await api('/sales',sale);
  let state=await api('/state');assert.equal(state.products[0].stock,8);assert.equal(state.sales.length,1);
  await api('/sales',{...sale,id:'stock-test-12345',items:[{id:p.id,qty:9}]},400);
  await api('/sales',{...sale,id:'fiscal-test-12345',mode:'fiscal'},400);
  state=await api('/state');assert.equal(state.products[0].stock,8);assert.equal(state.sales.length,1);
  const close=await api('/shifts/close',{counted:31780});assert.equal(close.expected,31780);
  await api('/shifts/open',{opening:0});
  const design={width:58,fontSize:11,title:'Mi tienda',header:'Bienvenidos',footer:'Gracias',contact:'',logo:'',showCustomer:true,showSku:true};
  const layout=defaultTicketLayout(design);
  layout.blocks.reverse();
  layout.blocks.find(({id})=>id==='customer').visible=false;
  layout.blocks.push({id:'text-1',visible:true,label:'Horario',body:'Lunes a sábado',align:'center',scale:'normal',bold:false,separator:false});
  await api('/ticket',{...design,layout});
  await api('/ticket',{...design,layout:{...layout,blocks:[...layout.blocks,layout.blocks[0]]}},400);
  await api('/ticket',{...design,width:90},400);await api('/ticket',{...design,logo:'data:image/svg+xml;base64,AAAA'},400);
  await api('/ticket',{...design,profile:'other'},400);
  await api('/ticket',{...design,profile:'fiscal',width:80,title:'Solo ARCA',footer:'Pie fiscal',layout});
  state=await api('/state');assert.equal(state.ticketDesigns.internal.width,58);assert.equal(state.ticketDesigns.internal.title,'Mi tienda');assert.deepEqual(state.ticketDesigns.internal.layout,layout);assert.equal(state.ticketDesigns.fiscal.layout,undefined);assert.equal(state.ticketDesigns.fiscal.title,'Solo ARCA');
  const manual={id:'manual-test-1',manual:true,name:'Venta libre',price:10000,qty:2,vat:21};
  await api('/sales',{...sale,id:'manual-insufficient',items:[manual],discount:0,received:19999},400);
  const quick=await api('/sales',{...sale,id:'manual-transaction',items:[manual,{id:p.id,qty:1}],discount:0,received:40000});
  assert.equal(quick.total,32100);assert.equal(quick.change,7900);assert.equal(quick.ticket.width,58);assert.equal(quick.ticket.title,'Mi tienda');assert.deepEqual(quick.ticket.layout,layout);
  await api('/sales',{...sale,id:'manual-transaction',items:[manual],received:40000});
  await api('/ticket',{...design,width:80});
  const backup=await api('/export');assert.equal(backup.sales.find(s=>s.id===quick.id).ticket.width,58);assert.equal(backup.ticket.width,80);assert.deepEqual(backup.sales.find(s=>s.id===quick.id).ticket.layout,layout);assert.equal(backup.ticket.layout,undefined);assert.equal(backup.ticketDesigns.fiscal.title,'Solo ARCA');assert.equal(backup.ticketDesigns.fiscal.footer,'Pie fiscal');assert.equal(JSON.stringify(backup).includes('PRIVATE KEY'),false);
  const finalClose=await api('/shifts/close',{counted:32100});assert.equal(finalClose.expected,32100);
  const denied=await fetch('http://127.0.0.1:38474/api/state',{headers:{Origin:'https://evil.example','X-Pan-Client':'desktop'}});assert.equal(denied.status,403);
  await stop();await start();state=await api('/state');assert.equal(state.sales.length,2);assert.equal(state.products[0].stock,7);assert.ok(state.shifts[0].closedAt);assert.equal(state.ticket.width,80);assert.equal(state.ticketDesigns.fiscal.title,'Solo ARCA');assert.equal(state.ticketDesigns.internal.title,'Mi tienda');assert.equal(state.sales.find(s=>s.id===quick.id).ticket.width,58);
 } finally {if(child&&child.exitCode===null)await stop();await rm(dir,{recursive:true,force:true});}
});

