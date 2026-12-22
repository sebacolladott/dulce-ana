import http from 'node:http';
import os from 'node:os';
import { randomBytes, timingSafeEqual, createHash } from 'node:crypto';

export const privateAddress = ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(ip || '');
export const lanAddresses = () => [...new Set(Object.values(os.networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal && privateAddress(i.address)).map(i => i.address))];
const digest = value => createHash('sha256').update(String(value || '')).digest();
export function createNetwork(app, read, write) {
  let listener, failure = '', changing = false;
  let settings = read() || {id:'main',enabled:false,port:38477,key:randomBytes(24).toString('hex')};
  const state = remote => remote
    ? {client:true,enabled:true,port:settings.port}
    : {client:false,enabled:!!listener,error:failure,port:settings.port,key:settings.key,urls:lanAddresses().map(ip=>`http://${ip}:${settings.port}`)};
  async function configure(value) {
    if (changing) throw Error('Esperá a que termine el cambio de red.');
    changing = true;
    try {
      const port = Number(value.port ?? settings.port);
      if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Puerto inválido (1024–65535).');
      const next = {...settings,enabled:value.enabled===true,port,key:value.rotate ? randomBytes(24).toString('hex') : settings.key};
      if (next.enabled && (!listener || port !== settings.port)) {
        const fresh = http.createServer((req,res)=>{req.panRemote=true;app(req,res);});
        await new Promise((resolve,reject)=>{fresh.once('error',reject);fresh.listen(port,'0.0.0.0',()=>{fresh.removeListener('error',reject);resolve();});});
        const old = listener; listener = fresh;
        if(old){old.close();old.closeAllConnections();}
      } else if (!next.enabled && listener) {
        listener.close();listener.closeAllConnections();listener=undefined;
      }
      settings=next;failure='';write(settings);return state(false);
    } finally {changing=false;}
  }
  const guard = (req,res,next) => {
    if (!req.panRemote) return next();
    if (!privateAddress(req.socket.remoteAddress) || !['127.0.0.1','localhost',...lanAddresses()].includes(req.hostname)) return res.status(403).json({error:'Acceso disponible solo en la red local.'});
    if(req.headers.origin && req.headers.origin !== `http://${req.headers.host}`) return res.status(403).json({error:'Origen no permitido.'});
    const routePath = req.path.toLowerCase();
    if(routePath.startsWith('/api')) {
      if(!timingSafeEqual(digest(req.headers['x-pan-key']),digest(settings.key))) return res.status(401).json({error:'Ingresá la clave que aparece en Red local en la PC servidor.'});
      if(routePath.startsWith('/api/arca/') && ['/api/arca/csr','/api/arca/credentials'].some(route=>routePath.startsWith(route))) return res.status(403).json({error:'Configurá los certificados desde la PC servidor.'});
      if(routePath.startsWith('/api/network') && req.method!=='GET') return res.status(403).json({error:'Administrá la red desde la PC servidor.'});
    }
    next();
  };
  const start = async () => {if(settings.enabled)try{await configure(settings);}catch(e){failure=e.message;}};
  return {guard,state,configure,start,close:()=>{listener?.close();listener?.closeAllConnections();}};
}
