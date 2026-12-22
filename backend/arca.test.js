import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import forge from 'node-forge';
import { XMLParser } from 'fast-xml-parser';
import { authorize, checkConnection, lastNumber } from './arca.js';
test('WSAA firma CMS y WSFE envía A/C con IVA y ambiente de homologación',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pan-arca-test-'));
 const original=global.fetch,previous={...process.env};const calls=[];
 try {
  const keys=forge.pki.rsa.generateKeyPair(2048),cert=forge.pki.createCertificate();cert.publicKey=keys.publicKey;cert.serialNumber='01';cert.validity.notBefore=new Date();cert.validity.notAfter=new Date(Date.now()+86400000);cert.setSubject([{name:'commonName',value:'LOCAL TEST ONLY'}]);cert.setIssuer(cert.subject.attributes);cert.sign(keys.privateKey,forge.md.sha256.create());
  process.env.PAN_DATA_DIR=dir;process.env.ARCA_CERT_PATH=path.join(dir,'test.pem');process.env.ARCA_KEY_PATH=path.join(dir,'key.pem');delete process.env.ARCA_KEY_PASSWORD;process.env.ARCA_ENV='homologation';
  await fs.writeFile(process.env.ARCA_CERT_PATH,forge.pki.certificateToPem(cert));await fs.writeFile(process.env.ARCA_KEY_PATH,forge.pki.privateKeyToPem(keys.privateKey));
  global.fetch=async(url,options)=>{
   calls.push({url,body:options.body});let inner;
   if(url.includes('LoginCms')){
    const doc=new XMLParser({removeNSPrefix:true}).parse(options.body);const der=forge.util.decode64(doc.Envelope.Body.loginCms.in0);const cms=forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(der));
    assert.ok(cms.certificates.length===1);assert.ok(der.length>1000);
    const ta=`<loginTicketResponse><header><expirationTime>${new Date(Date.now()+3600000).toISOString()}</expirationTime></header><credentials><token>TEST_TOKEN</token><sign>TEST_SIGN</sign></credentials></loginTicketResponse>`;
    inner=`<loginCmsResponse><loginCmsReturn><![CDATA[${ta}]]></loginCmsReturn></loginCmsResponse>`;
   }else if(options.body.includes('FEParamGetPtosVenta'))inner='<FEParamGetPtosVentaResponse><FEParamGetPtosVentaResult><ResultGet><PtoVenta><Nro>1</Nro><Bloqueado>N</Bloqueado></PtoVenta></ResultGet></FEParamGetPtosVentaResult></FEParamGetPtosVentaResponse>';
   else if(options.body.includes('FECompUltimoAutorizado'))inner='<FECompUltimoAutorizadoResponse><FECompUltimoAutorizadoResult><CbteNro>4</CbteNro></FECompUltimoAutorizadoResult></FECompUltimoAutorizadoResponse>';
   else inner='<FECAESolicitarResponse><FECAESolicitarResult><FeDetResp><FECAEDetResponse><Resultado>A</Resultado><CAE>12345678901234</CAE><CAEFchVto>20261122</CAEFchVto></FECAEDetResponse></FeDetResp></FECAESolicitarResult></FECAESolicitarResponse>';
   return new Response(`<soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${inner}</soap:Body></soap:Envelope>`,{status:200});
  };
  const config={cuit:'20123456786',pos:1};assert.equal((await checkConnection(config)).ok,true);assert.equal(await lastNumber(config,11),4);
  const sale={type:11,number:5,customer:{docType:96,doc:'12345678',vatId:5},lines:[{total:12100,net:10000,tax:2100,vat:21}]};
  assert.equal((await authorize(config,sale)).FeDetResp.FECAEDetResponse.Resultado,'A');
  assert.match(calls.at(-1).body,/<ImpNeto>121.00<\/ImpNeto>/);assert.match(calls.at(-1).body,/<ImpIVA>0.00<\/ImpIVA>/);assert.doesNotMatch(calls.at(-1).body,/<Iva>/);
  await authorize(config,{...sale,type:1});assert.match(calls.at(-1).body,/<ImpIVA>21.00<\/ImpIVA>/);assert.match(calls.at(-1).body,/<CondicionIVAReceptorId>5<\/CondicionIVAReceptorId>/);
  const associated = { type: 11, pos: 1, number: 4, date: '2026-11-18' };
  await authorize(config, {...sale, type: 12, associated});
  assert.match(calls.at(-1).body, /<CbteTipo>12<\/CbteTipo>/);
  assert.match(calls.at(-1).body, /<CbtesAsoc><CbteAsoc><Tipo>11<\/Tipo>/);
  assert.match(calls.at(-1).body, /<ImpIVA>0.00<\/ImpIVA>/);
  assert.doesNotMatch(calls.at(-1).body, /<Iva>/);
  await authorize(config, {...sale, type: 7, associated: {...associated, type: 6}});
  assert.match(calls.at(-1).body, /<CbteTipo>7<\/CbteTipo>/);
  assert.match(calls.at(-1).body, /<ImpIVA>21.00<\/ImpIVA>/);
  assert.ok(calls.every(c=>c.url.includes('homo')));assert.equal(calls.filter(c=>c.url.includes('LoginCms')).length,1);
 } finally {global.fetch=original;for(const k of ['PAN_DATA_DIR','ARCA_CERT_PATH','ARCA_KEY_PATH','ARCA_KEY_PASSWORD','ARCA_ENV']){if(previous[k]===undefined)delete process.env[k];else process.env[k]=previous[k];}await fs.rm(dir,{recursive:true,force:true});}
});
