import { Worker } from "node:worker_threads";
export function mirrorCopy(folder, name, bytes, onDone) {
  const worker = new Worker(
    `
 const {parentPort,workerData:d}=require('node:worker_threads');
 const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
 const hash=x=>createHash('sha256').update(x).digest('hex');
 const target=path.join(d.folder,d.name),temp=target+'.tmp';let fd;
 try{fs.mkdirSync(d.folder,{recursive:true});fd=fs.openSync(temp,'wx',0o600);fs.writeFileSync(fd,d.bytes);fs.fsyncSync(fd);fs.closeSync(fd);fd=undefined;
 if(hash(fs.readFileSync(temp))!==hash(d.bytes))throw Error('La segunda copia no coincide con el archivo original.');
 fs.renameSync(temp,target);parentPort.postMessage({ok:true});
 }catch(e){if(fd!==undefined)fs.closeSync(fd);try{fs.unlinkSync(temp);}catch{}parentPort.postMessage({error:e.message});}
 `,
    { eval: true, workerData: { folder, name, bytes } },
  );
  let done = false;
  const finish = (error) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    onDone(error);
  };
  const timer = setTimeout(() => {
    finish(
      "La segunda ubicación no respondió en 15 segundos. La copia principal se conserva.",
    );
    worker.terminate();
  }, 15000);
  worker.once("message", (r) => finish(r.error || ""));
  worker.once("error", (e) => finish(e.message));
  worker.once("exit", (code) => {
    if (!done)
      finish("La segunda copia terminó sin confirmación (" + code + ").");
  });
  return () => {
    done = true;
    clearTimeout(timer);
    worker.terminate();
  };
}
