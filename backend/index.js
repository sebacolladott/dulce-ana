import {registerServerPanel} from "./server-panel.js";
import { pricePromotions } from "./promotions.js";
import { registerSharedDrafts } from './shared-drafts.js';
import { createMercadoPago } from './mercado-pago.js';
import {createContinuity} from "./continuity.js";
import {registerPrinting} from './print-routes.js';
import express from 'express';
import {createAuth,actorContext} from './auth.js';
import { createBackups } from './backups.js';
import { accountPayment, createOperations, operationKinds } from './operations.js';
import { createCafe } from './cafe.js';
import { createDesktopClient } from './desktop-client.js';
import { createNetwork } from './network.js';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { assert, text, validCuit, calculate, localDate } from './domain.js';
import { units, validQuantity } from './catalog.js';
import { creditLines, debitLines, noteType, salesWithCreditBalances } from './fiscal-notes.js';
import { checkoutPayments, paymentMethods, refundPayments, salePayments } from './payments.js';
import { legacyTerminal, shiftTerminal, validTerminal } from './terminals.js';
import * as arca from './arca.js';
import { credentialsInfo, generateRequest, importCredentials } from './credentials.js';
import { chooseTicket, validatePreset } from './ticket-presets.js';
import { defaultTicket, validateTicket } from './tickets.js';
import { listPrinters, printBitmap } from './printing.js';

