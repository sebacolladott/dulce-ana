import { isIP } from 'node:net';
import { privateAddress } from './network.js';
export function clientUrl(value) {
  let url;
  try {url=new URL(String(value));}catch{throw Error('Ingresá la dirección completa del servidor, por ejemplo http://192.168.1.20:38477.');}
  if(url.protocol!=='http:' || isIP(url.hostname)!==4 || !privateAddress(url.hostname) || url.username || url.password || url.search || url.hash || url.pathname!=='/') throw Error('Usá la dirección HTTP con IP privada y puerto que muestra Dulce Ana en la PC servidor.');
  return url.origin;
}
export function createDesktopClient(read,write,network) {
  let settings=read() || {id:'main',enabled:false,url:'',key:''};
  let changing=false;
  const state=()=>({enabled:settings.enabled,url:settings.url});
  async function configure(body) {
    if(changing) throw Error('Esperá a que termine la conexión.');
    changing=true;
    try {
      if(body.enabled!==true){settings={id:'main',enabled:false,url:'',key:''};write(settings);return state();}
      if(network.state(false).enabled) throw Error('Desactivá el servidor local de esta PC antes de usarla como cliente.');
      const url=clientUrl(body.url),key=String(body.key||'').trim();
      if(!key) throw Error('Ingresá la clave del servidor.');
      let response;
      try {response=await fetch(url+'/api/state',{headers:{'X-Pan-Client':'desktop','X-Pan-Key':key},signal:AbortSignal.timeout(6000),redirect:'error'});}catch{throw Error('No se pudo conectar. Verificá que el servidor de Dulce Ana esté en ejecución, la dirección y el firewall.');}
      const data=await response.json().catch(()=>null);
      const needsLogin=response.status===401&&data?.code==='AUTH_REQUIRED'&&data?.network?.client;
      if(!response.ok&&!needsLogin) throw Error(data?.error||'El servidor rechazó la conexión.');
      if(!needsLogin&&(!data?.network?.client || !Array.isArray(data.products))) throw Error('La dirección no corresponde al servidor de red local de Dulce Ana.');
      settings={id:'main',enabled:true,url,key};write(settings);return state();
    } finally {changing=false;}
  }
  async function proxy(req,res,next) {
    if(!settings.enabled || !req.path.toLowerCase().startsWith('/api/')) return next();
    if(req.panRemote) return res.status(403).json({error:'Esta PC funciona como cliente, no como servidor.'});
    const target={...settings};
    try {
      const response=await fetch(target.url+req.originalUrl,{method:req.method,headers:{'Content-Type':'application/json','X-Pan-Client':'desktop','X-Pan-Key':target.key,'X-Pan-Epoch':req.headers['x-pan-epoch']||'',...(req.headers['x-pan-version'] ? {'X-Pan-Version':req.headers['x-pan-version']} : {}),...(req.headers['x-pan-terminal'] ? {'X-Pan-Terminal':req.headers['x-pan-terminal']} : {}),'Authorization':req.headers.authorization||''},...(['GET','HEAD'].includes(req.method)?{}:{body:JSON.stringify(req.body)}),signal:AbortSignal.timeout(115000),redirect:'error'});
      const value=await response.json().catch(()=>null);
      if(!value) return res.status(502).json({error:'El servidor no respondió con datos de Dulce Ana. Revisá su dirección en Red local.'});
      if(req.path.toLowerCase()==='/api/state' && value.network) value.network={...value.network,serverUrl:target.url};
      if(req.path.toLowerCase()==='/api/network') value.serverUrl=target.url;
      return res.status(response.status).json(value);
    } catch {return res.status(503).json({error:'No se pudo contactar a la PC servidor. Revisá que siga encendida y conectada. Si estabas confirmando una venta, revisá Comprobantes al reconectar antes de repetirla.'});}
  }
  return {state,configure,proxy};
}

