import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp,rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { clientUrl } from './desktop-client.js';
const freePort=()=>new Promise(resolve=>{const s=net.createServer();s.listen(0,'127.0.0.1',()=>{const port=s.address().port;s.close(()=>resolve(port));});});
const call=async(port,route,body,status=200,key='',token='',terminal='')=>{const r=await fetch(`http://127.0.0.1:${port}/api${route}`,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json','X-Pan-Client':'desktop','X-Pan-Key':key,...(terminal ? {'X-Pan-Terminal':terminal,'X-Pan-Version':'0.23.0'} : {}),'Authorization':token?`Bearer ${token}`:''},...(body===undefined?{}:{body:JSON.stringify(body)})});const data=await r.json();assert.equal(r.status,status,JSON.stringify(data));return data;};
const start=async(dir,port)=>{const child=spawn(process.execPath,[process.env.PAN_TEST_BUNDLE?'runtime/server.cjs':'index.js'],{env:{...process.env,PAN_DATA_DIR:dir,PAN_PORT:String(port)},stdio:['ignore','pipe','pipe']});await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('error',reject);child.once('exit',code=>reject(Error(`Exit ${code}`)));});return child;};
const stop=child=>!child||child.exitCode!==null||child.signalCode!==null?Promise.resolve():new Promise(resolve=>{child.once('exit',resolve);child.kill();});
test('cliente instalado comparte servidor, persiste y no usa datos locales al desconectarse',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'pan-desktop-client-'));const hostPort=await freePort(),clientPort=await freePort(),lanPort=await freePort();let host,client;
 try{
  host=await start(path.join(dir,'host'),hostPort);client=await start(path.join(dir,'client'),clientPort);
  const localProduct=await call(clientPort,'/products',{name:'Solo local',sku:'LOCAL',stock:1,price:100,vat:21});
  const product=await call(hostPort,'/products',{name:'Compartido',sku:'SHARED',stock:2,price:500,vat:21});
  await call(hostPort,'/shifts/open',{opening:0});
  const lan=await call(hostPort,'/network',{enabled:true,port:lanPort});
  const target={enabled:true,url:`http://127.0.0.1:${lanPort}`,key:lan.key};
  await call(clientPort,'/client',{...target,key:'wrong'},400);
  assert.equal((await call(clientPort,'/client')).enabled,false);
  await call(clientPort,'/client',{...target,url:`http://127.0.0.1:${hostPort}`},400);
  await call(clientPort,'/client',target);
  let state=await call(clientPort,'/state');assert.equal(state.products[0].id,product.id);assert.equal(state.network.serverUrl,target.url);
  assert.equal((await call(clientPort,'/client')).key,undefined);
  await call(lanPort,'/client',undefined,403,lan.key);
  await call(lanPort,'/client',{enabled:false},403,lan.key);
  await call(clientPort,'/cafe/orders',{id:'desktop-cafe-order',kind:'takeaway',guests:1});
  assert.equal((await call(hostPort,'/state')).cafe.orders[0].id,'desktop-cafe-order');
  const terminal='desktop-terminal-001';
  const shift=await call(clientPort,'/shifts/open',{opening:0},200,'','',terminal);
  assert.equal((await call(clientPort,'/state',undefined,200,'','',terminal)).terminalId,terminal);
  const local="terminal-server-01";
  const monitor=await call(hostPort,"/server-status",undefined,200,"","",local);
  assert.equal(monitor.lan.enabled,true);
  assert.equal(monitor.lan.port,lanPort);
  assert.ok(monitor.dbBytes>0);
  assert.ok(!JSON.stringify(monitor).includes(lan.key));
  assert.equal(monitor.terminals.filter(t=>t.active).length,2);
  const remote=monitor.terminals.find(t=>t.id===terminal);
  assert.equal(remote.remote,true);
  assert.equal(remote.version,"0.23.0");
  assert.equal(remote.openedAt,shift.openedAt);
  const fromClient=await call(clientPort,"/server-status",undefined,200,"","",terminal);
  assert.equal(fromClient.terminals[0].id,terminal);
  assert.equal(fromClient.terminals[0].current,true);
  await call(hostPort,"/backups/create",{});
  assert.ok((await call(hostPort,"/server-status")).backup.lastManual);
  await call(clientPort,'/sales',{id:'desktop-client-sale-01',items:[{id:product.id,qty:1}],mode:'internal',payment:'Efectivo',type:11},200,'','',terminal);
  assert.equal((await call(hostPort,'/state')).sales[0].shiftId,shift.id);
  await stop(client);client=await start(path.join(dir,'client'),clientPort);
  assert.equal((await call(clientPort,'/state')).products[0].stock,1);
  await stop(host);host=undefined;
  await call(clientPort,'/state',undefined,503);
  assert.equal((await call(clientPort,'/client')).enabled,true);
  await call(clientPort,'/client',{enabled:false});
  state=await call(clientPort,'/state');assert.equal(state.products[0].id,localProduct.id);assert.equal(state.sales.length,0);
 }finally{await stop(host);await stop(client);await rm(dir,{recursive:true,force:true});}
});
test('dirección cliente solo admite servidor privado HTTP sin rutas ni redirecciones',()=>{
 assert.equal(clientUrl('http://192.168.1.20:38477/'),'http://192.168.1.20:38477');
 for(const value of ['https://example.com','http://8.8.8.8','http://169.254.169.254','http://user:pass@192.168.1.1','http://192.168.1.1/api','http://192.168.1.1/?x=1'])assert.throws(()=>clientUrl(value));
});


test('usuarios en terminal instalada: conectar a servidor protegido y revocar acceso',async()=>{
 const dir=await mkdtemp(path.join(os.tmpdir(),'pan-auth-client-'));const hp=await freePort(),cp=await freePort(),lp=await freePort();let host,client;
 try{
 host=await start(path.join(dir,'host'),hp);client=await start(path.join(dir,'client'),cp);
 const lan=await call(hp,'/network',{enabled:true,port:lp});
 const admin=await call(hp,'/auth/setup',{name:'Admin',username:'admin',pin:'123456'});
 const waiter=await call(hp,'/users',{name:'Mozo',username:'mozo',pin:'654321',role:'waiter'},200,'',admin.token);
 await call(cp,'/client',{enabled:true,url:`http://127.0.0.1:${lp}`,key:lan.key});
 await call(cp,'/state',undefined,401);
 const login=await call(cp,'/auth/login',{username:'mozo',pin:'654321'});
 const state=await call(cp,'/state',undefined,200,'',login.token);assert.equal(state.auth.user.id,waiter.id);
 await call(cp,'/sales',{},403,'',login.token);
 await call(cp,'/cafe/orders',{id:'auth-order',kind:'takeaway',guests:1},200,'',login.token);
 const hs=await call(hp,'/state',undefined,200,'',admin.token);assert.equal(hs.cafe.orders[0].createdBy.id,waiter.id);
 await call(hp,'/users',{...waiter,active:false},200,'',admin.token);
 await call(cp,'/state',undefined,401,'',login.token);
 }finally{await stop(host);await stop(client);await rm(dir,{recursive:true,force:true});}
});

