import fs from 'node:fs';
import path from 'node:path';
import { createHash, createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import forge from 'node-forge';
import { XMLParser } from 'fast-xml-parser';
import { assert, fiscalTotals, localDate } from './domain.js';
import { activeCredentials, credentialsInfo } from './credentials.js';
const parser = new XMLParser({removeNSPrefix:true,parseTagValue:false});
const ns = 'http://ar.gov.afip.dif.FEV1/';
const escape = s => String(s).replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const tag = (k,v) => `<${k}>${escape(v)}</${k}>`;
let ticket;
let authentication;
export function credentialsReady() { return credentialsInfo().configured; }
export function resetAuthentication() { ticket=undefined; }
function endpoints() {
  // Production deliberately requires explicit operator configuration after homologation.
  const production = credentialsInfo().environment === 'production';
  return {production,wsaa:production?'https://wsaa.afip.gov.ar/ws/services/LoginCms':'https://wsaahomo.afip.gov.ar/ws/services/LoginCms',wsfe:production?'https://servicios1.afip.gov.ar/wsfev1/service.asmx':'https://wswhomo.afip.gov.ar/wsfev1/service.asmx'};
}
export const environment = () => endpoints().production ? 'production' : 'homologation';
async function soap(url,action,body) {
  const response = await fetch(url,{method:'POST',headers:{'Content-Type':'text/xml; charset=utf-8',SOAPAction:`"${action}"`},body:`<?xml version="1.0" encoding="UTF-8"?><soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"><soap:Body>${body}</soap:Body></soap:Envelope>`,signal:AbortSignal.timeout(35000)});
  const raw = await response.text();
  assert(raw.length < 2000000, 'Respuesta ARCA demasiado grande.');
  const result = parser.parse(raw)?.Envelope?.Body;
  if (result?.Fault) throw new Error(`ARCA: ${result.Fault.faultstring || 'Error SOAP'}`);
  assert(response.ok && result, `ARCA no respondió correctamente (${response.status}).`);
  return result;
}
async function authenticate() {
  if (!authentication) authentication = createTicket().finally(()=>{authentication=undefined;});
  return authentication;
}
async function createTicket() {
  if (ticket && ticket.expires > Date.now()+120000) return ticket;
  const credentials=activeCredentials();assert(credentials,'Conectá tu certificado desde Configuración → Conectar ARCA.');
  const certPem=credentials.certificate;
  const pem=credentials.privateKey;
  const cacheKey=createHash('sha256').update(pem).digest();
  const cacheId=createHash('sha256').update(certPem+environment()).digest('hex');
  const cacheDir=process.env.PAN_DATA_DIR||path.resolve('data');
  const cacheFile=path.join(cacheDir,`wsaa-${cacheId}.enc`);
  try {
    const encrypted=fs.readFileSync(cacheFile);
    const decipher=createDecipheriv('aes-256-gcm',cacheKey,encrypted.subarray(0,12));
    decipher.setAuthTag(encrypted.subarray(12,28));
    const cached=JSON.parse(Buffer.concat([decipher.update(encrypted.subarray(28)),decipher.final()]).toString('utf8'));
    if(cached.expires>Date.now()+120000){ticket=cached;return ticket;}
  } catch { /* Missing, expired or mismatched cache: request a new ticket. */ }
  const now = Date.now();
  const tra = `<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header><uniqueId>${Math.floor(now/1000)}</uniqueId><generationTime>${new Date(now-600000).toISOString()}</generationTime><expirationTime>${new Date(now+3600000).toISOString()}</expirationTime></header><service>wsfe</service></loginTicketRequest>`;
  const cert = forge.pki.certificateFromPem(certPem);
  const key = credentials.password ? forge.pki.decryptRsaPrivateKey(pem,credentials.password) : forge.pki.privateKeyFromPem(pem);
  assert(key, 'No se pudo abrir la clave privada.');
  const cms = forge.pkcs7.createSignedData(); cms.content = forge.util.createBuffer(tra,'utf8'); cms.addCertificate(cert);
  cms.addSigner({key,certificate:cert,digestAlgorithm:forge.pki.oids.sha256,authenticatedAttributes:[{type:forge.pki.oids.contentType,value:forge.pki.oids.data},{type:forge.pki.oids.messageDigest},{type:forge.pki.oids.signingTime,value:new Date()}]}); cms.sign();
  const encoded = forge.util.encode64(forge.asn1.toDer(cms.toAsn1()).getBytes());
  const result = await soap(endpoints().wsaa,'loginCms',`<loginCms xmlns="http://wsaa.view.sua.dvadac.desein.afip.gov"><in0>${encoded}</in0></loginCms>`);
  const ta = parser.parse(result.loginCmsResponse.loginCmsReturn).loginTicketResponse;
  ticket = {token:ta.credentials.token,sign:ta.credentials.sign,expires:Date.parse(ta.header.expirationTime)};
  assert(ticket.token&&ticket.sign&&Number.isFinite(ticket.expires),'Ticket de acceso inválido.');
  const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',cacheKey,nonce);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(ticket),'utf8'),cipher.final()]);
  fs.mkdirSync(cacheDir,{recursive:true});
  fs.writeFileSync(cacheFile+'.tmp',Buffer.concat([nonce,cipher.getAuthTag(),encrypted]),{mode:0o600});
  fs.renameSync(cacheFile+'.tmp',cacheFile);
  return ticket;
}
function errors(result) {
  const list = result?.Errors?.Err;
  if (list) throw new Error((Array.isArray(list)?list:[list]).map(e=>`${e.Code}: ${e.Msg}`).join('; '));
}
async function call(method,content,config) {
  const t = await authenticate();
  const auth = `<Auth>${tag('Token',t.token)}${tag('Sign',t.sign)}${tag('Cuit',config.cuit)}</Auth>`;
  const response = await soap(endpoints().wsfe,ns+method,`<${method} xmlns="${ns}">${auth}${content}</${method}>`);
  const result = response[`${method}Response`]?.[`${method}Result`];
  assert(result,'Respuesta ARCA incompleta.'); errors(result); return result;
}
export async function checkConnection(config) {
  const r = await call('FEParamGetPtosVenta','',config);
  const points = r.ResultGet?.PtoVenta || [];
  const list = Array.isArray(points)?points:[points];
  assert(list.some(p=>Number(p.Nro)===config.pos && p.Bloqueado !== 'S'), 'El punto de venta no está habilitado para estas credenciales.');
  return {ok:true,message:`Conexión verificada · punto de venta ${config.pos}`,environment:environment()};
}
export async function lastNumber(config,type) {
  const r = await call('FECompUltimoAutorizado',tag('PtoVta',config.pos)+tag('CbteTipo',type),config);
  const n=Number(r.CbteNro); assert(Number.isInteger(n) && n>=0,'Numeración ARCA inválida.'); return n;
}
export async function consult(config,sale) {
  return call('FECompConsultar',`<FeCompConsReq>${tag('CbteTipo',sale.type)}${tag('CbteNro',sale.number)}${tag('PtoVta',config.pos)}</FeCompConsReq>`,config);
}
export async function authorize(config,sale) {
  const totals = fiscalTotals(sale.lines,sale.type);
  const amount = cents => (cents/100).toFixed(2);
  const fields = {Concepto:1,DocTipo:sale.customer.docType,DocNro:sale.customer.doc,CbteDesde:sale.number,CbteHasta:sale.number,CbteFch:(sale.date||localDate()).replaceAll('-',''),ImpTotal:amount(totals.total),ImpTotConc:'0.00',ImpNeto:amount(totals.net),ImpOpEx:'0.00',ImpTrib:'0.00',ImpIVA:amount(totals.tax),MonId:'PES',MonCotiz:1,CondicionIVAReceptorId:sale.customer.vatId};
  const iva = totals.groups.length ? `<Iva>${totals.groups.map(g=>`<AlicIva>${tag('Id',g.id)}${tag('BaseImp',amount(g.base))}${tag('Importe',amount(g.tax))}</AlicIva>`).join('')}</Iva>` : '';
  const associated=sale.associated?`<CbtesAsoc><CbteAsoc>${tag('Tipo',sale.associated.type)}${tag('PtoVta',sale.associated.pos)}${tag('Nro',sale.associated.number)}${tag('Cuit',config.cuit)}${tag('CbteFch',sale.associated.date.replaceAll('-',''))}</CbteAsoc></CbtesAsoc>`:'';
  const request = `<FeCAEReq><FeCabReq><CantReg>1</CantReg>${tag('PtoVta',config.pos)}${tag('CbteTipo',sale.type)}</FeCabReq><FeDetReq><FECAEDetRequest>${Object.entries(fields).map(([k,v])=>tag(k,v)).join('')}${associated}${iva}</FECAEDetRequest></FeDetReq></FeCAEReq>`;
  return call('FECAESolicitar',request,config);
}