const directory = process.env.PAN_DATA_DIR || path.resolve('data');
fs.mkdirSync(directory,{recursive:true});
const db = new DatabaseSync(path.join(directory,'pan.sqlite'));
db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS records (kind TEXT NOT NULL, id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(kind,id));');
const get = (kind,id) => { const r=db.prepare('SELECT body FROM records WHERE kind=? AND id=?').get(kind,id); return r?JSON.parse(r.body):null; };
const all = kind => db.prepare('SELECT body FROM records WHERE kind=? ORDER BY rowid DESC').all(kind).map(r=>JSON.parse(r.body));
const put = (kind,item) => { const actor=actorContext.getStore();if(actor&&!['user','audit','backupSettings','verification','dataEpoch','restoreInfo'].includes(kind)){item.createdBy ||= actor;item.updatedBy=actor;}return db.prepare('INSERT INTO records VALUES (?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body').run(kind,item.id,JSON.stringify(item)); };
const transaction = fn => { db.exec('BEGIN IMMEDIATE'); try {const r=fn(); db.exec('COMMIT'); return r;} catch(e){db.exec('ROLLBACK');throw e;} };
const continuity=createContinuity({db,get,all,put,transaction});
if (!get('config','main')) put('config',{id:'main',name:'Mi negocio',cuit:'',address:'',regime:'monotributo',pos:1});
for(const profile of ['internal','fiscal']){
 if(!get('ticket',profile))put('ticket',{...(get('ticket','main')||defaultTicket),id:profile});
}
const ticketDesigns=()=>({internal:get('ticket','internal'),fiscal:get('ticket','fiscal')});
let emitting=false;
let emittingShift;
const openShift = (terminalId) => all('shift').find(s => !s.closedAt && shiftTerminal(s) === terminalId);
const app=express();
const network=createNetwork(app,()=>get("network","main"),value=>put("network",value));
const desktopClient=createDesktopClient(()=>get("desktopClient","main"),value=>put("desktopClient",value),network);
app.use(network.guard);
app.use((req,res,next)=>{
  const allowed=['http://127.0.0.1:1420','http://localhost:1420','http://127.0.0.1:38473','http://localhost:38473','http://tauri.localhost','https://tauri.localhost','tauri://localhost',`http://${req.headers.host}`];
  if (!req.panRemote && !['127.0.0.1','localhost'].includes(req.hostname)) return res.status(403).end();
  if(!req.panRemote && req.headers.origin && !allowed.includes(req.headers.origin)) return res.status(403).end();
  if(req.headers.origin){res.setHeader('Access-Control-Allow-Origin',req.headers.origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Content-Type, X-Pan-Client, X-Pan-Key, X-Pan-Epoch, X-Pan-Terminal, X-Pan-Version, Authorization');res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');}
  if(req.method==='OPTIONS') return res.sendStatus(204);
  if(req.path.toLowerCase().startsWith('/api') && req.headers['x-pan-client']!=='desktop') return res.sendStatus(403);
  const terminal = req.headers['x-pan-terminal'];
  if (terminal !== undefined && !validTerminal(terminal)) return res.status(400).json({error:'Identificador de terminal inválido.'});
  req.panTerminal = terminal ?? legacyTerminal;
  next();
});
app.use('/api/print',express.json({limit:'10mb'}));
app.use('/api/backups',express.json({limit:'52mb'}));
app.use(express.json({limit:'1mb'}));
const auth=createAuth({get,all,put,isClient:()=>desktopClient.state().enabled});
app.use(auth.middleware);
app.get('/api/client',(req,res)=>{if(req.panRemote)return res.status(403).json({error:'Administrá esta conexión desde la app instalada.'});res.json(desktopClient.state());});
app.post('/api/client',async(req,res)=>{if(req.panRemote)return res.status(403).json({error:'Administrá esta conexión desde la app instalada.'});assert(!emitting&&!mercadoPago.pending()&&!all('sale').some(s=>s.status==='pending'||s.fiscalRequested?.number),'Resolvé las operaciones locales pendientes antes de cambiar de servidor.');res.json(await desktopClient.configure(req.body));});
const backups=createBackups(app,{db,directory,get,all,put:(kind,item)=>actorContext.run(null,()=>put(kind,item)),transaction,isEmitting:()=>emitting||!!mercadoPago.pending(),isClient:()=>desktopClient.state().enabled,resetAuthentication:arca.resetAuthentication});
app.use(desktopClient.proxy);
registerServerPanel(app,{get,all,directory,network});
auth.routes(app);
app.get('/api/continuity',(req,res)=>res.json(continuity.status()));
app.post('/api/continuity/acknowledge',(req,res)=>res.json(continuity.acknowledge()));
app.use('/api',(req,res,next)=>{if(req.method!=='GET'&&backups.epoch()&&req.headers['x-pan-epoch']!==backups.epoch())return res.status(409).json({error:'Se restauraron los datos. Cerrá y volvé a abrir Dulce Ana antes de continuar.'});next();});
const operations=createOperations(app,{get,all,put,transaction,openShift});
const mercadoPago=createMercadoPago({get,all,put,transaction,operations,directory,isClient:()=>desktopClient.state().enabled});
app.get('/api/mercado-pago-settings',(req,res)=>{
  if(req.panRemote)return res.status(403).json({error:'Configurá Mercado Pago desde Dulce Ana en el equipo principal.'});
  res.json(mercadoPago.settings());
});
app.post('/api/mercado-pago-settings',(req,res)=>{
  if(req.panRemote)return res.status(403).json({error:'Configurá Mercado Pago desde Dulce Ana en el equipo principal.'});
  res.json(mercadoPago.configure(req.body));
});
app.post('/api/mercado-pago/:id/status',async(req,res)=>res.json(await mercadoPago.resume(req.params.id,req.panTerminal)));
app.post('/api/mercado-pago/:id/cancel',async(req,res)=>res.json(await mercadoPago.resume(req.params.id,req.panTerminal,'cancel')));
const sharedDrafts=registerSharedDrafts(app,{get,all,put,transaction,epoch:backups.epoch});
const cafe=createCafe(app,{get,all,put,transaction,isEmitting:()=>emitting,pendingSales:mercadoPago.pendingSales});
app.get('/api/network',(req,res)=>res.json(network.state(req.panRemote)));
app.post('/api/network',async(req,res)=>{assert(!req.panRemote,'Administrá la red desde la PC servidor.');res.json(await network.configure(req.body));});
app.get('/api/cash-report', (req, res) => {
  const selected = req.query.date;
  assert(typeof selected === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(selected) &&
    Number.isFinite(Date.parse(selected)) && new Date(selected).toISOString().slice(0, 10) === selected, 'Elegí una fecha válida.');
  const dayOf = timestamp => timestamp ? localDate(new Date(timestamp)) : '';
  const sales = all('sale');
  const statusIncluded = sale => sale.environment !== 'homologation' &&
    ['internal', 'authorized', 'refunded'].includes(sale.status) && sale.affectsCash !== false;
  const pending = [...sales.filter(sale => sale.status === 'pending' || sale.fiscalRequested), ...mercadoPago.pendingSales()]
    .filter(sale => sale.date === selected);
  const summarize = (sale, label) => ({id: sale.id, number: sale.number, createdAt: sale.createdAt, total: sale.total, label});
  const report = { sales: 0, refunds: 0, withdrawals: 0, variance: 0, pending: 0, shifts: [] };
  for (const shift of all('shift')) {
    const reconciled = operations.reconcile(shift, sales);
    const moves = reconciled.moves.filter(move => dayOf(move.at) === selected);
    const entries = sales.filter(sale => sale.shiftId === shift.id && sale.date === selected && statusIncluded(sale));
    const awaiting = pending.filter(sale => sale.shiftId === shift.id);
    const adjustments = sales.flatMap(sale => (sale.mercadoPago?.adjustments ?? [])
      .filter(move => move.shiftId === shift.id && dayOf(move.at || move.createdAt || sale.createdAt) === selected)
      .map(move => ({id: move.id, createdAt: move.at || move.createdAt || sale.createdAt, total: -move.cents, label: sale.payment + ' · devolución parcial'})));
    if (!entries.length && !awaiting.length && !moves.length && !adjustments.length &&
        !(dayOf(shift.openedAt) <= selected && (!shift.closedAt || dayOf(shift.closedAt) >= selected))) continue;
    const expected = shift.expectedByMethod ?? (shift.closedAt && shift.expected !== undefined
      ? { Efectivo: shift.expected } : reconciled.expected);
    const counted = shift.countedByMethod ?? (shift.counted === undefined ? {} : { Efectivo: shift.counted });
    for (const sale of entries) {
      const total = sale.total + (sale.mercadoPago?.previouslyReconciled ?? 0);
      if (total >= 0) report.sales += total;
      else report.refunds -= total;
    }
    for (const item of adjustments) report.refunds -= item.total;
    for (const move of moves) if(!move.appliedDeposit) report.withdrawals += Math.max(0, -move.amount);
    if (dayOf(shift.closedAt) === selected) for (const [method, value] of Object.entries(counted)) {
      report.variance += value - (expected[method] ?? 0);
    }
    report.pending += awaiting.length;
    report.shifts.push({id: shift.id, name: shift.terminalName || 'Caja anterior', openedAt: shift.openedAt,
      closedAt: shift.closedAt, moves, expected, counted,
      entries: [...entries.map(sale => summarize(sale, sale.payment ?? 'Cobro mixto')), ...adjustments],
      pending: awaiting.map(sale => summarize(sale, sale.fiscalRequested || sale.mode === 'fiscal' ? 'Facturación pendiente' : 'Cobro o comprobante pendiente'))});
  }
  res.json(report);
});
app.get('/api/state',(req,res)=>{
  const sales=all('sale');
  const shift=openShift(req.panTerminal);
  res.json(auth.state(req,{epoch:backups.epoch(),recovery:{interrupted:!!get('continuity','main')?.lastInterruption&&(!get('continuity','main')?.acknowledgedAt||get('continuity','main').lastInterruption>get('continuity','main').acknowledgedAt),backupError:!!(get('backupSettings','main')?.lastError||get('backupSettings','main')?.lastMirrorError)},cafe:cafe.state(),network:{client:!!req.panRemote},mercadoPago:mercadoPago.state(req.panTerminal),sharedDrafts:auth.can(req,'pos')?sharedDrafts.list(req.panTerminal):[],products:all('product'),customers:all('customer'),sales:salesWithCreditBalances(sales),cashSummary:shift?operations.reconcile(shift,sales):null,terminalId:req.panTerminal,shifts:all('shift').filter(s => req.panTerminal !== legacyTerminal || shiftTerminal(s) === legacyTerminal),config:get('config','main'),ticket:get('ticket','internal'),ticketDesigns:ticketDesigns(),ticketPresets:auth.can(req,'admin')?all('ticketPreset'):[],printing:{...(get('printing','main')||{printer:'',autoPrint:false}),jobs:all('printJob').slice(0,100)},arca:{...credentialsInfo(),verification:get('verification','main')}}));
});
registerPrinting(app,{get,put,listPrinters,printBitmap});
app.post('/api/ticket-presets',(req,res)=>{
  const preset=validatePreset(req.body);
  assert(!all('ticketPreset').some(item=>item.id!==preset.id && item.operation===preset.operation && item.terminal===preset.terminal),'Ya hay una plantilla asignada a esa operación y terminal. Seleccionala para editarla.');
  put('ticketPreset',preset);res.json(preset);
});
app.post('/api/ticket',(req,res)=>{const profile=req.body.profile??'internal';assert(['internal','fiscal'].includes(profile),'Tipo de diseño inválido.');const t={...validateTicket(req.body,profile),id:profile};put('ticket',t);res.json(t);});
app.post('/api/arca/csr',(req,res)=>{assert(!emitting,'Esperá a que termine la operación en curso.');res.json(generateRequest(get('config','main')));});
app.post('/api/arca/credentials',(req,res)=>{
 assert(!emitting&&!all('sale').some(s=>s.status==='pending'||s.fiscalRequested?.number),'Resolvé las emisiones pendientes antes de cambiar la conexión.');
 const info=importCredentials(req.body,get('config','main'));arca.resetAuthentication();put('verification',{id:'main',verifiedAt:null});res.json(info);
});
app.post('/api/pricing', (req, res) => {
  assert(auth.can(req, 'admin'), 'Solo administración puede modificar promociones y comisiones.');
  const config = get('config', 'main');
  const { promotions = config.promotions ?? [], paymentFeeRates = config.paymentFeeRates ?? {} } = req.body;
  assert(Array.isArray(promotions) && promotions.length <= 100, 'Demasiadas promociones.');
  assert(new Set(promotions.map(rule => rule?.id)).size === promotions.length, 'Promoción duplicada.');
  const allowedProducts = all('product');
  const validTime = value => typeof value === 'string' && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value);
  for (const rule of promotions) {
    assert(rule && typeof rule.id === 'string' && text(rule.name) && Array.isArray(rule.items) && rule.items.length > 0 && rule.items.length <= 20, 'Promoción inválida.');
    assert(new Set(rule.items.map(item => item?.id)).size === rule.items.length &&
      rule.items.every(item => item && allowedProducts.some(p => p.id === item.id && validQuantity(item.qty, p.unit)) && item.qty > 0 && item.qty <= 100000), 'Revisá los productos y cantidades.');
    assert(rule.percent === undefined ? Number.isSafeInteger(rule.price) && rule.price > 0 :
      Number.isFinite(rule.percent) && rule.percent > 0 && rule.percent < 100, 'Importe o descuento inválido.');
    assert((!rule.start && !rule.end) || (validTime(rule.start) && validTime(rule.end) && rule.start !== rule.end), 'Horario inválido.');
  }
  assert(paymentFeeRates && typeof paymentFeeRates === 'object' && !Array.isArray(paymentFeeRates) &&
    Object.entries(paymentFeeRates).every(([method, value]) => [...paymentMethods, "Mercado Pago QR", "Mercado Pago Point"].includes(method) &&
      Number.isFinite(value) && value >= 0 && value <= 100), 'Comisión inválida.');
  const updated = { ...config, promotions, paymentFeeRates };
  put('config', updated);
  res.json(updated);
});
app.post('/api/config',(req,res)=>{
  assert(!emitting,'Esperá a que termine la emisión en curso.');
  assert(!all('sale').some(s=>s.status==='pending'||s.fiscalRequested?.number),'Resolvé el comprobante pendiente antes de cambiar la configuración.');
  const b=req.body;
  assert(['monotributo','responsable','exento'].includes(b.regime),'Condición fiscal inválida.');
  assert(Number.isInteger(b.pos)&&b.pos>0&&b.pos<=99998,'Punto de venta inválido.');
  assert(!b.cuit||validCuit(b.cuit),'CUIT inválido.');
  assert(text(b.name),'Ingresá la razón social.');
  assert(!b.startDate||(/^\d{4}-\d{2}-\d{2}$/.test(b.startDate)&&!isNaN(Date.parse(b.startDate))&&b.startDate<=localDate()),'Fecha de inicio inválida.');
  const config={id:'main',scale:get('config','main').scale,promotions:get('config','main').promotions,paymentFeeRates:get('config','main').paymentFeeRates,name:text(b.name),cuit:String(b.cuit||'').replace(/\D/g,''),address:text(b.address,200),regime:b.regime,pos:b.pos,grossIncome:text(b.grossIncome,60),startDate:b.startDate||'',controlStock:b.controlStock!==false,simpleTaxesOnly:b.simpleTaxesOnly===true};put('config',config);put('verification',{id:'main',verifiedAt:null});res.json(config);
});
app.post('/api/products',(req,res)=>{
  const b=req.body; assert(text(b.name),'Ingresá el nombre.');
  assert(Number.isSafeInteger(b.price)&&b.price>0&&b.price<=10000000000,'Precio inválido.');
  const previous = b.id ? get('product', b.id) : null;
  const unit = b.unit ?? previous?.unit ?? 'unit';
  const stockTracked = b.stockTracked ?? previous?.stockTracked ?? true;
  const stock = b.stock ?? previous?.stock ?? 0;
  assert(Object.hasOwn(units, unit), 'Unidad de venta inválida.');
  assert(typeof stockTracked === 'boolean' && validQuantity(stock, unit) && stock >= 0, 'Stock inválido.');
  assert([0,10.5,21,27].includes(b.vat),'IVA inválido.');
  assert(!all('sale').some(s=>s.status==='pending'||s.fiscalRequested?.number&&s.lines.some(l=>l.id===b.id||l.stockProductId===b.id)),'Este producto tiene una factura pendiente de resolver.');
  const sku = text(b.sku, 50);
  const barcode = text(b.barcode ?? previous?.barcode, 50);
  const barcodeLocked = b.barcodeLocked ?? previous?.barcodeLocked ?? false;
  assert(typeof barcodeLocked === 'boolean' && (!barcodeLocked || barcode),
    'Ingresá un código de barras para bloquearlo.');
  assert(!previous?.barcodeLocked || barcode === previous.barcode || b.barcodeLocked === false,
    'Desbloqueá el código de barras antes de cambiarlo.');
  assert(sku && !all('product').some(p => p.id !== b.id &&
    [p.sku, p.barcode].filter(Boolean).some(code => code === sku || code === barcode)),
    'Código vacío o asignado a otro producto.');
  if (previous && unit !== (previous.unit ?? 'unit')) {
    assert(!all('sale').some(s => s.lines.some(l => l.stockTracked !== false &&
      (l.stockProductId || l.id) === previous.id)) &&
      !all('cafeOrder').some(o => ['open', 'payment_pending'].includes(o.status) &&
        o.lines.some(l => l.productId === previous.id)) &&
      !all('recipe').some(r => r.productId === previous.id || r.ingredients.some(l => l.productId === previous.id)),
      'Este producto tiene movimientos de stock o pedidos abiertos. Creá otro producto para venderlo en una unidad distinta.');
  }
  const unitCost = b.unitCost === null ? undefined : b.unitCost ?? (unit === (previous?.unit ?? 'unit') ? previous?.unitCost : undefined);
  assert(unitCost === undefined || (Number.isSafeInteger(unitCost) && unitCost >= 0 && unitCost <= 10000000000), 'Costo inválido.');
  const p={id:b.id||randomUUID(),name:text(b.name),sku,barcode,barcodeLocked,unit,stockTracked,category:text(b.category)||'General',price:b.price,stock,vat:b.vat,unitCost};
  transaction(()=>{put('product',p);operations.recordProductChange(previous,p);});
  res.json(p);
});
app.post('/api/customers',(req,res)=>{
  const b=req.body; assert(text(b.name),'Ingresá el nombre.');
  assert([80,96].includes(b.docType),'Elegí CUIT o DNI.');
  const doc=String(b.doc||'').replace(/\D/g,'');assert(b.docType===80?validCuit(doc):/^\d{7,8}$/.test(doc),'Documento inválido.');
  assert([1,4,5,6,13].includes(b.vatId),'Condición fiscal inválida.');
  assert(!all('customer').some(c=>c.doc===doc&&c.id!==b.id),'Ya existe un cliente con ese documento.');
  const c={id:b.id||randomUUID(),name:text(b.name),docType:b.docType,doc,vatId:b.vatId,email:text(b.email),address:text(b.address,200)};put('customer',c);res.json(c);
});
app.post('/api/shifts/open',(req,res)=>{
  assert(!openShift(req.panTerminal),'Esta terminal ya tiene una caja abierta.');
  assert(Number.isSafeInteger(req.body.opening)&&req.body.opening>=0,'Saldo inicial inválido.');
  const shift={id:randomUUID(),terminalId:req.panTerminal,terminalName:text(req.body.terminalName,60) || (req.panTerminal === legacyTerminal ? 'Caja anterior' : 'Caja ' + req.panTerminal.slice(0,8)),openedAt:new Date().toISOString(),opening:req.body.opening};put('shift',shift);res.json(shift);
});
app.post('/api/shifts/claim',(req,res)=>{
  assert(req.panTerminal !== legacyTerminal && !openShift(req.panTerminal),'Cerrá la caja de esta terminal antes de continuar.');
  const shift = openShift(legacyTerminal);
  assert(shift && shift.id === req.body.id,'La caja anterior ya no está disponible.');
  assert(emittingShift !== shift.id,'Esperá a que termine la emisión en curso.');
  const updated = {...shift, terminalId:req.panTerminal, terminalName:text(req.body.terminalName,60) || 'Caja ' + req.panTerminal.slice(0,8)};
  put('shift',updated);res.json(updated);
});
app.post('/api/shifts/close',(req,res)=>{
  const shift=openShift(req.panTerminal);assert(shift,'Esta terminal no tiene una caja abierta.');
  assert(req.body.shiftId === undefined || req.body.shiftId === shift.id,'Cambió la caja abierta. Revisá el arqueo nuevamente.');
  assert(emittingShift !== shift.id,'Esperá a que termine la emisión de esta caja.');
  assert(!mercadoPago.pending(req.panTerminal),'Resolvé el cobro pendiente de Mercado Pago antes de cerrar caja.');
  assert(!all('sale').some(s=>s.shiftId===shift.id&&s.status==='pending'),'Hay comprobantes pendientes de resolver.');
  assert(Number.isSafeInteger(req.body.counted)&&req.body.counted>=0,'Importe contado inválido.');
  const { expected, mercadoPago: mercadoPagoByChannel } = operations.reconcile(shift);
  const counts = {[paymentMethods[0]]:req.body.counted};
  for(const method of paymentMethods.slice(1)) {
    const count = req.body.countedByMethod?.[method];
    if(count !== undefined) {
      assert(Number.isSafeInteger(count)&&count>=0,'Importe contado inválido.');
      counts[method] = count;
    }
  }
  Object.assign(shift,{closedAt:new Date().toISOString(),expected:expected.Efectivo,counted:req.body.counted,expectedByMethod:expected,mercadoPagoByChannel,countedByMethod:counts});put('shift',shift);res.json(shift);
});
const fiscalConfig = () => {const c=get('config','main');assert(validCuit(c.cuit),'Configurá un CUIT válido.');assert(arca.credentialsReady(),'Faltan el certificado y la clave de ARCA en el servidor.');return c;};
const completeFiscalConfig=()=>{const c=fiscalConfig();assert(c.address&&c.grossIncome&&c.startDate,'Completá domicilio, Ingresos Brutos e inicio de actividades antes de facturar.');assert(c.simpleTaxesOnly,'Confirmá en Configuración que tu operatoria no requiere otros impuestos, percepciones o regímenes especiales.');return c;};
app.post('/api/arca/check',async(req,res)=>{assert(!emitting,'Esperá a que termine la operación en curso.');emitting=true;try{put('verification',{id:'main',verifiedAt:null});const result=await arca.checkConnection(fiscalConfig());put('verification',{id:'main',verifiedAt:new Date().toISOString(),environment:arca.environment()});res.json(result);}finally{emitting=false;}});
function releaseStock(sale) {operations.saleStock(sale, 1, 'reversión fiscal');}
app.post('/api/sales/:id/cancel',(req,res)=>{
  assert(!emitting,'Esperá a que termine la operación en curso.');
  const sale=get('sale',req.params.id);assert(sale&&sale.status==='internal'&&!sale.refundId,'Solo se pueden anular ventas internas sin devoluciones. Las facturas ARCA requieren una nota de crédito fiscal.');
  assert(!sale?.mercadoPago,'Usá Reintegrar con Mercado Pago en el comprobante.');
  const shift=openShift(req.panTerminal);assert(shift&&shift.id===sale.shiftId,'La anulación interna requiere la caja original abierta. Para una venta de otra jornada, registrá una devolución.');
  const reason=text(req.body?.reason||'Anulación del comprobante',200);
  const updated={...sale,status:'cancelled',cancelledAt:new Date().toISOString(),cancelReason:reason};
  transaction(()=>{operations.saleStock(sale, 1, 'anulación');put('sale',updated);});
  res.json(updated);
});
app.post('/api/sales/:id/refund',async(req,res)=>{
  assert(!emitting,'Esperá a que termine la operación en curso.');
  const sale=get('sale',req.params.id);assert(sale&&sale.status==='internal','Solo se devuelven ventas internas. Una factura autorizada requiere una nota de crédito fiscal.');
  assert(!sale.fiscalRequested,'Resolvé la factura pendiente antes de devolver el cobro.');
  assert(req.body?.consultOnly!==true || sale.mercadoPago,'La venta no se cobró con Mercado Pago.');
  if(sale.mercadoPago && sale.refundId) return res.json(get('sale',sale.refundId));
  if(sale.mercadoPago) assert(req.body?.items===undefined,'Mercado Pago admite una devolución total desde Dulce Ana.');
  const shift=openShift(req.panTerminal);assert(shift,'Abrí la caja de esta terminal para registrar la devolución.');
  assert(!sale.refundId,'Esta venta ya fue devuelta.');
  const requested=req.body?.items===undefined?sale.lines.map(line=>({id:line.id,qty:line.qty,manual:line.manual})):req.body.items;
  assert(Array.isArray(requested)&&requested.length>0&&new Set(requested.map(l=>l.id)).size===requested.length,'La devolución debe contener líneas únicas.');
  const refundLines=[];for(const item of requested){const ref=sale.lines.find(line=>line.id===item.id&&Boolean(line.manual)===Boolean(item.manual));assert(ref,'La línea indicada no pertenece a esta venta.');const qty=Number(item.qty);assert(validQuantity(qty, ref.unit)&&qty>0&&qty<=ref.qty,'Cantidad inválida para la devolución.');const total=Math.round(ref.total*qty/ref.qty);refundLines.push({...ref,qty,total,net:Math.round(total/(1+ref.vat/100)),tax:total-Math.round(total/(1+ref.vat/100))});}
  const total=refundLines.reduce((sum,line)=>sum+line.total,0);assert(total>0,'El importe a devolver debe ser mayor que cero.');
  const previous = sale.mercadoPago?.adjustments || [];
  const previouslyReconciled = previous.reduce((sum, item) => sum + item.cents, 0);
  if(sale.mercadoPago){
    emitting=true;emittingShift=shift.id;
    let result;
    try{result=await mercadoPago.refund(sale,{consultOnly:req.body?.consultOnly===true});}finally{emitting=false;emittingShift=undefined;}
    if(!result.complete){
      const additions=result.refunds.filter(item=>!previous.some(entry=>entry.id===item.id));
      const increment=additions.reduce((sum,item)=>sum+item.cents,0);
      assert(previouslyReconciled+increment<=sale.total,'Los reintegros superan el total original.');
      if(additions.length) put('sale',{...sale,mercadoPago:{...sale.mercadoPago,adjustments:[...previous,...additions.map(item=>({...item,shiftId:shift.id,at:new Date().toISOString()}))]}});
      return res.json({partial:true,refunded:previouslyReconciled+increment});
    }
  }
  const refund={...(sale.mercadoPago && {mercadoPago:{channel:sale.mercadoPago.channel,orderId:sale.mercadoPago.orderId,paymentId:sale.mercadoPago.paymentId,previouslyReconciled}}),id:randomUUID(),parentId:sale.id,createdAt:new Date().toISOString(),date:localDate(),lines:refundLines.map(l=>({...l,total:-l.total,net:-l.net,tax:-l.tax})),total:-total,discount:sale.discount,...refundPayments(sale,total),customer:sale.customer,type:sale.type,shiftId:shift.id,config:sale.config,environment:sale.environment,status:'refunded',affectsCash:sale.affectsCash,refundReason:text(req.body?.reason||'Devolución de comprobante',200),ticket:sale.ticket};
  transaction(()=>{operations.saleStock(refund, 1, 'devolución');const updated={...sale,refundId:refund.id,refundReason:refund.refundReason,refundedAt:new Date().toISOString()};put('sale',updated);put('sale',refund);});
  res.json(refund);
});
app.post('/api/sales/:id/fiscalize',async(req,res)=>{
  assert(!emitting,'Hay una emisión en curso.');
  const id=req.params.id;
  let sale=get('sale',id);
  assert(sale?.mercadoPago,'Cobro acreditado no encontrado.');
  if(sale.status==='authorized')return res.json(sale);
  assert(sale.status==='internal'&&sale.fiscalRequested&&!sale.refundId,'No hay una factura pendiente para este cobro.');
  assert(arca.environment()==='production','Configurá el ambiente de producción de ARCA para facturar este cobro.');
  const issuer=completeFiscalConfig();
  const intent=sale.fiscalRequested;
  assert(issuer.cuit===sale.config.cuit && issuer.pos===sale.config.pos,'Restaurá el CUIT y el punto de venta originales.');
  assert(!all('sale').some(s=>s.id!==id && (s.status==='pending'||s.fiscalRequested?.number)),'Resolvé primero la otra factura pendiente.');
  emitting=true;
  emittingShift=sale.shiftId;
  try{
    let fiscal={...sale,environment:'production',date:intent.date||localDate(),number:intent.number};
    let detail;
    const last=await arca.lastNumber(sale.config,sale.type);
    if(fiscal.number && last>=fiscal.number){
      const result=await arca.consult(sale.config,fiscal);
      detail=result.ResultGet;
      assert(detail && Number(detail.ImpTotal)===sale.total/100 &&
        String(detail.DocNro)===sale.customer.doc && Number(detail.DocTipo)===sale.customer.docType &&
        detail.CbteFch===fiscal.date.replaceAll('-','') &&
        Number(detail.CbteDesde)===fiscal.number,
        'ARCA devolvió un comprobante distinto. Revisá la factura original antes de continuar.');
    }else{
      assert(!fiscal.number||fiscal.number===last+1,'La numeración pendiente no coincide con ARCA.');
      fiscal.number=last+1;
      sale={...sale,fiscalRequested:{...intent,date:fiscal.date,number:fiscal.number}};
      put('sale',sale);
      const answer=await arca.authorize(sale.config,fiscal);
      detail=answer?.FECAEDetResp?.FECAEDetResponse;
      if(detail?.Resultado==='R'){
        const currentNumber=await arca.lastNumber(sale.config,sale.type);
        sale={...sale,fiscalRequested:{
          ...(currentNumber>=fiscal.number ? {number:fiscal.number,date:fiscal.date}:{}),
          ticket:intent.ticket,error:JSON.stringify(detail.Observaciones||'ARCA rechazó la solicitud.'),
        }};
        put('sale',sale);
        return res.json(sale);
      }
    }
    const cae=detail?.CAE||detail?.CodAutorizacion;
    const expires=detail?.CAEFchVto||detail?.FchVto;
    assert(detail?.Resultado==='A'&&cae&&expires,'ARCA no confirmó el CAE. Consultá el comprobante antes de reintentar.');
    sale={...fiscal,ticket:intent.ticket,status:'authorized',cae:String(cae),caeExpiry:expires};
    delete sale.fiscalRequested;
    put('sale',sale);
    return res.json(sale);
  }catch(error){
    sale={...sale,fiscalRequested:{...sale.fiscalRequested,error:error.message}};
    put('sale',sale);
    return res.json(sale);
  }finally{emitting=false;emittingShift=undefined;}
});
app.post('/api/sales',async(req,res)=>{
  assert(!emitting,'Hay una emisión en curso. Esperá unos segundos.');
  const b=req.body;assert(typeof b.id==='string'&&/^[a-zA-Z0-9-]{10,80}$/.test(b.id),'Identificador de venta inválido.');
  const existing=get('sale',b.id);
  if(existing){
    assert(shiftTerminal(get('shift',existing.shiftId) || {}) === req.panTerminal && !existing.parentId,
      'Identificador usado por otra operación.');
    return res.json(existing);
  }
  assert(sharedDrafts.permits(b.id,req.panTerminal),'Retomá la venta compartida antes de cobrarla.');
  const existingOrder=mercadoPago.find(b.id);
  if(existingOrder) return res.json({mercadoPagoOrder:await mercadoPago.resume(b.id,req.panTerminal)});
  assert(!mercadoPago.pending(req.panTerminal),'Retomá el cobro pendiente de Mercado Pago antes de iniciar otra venta.');
  const shift=openShift(req.panTerminal);
  if(b.shiftId !== undefined && b.shiftId !== shift?.id) return res.status(400).json({code:'SALE_SHIFT_CHANGED',error:'Cambió la caja abierta. Volvé a abrir el cobro.'});
  assert(shift,'Abrí la caja de esta terminal antes de vender.');
  assert(['internal','fiscal'].includes(b.mode),'Modo inválido.');
  const config=b.mode==='fiscal'?completeFiscalConfig():get('config','main');
  const customer=b.customerId?get('customer',b.customerId):{id:'final',name:'Consumidor final',docType:99,doc:'0',vatId:5};assert(customer,'Cliente no encontrado.');
  const type=Number(b.type);
  if(b.mode==='fiscal'){
    assert(!all('sale').some(s=>s.status==='pending'||s.fiscalRequested?.number),'Resolvé el comprobante pendiente antes de emitir otro.');
    assert(config.regime==='responsable'?[1,6].includes(type):type===11,'Tipo de factura incompatible con el emisor.');
    assert(type!==1||(customer.docType===80&&[1,6].includes(customer.vatId)),'Factura A requiere cliente con CUIT y condición compatible.');
    assert(type!==6||![1,6].includes(customer.vatId),'Para este cliente corresponde factura A.');
    assert(customer.docType!==99,'Para emitir en esta versión, seleccioná un cliente identificado con DNI o CUIT.');
    assert(customer.address,'Completá el domicilio del cliente antes de emitir.');
  }
  const pricingAt = new Date();
  const cafePayment=b.cafeOrderId?cafe.checkout(b,config):null;
  const lines=cafePayment?.lines||calculate(b.items,all('product'),b.discount||0,config.controlStock!==false);
  const catalog = new Map(all('product').map(product => [product.id, product]));
  const pricing = cafePayment ? null : pricePromotions(lines.map(line => ({
    ...line, scalePrice: b.items.find(item => item.id === line.id && item.scalePrice !== undefined)?.scalePrice,
  })), config.promotions, b.discount || 0, pricingAt);
  assert(cafePayment || !b.pricingQuote ||
    (b.pricingQuote.total === [...pricing.amounts.values()].reduce((sum, amount) => sum + amount, 0) &&
    JSON.stringify(b.pricingQuote.applied) === JSON.stringify(pricing.applied)),
    'Cambió el precio o venció una promoción. Volvé a revisar el total.');
  for (const line of lines) {
    if (pricing) {
      line.total = pricing.amounts.get(line.id);
      line.net = Math.round(line.total / (1 + line.vat / 100));
      line.tax = line.total - line.net;
    }
    const cost = catalog.get(line.id)?.unitCost;
    if (Number.isSafeInteger(cost)) line.unitCost = cost;
  }
  const total = lines.reduce((sum,line) => sum + line.total,0);
  assert(Number.isSafeInteger(total) && total > 0, 'Importe inválido.');
  const channel = b.payment === 'Mercado Pago QR' ? 'qr' : b.payment === 'Mercado Pago Point' ? 'point' : null;
  if(channel){
    assert(b.payments===undefined,'Elegí un solo medio para usar Mercado Pago.');
    assert(b.mode!=='fiscal'||arca.environment()==='production','Para cobrar con Mercado Pago y facturar, ARCA debe estar en producción.');
  }
  const onAccount = b.payment === accountPayment;
  if(onAccount) {
    assert(b.mode === 'internal' && !cafePayment && customer.id !== 'final' && b.payments === undefined,
      'La cuenta corriente requiere una venta interna de mostrador y un cliente.');
    assert(typeof b.dueDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.dueDate) &&
      Number.isFinite(Date.parse(b.dueDate)) && new Date(b.dueDate).toISOString().slice(0,10) === b.dueDate &&
      b.dueDate >= localDate(), 'Ingresá un vencimiento válido.');
  }
  const paymentFields = onAccount ? {payment:accountPayment, dueDate:b.dueDate, affectsCash:false} : channel ? {} : checkoutPayments(b,total);
  const sale={id:b.id,createdAt:new Date().toISOString(),date:localDate(),lines,total,discount:b.discount||0,...paymentFields,customer,type,shiftId:shift.id,config:{...config},environment:b.mode==='fiscal'?arca.environment():'local',status:b.mode==='fiscal'?'pending':'internal'};
  if(pricing?.applied.length) sale.promotions = pricing.applied;
  if(cafePayment)Object.assign(sale,{cafeOrderId:cafePayment.cafeOrderId,cafeOrderNumber:cafePayment.cafeOrderNumber,cafeLabel:cafePayment.cafeLabel,cafeDinerId:cafePayment.cafeDinerId,cafeDinerName:cafePayment.cafeDinerName});
  const operation=cafePayment?get('cafeOrder',cafePayment.cafeOrderId)?.kind||'table':'counter';
  const internalTicket=chooseTicket(all('ticketPreset'),operation,req.panTerminal,get('ticket','internal'));
  sale.ticket=b.mode==='fiscal'?get('ticket','fiscal'):internalTicket;
  if(channel){
    if(b.mode==='fiscal'){
      sale.fiscalRequested={ticket:sale.ticket};
      sale.ticket=internalTicket;
      sale.environment='local';sale.status='internal';
    }
    return res.json({mercadoPagoOrder:await mercadoPago.start(channel,sale,req.panTerminal)});
  }
  emitting=true;
  emittingShift=shift.id;
  try {
    if(b.mode==='fiscal') sale.number=(await arca.lastNumber(config,type))+1;
    transaction(()=>{operations.saleStock(sale, -1, 'venta');put('sale',sale);});
    if(b.mode==='fiscal'){
      try {
        const result=await arca.authorize(config,sale);
        const d=result.FeDetResp?.FECAEDetResponse;
        assert(d,'ARCA devolvió una respuesta incompleta.');
        sale.observations=JSON.stringify(d.Observaciones||{});
        if(d.Resultado==='A'&&d.CAE){sale.status='authorized';sale.cae=String(d.CAE);sale.caeExpiry=d.CAEFchVto;}
        else if(d.Resultado==='R'){sale.status='rejected';sale.error=sale.observations;}
        else throw new Error('Resultado desconocido. Consultá el estado antes de volver a emitir.');
        transaction(()=>{if(sale.status==='rejected')releaseStock(sale);put('sale',sale);});
      } catch(e){sale.error=`Estado pendiente: ${e.message}. Consultá ARCA desde Comprobantes; no repitas la venta.`;put('sale',sale);}
    }
    res.json(sale);
  } finally {emitting=false;emittingShift=undefined;}
});
function applyCreditEffects(sale){
  if(sale.kind !== 'credit' || sale.status !== 'authorized' || get('sale',sale.id)?.effectsApplied) return sale;
  if(sale.restock) operations.saleStock(sale, 1, 'nota de crédito');
  return {...sale, effectsApplied:true};
}
async function issueFiscalNote(req, res) {
  const kind = req.path.toLowerCase().replace(/\/$/, '').endsWith('/debit') ? 'debit' : 'credit';
  const b = req.body;
  assert(typeof b.id === 'string' && /^[a-zA-Z0-9-]{10,80}$/.test(b.id), 'Identificador inválido.');
  const existing = get('sale', b.id);
  if(existing) {
    assert(existing.parentId === req.params.id && existing.kind === kind &&
      shiftTerminal(get('shift',existing.shiftId) || {}) === req.panTerminal, 'Identificador usado por otra operación.');
    return res.json(existing);
  }
  assert(!emitting, 'Esperá a que termine la operación en curso.');
  const sales = all('sale');
  assert(!sales.some(s => s.status === 'pending' || s.fiscalRequested?.number), 'Resolvé los comprobantes pendientes antes de emitir.');
  const original = get('sale', req.params.id);
  assert(original?.status === 'authorized' && noteType(original, kind), 'Seleccioná una factura autorizada A, B o C.');
  const config = completeFiscalConfig();
  assert(config.cuit === original.config.cuit && config.pos === original.config.pos &&
    arca.environment() === original.environment, 'Usá el CUIT, punto de venta y ambiente originales.');
  const shift = openShift(req.panTerminal);
  assert(shift, 'Abrí una caja para registrar la nota.');
  const reason = text(b.reason, 200);
  assert(reason, 'Indicá el motivo de la nota.');
  const credit = kind === 'credit';
  const earlierCredits = credit ? sales.filter(s => s.kind === 'credit' && s.parentId === original.id) : [];
  const lines = credit ? creditLines(original, earlierCredits, b) : debitLines(original, b, reason);
  const total = lines.reduce((sum, line) => sum + line.total, 0);
  assert(Number.isSafeInteger(total) && total > 0, 'Importe inválido.');
  assert(b.expectedTotal === undefined || b.expectedTotal === total,
    'Cambió el saldo de la factura. Volvé a abrir la nota para revisar el nuevo importe.');
  const affectsCash = b.affectsCash ?? credit;
  const payment = b.payment ?? salePayments(original)[0].method;
  assert(typeof affectsCash === 'boolean' && paymentMethods.includes(payment), 'Movimiento de caja inválido.');
  const movement = credit && original.payments && affectsCash
    ? refundPayments(original, total, earlierCredits.filter(note => note.status === 'authorized' && note.affectsCash !== false))
    : { payment };
  const sale = {
    id: b.id, kind, parentId: original.id, type: noteType(original, kind),
    date: localDate(), createdAt: new Date().toISOString(), config: {...config},
    customer: original.customer, lines, total: credit ? -total : total, discount: 0,
    ...movement, affectsCash, shiftId: shift.id, environment: original.environment,
    status: 'pending', reason, restock: credit && b.restock === true,
    ticket: get('ticket', 'fiscal'),
    associated: {type: original.type, pos: original.config.pos, number: original.number, date: original.date},
  };
  emitting = true;
  emittingShift = shift.id;
  try {
    sale.number = (await arca.lastNumber(config, sale.type)) + 1;
    put('sale', sale);
    try {
      const result = await arca.authorize(config, sale);
      const detail = result.FeDetResp?.FECAEDetResponse;
      assert(detail, 'Respuesta incompleta de ARCA.');
      sale.observations = JSON.stringify(detail.Observaciones || {});
      if(detail.Resultado === 'A' && detail.CAE) {
        sale.status = 'authorized';
        sale.cae = String(detail.CAE);
        sale.caeExpiry = detail.CAEFchVto;
      } else if(detail.Resultado === 'R') {
        sale.status = 'rejected';
        sale.error = sale.observations;
      } else {
        throw new Error('Resultado desconocido.');
      }
      transaction(() => put('sale', applyCreditEffects(sale)));
    } catch(error) {
      sale.status = 'pending';
      sale.error = `Resultado pendiente: ${error.message}. Consultá ARCA antes de emitir otra nota.`;
      put('sale', sale);
    }
    res.json(sale);
  } finally {
    emitting = false;
    emittingShift = undefined;
  }
}
app.post('/api/sales/:id/credit', issueFiscalNote);
app.post('/api/sales/:id/debit', issueFiscalNote);
app.post('/api/sales/:id/reconcile',async(req,res)=>{
  assert(!emitting,'Hay una operación en curso.');
  const sale=get('sale',req.params.id);assert(sale&&sale.status==='pending','No hay un comprobante pendiente.');
  assert(sale.environment===arca.environment(),'Reiniciá con el ambiente original del comprobante.');emitting=true;
  try {
    const r=await arca.consult(sale.config,sale);const d=r.ResultGet;
    assert(d&&Number(d.ImpTotal)===Math.abs(sale.total)/100&&String(d.DocNro)===sale.customer.doc&&Number(d.DocTipo)===sale.customer.docType&&d.CbteFch===sale.date.replaceAll('-','')&&d.Resultado==='A'&&d.CodAutorizacion,'La consulta no coincide o no está autorizada. Requiere revisión manual.');
    sale.status='authorized';sale.cae=String(d.CodAutorizacion);sale.caeExpiry=d.FchVto;delete sale.error;transaction(()=>put('sale',applyCreditEffects(sale)));res.json(sale);
  } finally {emitting=false;}
});
app.get('/api/export',(req,res)=>{
  assert(!emitting&&!mercadoPago.pending(),'Resolvé los cobros pendientes antes de exportar los datos.');
  res.json({version:2,exportedAt:new Date().toISOString(),cafe:cafe.state(),config:get('config','main'),ticket:get('ticket','internal'),ticketDesigns:ticketDesigns(),ticketPresets:all('ticketPreset'),products:all('product'),customers:all('customer'),sales:all('sale'),shifts:all('shift'),operations:Object.fromEntries(operationKinds.map(kind=>[kind,all(kind)]))});
});
app.use('/api',(req,res)=>res.status(404).json({error:'Función no disponible en este servidor. Reiniciá Dulce Ana con la versión actual.'}));
app.use(express.static(path.resolve(process.env.PAN_STATIC_DIR||'dist')));
app.use((err,req,res,next)=>{res.status(400).json({error:err.message||'No se pudo completar la operación.'});});
const server=app.listen(Number(process.env.PAN_PORT||38473),'127.0.0.1',async()=>{if(!desktopClient.state().enabled)await network.start();mercadoPago.startPolling();backups.start();console.log('Dulce Ana lista en http://127.0.0.1:'+server.address().port);});
let stopping=false;
function shutdown(){if(stopping)return;stopping=true;backups.close();network.close();const polling=mercadoPago.stopPolling();server.close(async()=>{await polling;continuity.close();db.close();process.exit(0);});server.closeIdleConnections();}
process.on('SIGTERM',shutdown);
process.on('SIGINT',shutdown);
if(process.env.PAN_MANAGED_BACKEND==='1'){
 process.stdin.setEncoding('utf8');let commands='';
 process.stdin.on('data',chunk=>{commands+=chunk;if(commands.includes('shutdown\n'))shutdown();if(commands.length>100)commands='';});
 process.stdin.on('end',shutdown);
}


