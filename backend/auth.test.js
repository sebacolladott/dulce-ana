import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {createAuth,actorContext} from './auth.js';

test('usuarios: permisos en servidor, PIN, revocación y auditoría',async()=>{
 const records=new Map(); const all=k=>[...records.values()].filter(x=>x.kind===k).map(x=>x.value);
 const auth=createAuth({get:(k,id)=>records.get(k+id)?.value,all,put:(kind,value)=>records.set(kind+value.id,{kind,value}),isClient:()=>false});
 const app=express();app.use(express.json());app.use((req,res,next)=>{req.panRemote=req.headers['x-test-remote']==='1';next()});app.use(auth.middleware);auth.routes(app);
 app.get('/api/state',(req,res)=>res.json(auth.state(req,{sales:[1],shifts:[1],customers:[1],arca:{configured:true,csr:'secret'}})));
 for(const path of ['/api/sales','/api/products','/api/cafe/orders','/api/backups/create'])app.post(path,(req,res)=>res.json({id:'test',actor:actorContext.getStore()}));
 app.use((err,req,res,next)=>res.status(400).json({error:err.message}));
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const call=async(path,body,token,remote=false)=>{const r=await fetch(`http://127.0.0.1:${server.address().port}/api${path}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`} :{}),...(remote?{'x-test-remote':'1'}:{})},body:body?JSON.stringify(body):undefined});return {status:r.status,body:await r.json()}};
 try {
 assert.equal((await call('/auth/status')).body.enabled,false);
 const initial={name:'Admin',username:'admin',pin:'123456'};
 assert.equal((await call('/auth/setup',initial,null,true)).status,400);
 const admin=(await call('/auth/setup',initial)).body.token;assert.ok(admin);
 assert.equal((await call('/auth/setup',initial)).status,400);
 assert.equal((await call('/state')).status,401);
 const cashier=(await call('/users',{name:'Caja',username:'caja',pin:'654321',role:'cashier'},admin)).body;
 const waiter=(await call('/users',{name:'Mozo',username:'mozo',pin:'987654',role:'waiter'},admin)).body;
 assert.equal(cashier.pinHash,undefined);assert.equal(cashier.salt,undefined);
 const ct=(await call('/auth/login',{username:'caja',pin:'654321'})).body.token;
 const wt=(await call('/auth/login',{username:'mozo',pin:'987654'})).body.token;
 assert.equal((await call('/server-status',undefined,ct)).status,403);
 assert.equal((await call('/server-status',undefined,wt)).status,403);
 assert.equal((await call('/products',{},ct)).status,403);
 assert.equal((await call('/users',{},ct)).status,403);
 assert.equal((await call('/backups/create',{},ct)).status,403);
 assert.equal((await call('/sales',{discount:10},ct)).status,403);
 assert.equal((await call('/sales',{},wt)).status,403);
 const sale=await call('/sales',{createdBy:{name:'Fake'}},ct);assert.equal(sale.status,200);assert.equal(sale.body.actor.id,cashier.id);
 assert.equal((await call('/cafe/orders',{},wt)).status,200);
 const ws=(await call('/state',undefined,wt)).body;assert.deepEqual(ws.sales,[]);assert.equal(ws.arca.csr,undefined);
 const users=(await call('/users',undefined,admin)).body;
 assert.ok(users.audit.some(a=>a.actor?.id===cashier.id&&a.action==='/api/sales'));
 const owner=users.users.find(u=>u.role==='admin');
 assert.equal((await call('/users',{...owner,active:false},admin)).status,400);
 assert.equal((await call('/users',{...cashier,pin:'111111'},admin)).status,200);
 assert.equal((await call('/state',undefined,ct)).status,401);
 assert.equal((await call('/users',{...waiter,active:false},admin)).status,200);
 assert.equal((await call('/state',undefined,wt)).status,401);
 for(let i=0;i<5;i++)assert.equal((await call('/auth/login',{username:'caja',pin:'000000'})).status,401);
 assert.equal((await call('/auth/login',{username:'caja',pin:'111111'})).status,429);
 assert.equal((await call('/auth/logout',{},admin)).status,200);
 assert.equal((await call('/users',undefined,admin)).status,401);
 }finally{await new Promise(r=>server.close(r));}
});

