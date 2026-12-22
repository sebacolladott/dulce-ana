import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';
import forge from 'node-forge';
import { assert, validCuit, text } from './domain.js';
const dir=()=>process.env.PAN_DATA_DIR||path.resolve('data');
function secret(){fs.mkdirSync(dir(),{recursive:true});const p=path.join(dir(),'credentials.master');if(!fs.existsSync(p))fs.writeFileSync(p,randomBytes(32),{flag:'wx',mode:0o600});return fs.readFileSync(p);}
function write(name,value){const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',secret(),iv);const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);const p=path.join(dir(),name+'.enc');fs.writeFileSync(p+'.tmp',Buffer.concat([iv,cipher.getAuthTag(),encrypted]),{mode:0o600});fs.renameSync(p+'.tmp',p);}
function read(name){const p=path.join(dir(),name+'.enc');if(!fs.existsSync(p))return null;const b=fs.readFileSync(p),decipher=createDecipheriv('aes-256-gcm',secret(),b.subarray(0,12));decipher.setAuthTag(b.subarray(12,28));return JSON.parse(Buffer.concat([decipher.update(b.subarray(28)),decipher.final()]).toString('utf8'));}
export function activeCredentials(){const saved=read('arca-credentials');if(saved)return saved;
 if(process.env.ARCA_CERT_PATH&&process.env.ARCA_KEY_PATH&&fs.existsSync(process.env.ARCA_CERT_PATH)&&fs.existsSync(process.env.ARCA_KEY_PATH))return {certificate:fs.readFileSync(process.env.ARCA_CERT_PATH,'utf8'),privateKey:fs.readFileSync(process.env.ARCA_KEY_PATH,'utf8'),password:process.env.ARCA_KEY_PASSWORD,environment:process.env.ARCA_ENV==='production'?'production':'homologation'};
 return null;
}
export function credentialsInfo(){const c=activeCredentials(),pending=read('arca-pending');let expiry=null;try{expiry=c?forge.pki.certificateFromPem(c.certificate).validity.notAfter.toISOString():null;}catch{}
 return {configured:!!c,environment:c?.environment||(process.env.ARCA_ENV==='production'?'production':'homologation'),expiresAt:expiry,csr:pending?.csr||null,pendingCuit:pending?.cuit||null};
}
export function generateRequest(config){assert(validCuit(config.cuit),'Primero guardá un CUIT válido en Datos del negocio.');assert(text(config.name),'Completá la razón social.');
 const existing=read('arca-pending');if(existing?.cuit===config.cuit)return {csr:existing.csr,cuit:existing.cuit};
 const keys=forge.pki.rsa.generateKeyPair(2048),csr=forge.pki.createCertificationRequest();csr.publicKey=keys.publicKey;csr.setSubject([{name:'countryName',value:'AR'},{name:'organizationName',value:text(config.name)},{name:'commonName',value:'Pan Gestion'},{name:'serialNumber',value:`CUIT ${config.cuit}`}]);csr.sign(keys.privateKey,forge.md.sha256.create());
 const pem=forge.pki.certificationRequestToPem(csr);write('arca-pending',{cuit:config.cuit,csr:pem,privateKey:forge.pki.privateKeyToPem(keys.privateKey)});return {csr:pem,cuit:config.cuit};
}
export function importCredentials(input,config){assert(['homologation','production'].includes(input.environment),'Elegí un ambiente válido.');assert(validCuit(config.cuit),'Completá el CUIT del negocio.');
 assert(typeof input.certificate==='string'&&input.certificate.length<50000,'Certificado inválido.');let cert,key;
 try{cert=forge.pki.certificateFromPem(input.certificate);}catch{throw new Error('El certificado debe ser un archivo .crt o .pem en formato PEM.');}
 const now=new Date();assert(cert.validity.notBefore<=now&&cert.validity.notAfter>now,'El certificado está vencido o todavía no es válido.');
 const pending=read('arca-pending');const pem=input.privateKey||(pending?.cuit===config.cuit?pending.privateKey:null);assert(typeof pem==='string'&&pem.length<50000,'Seleccioná tu clave privada o generá primero la solicitud desde esta app.');
 try{key=input.password?forge.pki.decryptRsaPrivateKey(pem,input.password):forge.pki.privateKeyFromPem(pem);}catch{throw new Error('No se pudo abrir la clave privada. Revisá el archivo y su contraseña.');}
 assert(key&&cert.publicKey.n.equals(key.n)&&cert.publicKey.e.equals(key.e),'El certificado no corresponde a esta clave privada.');
 write('arca-credentials',{certificate:forge.pki.certificateToPem(cert),privateKey:forge.pki.privateKeyToPem(key),environment:input.environment});return credentialsInfo();
}
