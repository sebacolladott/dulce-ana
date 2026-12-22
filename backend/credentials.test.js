import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import forge from 'node-forge';
import { generateRequest, credentialsInfo, activeCredentials, importCredentials } from './credentials.js';
test('asistente CSR, importación validada, persistencia cifrada y ausencia de secretos públicos',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pan-credentials-')),old=process.env.PAN_DATA_DIR;process.env.PAN_DATA_DIR=dir;
 try{
  const config={cuit:'20123456786',name:'Comercio de prueba'};
  assert.throws(()=>generateRequest({cuit:'123',name:'Invalid'}),/CUIT/);
  const generated=generateRequest(config);assert.equal(generateRequest(config).csr,generated.csr);
  const request=forge.pki.certificationRequestFromPem(generated.csr);assert.equal(request.verify(),true);assert.equal(request.subject.getField({name:'serialNumber'}).value,'CUIT 20123456786');
  const cert=forge.pki.createCertificate();cert.publicKey=request.publicKey;cert.serialNumber='01';cert.validity.notBefore=new Date(Date.now()-60000);cert.validity.notAfter=new Date(Date.now()+86400000);cert.setSubject(request.subject.attributes);cert.setIssuer([{name:'commonName',value:'TEST ONLY'}]);const issuer=forge.pki.rsa.generateKeyPair(2048);cert.sign(issuer.privateKey,forge.md.sha256.create());
  const certificate=forge.pki.certificateToPem(cert);
  assert.throws(()=>importCredentials({certificate,privateKey:forge.pki.privateKeyToPem(issuer.privateKey),environment:'homologation'},config),/no corresponde/);
  const info=importCredentials({certificate,environment:'homologation'},config);assert.equal(info.configured,true);assert.ok(activeCredentials().privateKey.includes('PRIVATE KEY'));
  assert.equal(JSON.stringify(credentialsInfo()).includes('PRIVATE KEY'),false);assert.equal((await fs.readFile(path.join(dir,'arca-credentials.enc'),'utf8')).includes('PRIVATE KEY'),false);
  assert.throws(()=>importCredentials({certificate:'invalid',environment:'production'},config),/PEM/);assert.equal(credentialsInfo().environment,'homologation');
  cert.validity.notAfter=new Date(Date.now()-1000);cert.sign(issuer.privateKey);assert.throws(()=>importCredentials({certificate:forge.pki.certificateToPem(cert),environment:'production'},config),/vencido/);
 }finally{if(old===undefined)delete process.env.PAN_DATA_DIR;else process.env.PAN_DATA_DIR=old;await fs.rm(dir,{recursive:true,force:true});}
});

