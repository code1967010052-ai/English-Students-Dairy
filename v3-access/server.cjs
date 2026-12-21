const path=require('node:path'),fs=require('node:fs'),cp=require('node:child_process');
const http=require('node:http'),crypto=require('node:crypto');
const {createService,projectId}=require('./service.cjs');
const {people,edges,classes}=require('./demo.cjs');
const {requireValue}=require('./model.cjs');
const {render}=require('./view.cjs');
const runtime=path.join(process.env.USERPROFILE,'ESD-V3-Rollback','preview-8a141d6a','runtime');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const host='127.0.0.1',port=18246;
function policy(){
  if(!fs.existsSync(path.join(__dirname,'policy.local.json')))return edges;
  const config=JSON.parse(read('policy.local.json')),result={...edges};
  for(const [key,v] of Object.entries(config)){
    const [uid,id,...extra]=key.split('/');
    requireValue(!extra.length&&people[uid]?.role==='admin'&&classes[id]?.center,'INVALID_GRANT');
    if(v===null){delete result[key];continue}
    requireValue(Object.entries(v).every(([k,b])=>['view','info','students','points','remove','legacy'].includes(k)&&typeof b==='boolean'));
    if(people[uid].center!==classes[id].center)requireValue(v.view&&v.legacy,'CROSS_CENTER_NOT_APPROVED');
    result[key]=v;
  }
  return result;
}
async function start(passwords,httpPort=4183,grants=policy()){
  const html=render(read('../index.html'),read('client.js'));
  const java=path.join(runtime,'jre/jdk-21.0.13.1+2-jre/bin/java.exe');
  const proc=cp.spawn(java,['-jar',path.join(runtime,'firestore.jar'),'--host',host,'--port',String(port),'--project_id',projectId],{cwd:runtime,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let ready=false;
  const detect=data=>{if(data.toString().includes('Dev App Server is now running'))ready=true};
  proc.stderr.on('data',detect);proc.stdout.on('data',detect);
  const stop=()=>proc.kill();
  process.once('exit',stop);
  for(let n=0;n<160&&!ready&&proc.exitCode===null;n++)await new Promise(r=>setTimeout(r,100));
  if(!ready||proc.exitCode!==null){stop();throw Error('Emulator unavailable or port in use')}
  const service=await createService(port,passwords,grants);
  const sessions=new Map(),attempts=new Map();
  let origin;
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('X-Frame-Options','DENY');
    const send=(code,o)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
    try{
      const url=new URL(req.url,origin);
      requireValue(req.headers.host===new URL(origin).host,'HOST',403);
      if(req.method==='GET'&&['/','/index.html'].includes(url.pathname)){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'"});res.end(html);return;
      }
      if(req.method==='GET'&&/^\/(assets\/[\w .-]+\.(png|mp3)|favicon.png|og-image.png)$/.test(decodeURIComponent(url.pathname))){
        const f=path.join(__dirname,'..',decodeURIComponent(url.pathname));
        const buf=fs.readFileSync(f);res.writeHead(200,{'Content-Type':f.endsWith('.png')?'image/png':'audio/mpeg'});res.end(buf);return;
      }
      requireValue(req.method==='POST'&&url.pathname==='/api'&&req.headers.origin===origin&&req.headers['content-type']==='application/json','BAD_REQUEST',403);
      let text='';req.setEncoding('utf8');
      for await(const part of req){text+=part;requireValue(text.length<1000000)}
      const body=JSON.parse(text);
      const token=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
      if(body.action==='login'||body.action==='report'){
        const key=req.socket.remoteAddress,now=Date.now(),recent=(attempts.get(key)||[]).filter(t=>now-t<60000);
        requireValue(recent.length<10,'RATE_LIMIT',429);attempts.set(key,[...recent,now]);
        if(body.action==='report'){requireValue(!token,'FORBIDDEN',403);return send(200,await service.parentReport(body))}
        const uid=await service.login(body);
        const snapshot=await service.snapshot(uid);
        const id=crypto.randomBytes(32).toString('hex');
        sessions.set(id,{uid,expires:Date.now()+3600000});attempts.delete(key);
        return send(200,{token:id,snapshot});
      }
      const session=sessions.get(token);
      requireValue(session?.expires>Date.now(),'LOGIN',401);
      if(body.action==='logout'){sessions.delete(token);return send(200,{ok:true})}
      const out=await service.execute(session.uid,body);send(200,out);
    }catch(e){
      const code=e.code==='permission-denied'?403:(e.status||400);
      send(code,{error:code===403?'FORBIDDEN':code===409?'CONFLICT':code===401?'LOGIN':'REJECTED'});
    }
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(httpPort,host,resolve));
  origin='http://'+host+':'+server.address().port;
  return {service,origin,close:async()=>{server.close();await service.env.cleanup();stop();process.off('exit',stop)}};
}
module.exports={start,policy};
if(require.main===module){
  const passwords=Object.fromEntries(Object.keys(people).map(uid=>[uid,crypto.randomBytes(9).toString('base64url')]));
  start(passwords).then(s=>{
    console.log('Local demo only',s.origin);console.table(passwords);
    process.on('SIGINT',async()=>{await s.close();process.exit(0)});
  }).catch(e=>{console.error(e.message);process.exit(1)});
}