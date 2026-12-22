import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { assert } from './domain.js';
const exec=promisify(execFile);
const script=()=>{const entry=path.resolve(process.argv[1]||'index.js');return path.join(path.dirname(entry),'print.ps1');};
const powershell=()=>path.join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
async function invoke(args){assert(process.platform==='win32','La impresión directa requiere Windows. Usá el diálogo de impresión.');try{const {stdout}=await exec(powershell(),['-NoProfile','-NonInteractive','-File',script(),...args],{windowsHide:true,timeout:60000,maxBuffer:100000});return JSON.parse(stdout.trim());}catch(e){throw new Error('No se pudo completar la impresión en Windows. Revisá la impresora y la cola de impresión. '+String(e.stderr||e.message).slice(0,350));}}
export async function listPrinters(){if(process.platform!=='win32')return [];const r=await invoke(['-List']);return Array.isArray(r)?r:r?[r]:[];}
export function validatePng(value){assert(typeof value==='string'&&value.startsWith('data:image/png;base64,')&&value.length<10000000,'Imagen de impresión inválida o demasiado grande.');const bytes=Buffer.from(value.slice(22),'base64');assert(bytes.length>24&&bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),'Se requiere una imagen PNG.');const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20);assert(w>=100&&w<=1600&&h>0&&h<=32000&&w*h<=30000000,'El ticket excede el tamaño de impresión admitido.');return bytes;}
export async function printBitmap({image,printer,width}){assert([58,80].includes(width),'Ancho de papel inválido.');const bytes=validatePng(image);const printers=await listPrinters();const selected=printers.find(p=>p.name===printer);assert(selected&&!selected.virtual,'Seleccioná una impresora física instalada. Para PDF usá el diálogo de impresión.');
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pan-print-'));try{const bitmap=path.join(dir,'ticket.png'),job=path.join(dir,'job.json');await fs.writeFile(bitmap,bytes);await fs.writeFile(job,JSON.stringify({printer,width,bitmap}),{encoding:'utf8'});return await invoke(['-JobPath',job]);}finally{await fs.rm(dir,{recursive:true,force:true});}}
