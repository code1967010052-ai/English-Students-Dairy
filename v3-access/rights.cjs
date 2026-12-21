// Offline operator control. There is no corresponding HTTP endpoint or second admin tier.
const fs=require('node:fs'),path=require('node:path');
const {people,classes}=require('./demo.cjs');
const {policy}=require('./server.cjs');
const file=path.join(__dirname,'policy.local.json');
function decide(uid,id,choices,current){
  const p=Object.hasOwn(people,uid)&&people[uid], c=Object.hasOwn(classes,id)&&classes[id];
  if(!p||p.role!=='admin'||!c)throw Error('Expected an individual administrator and an existing class.');
  const key=uid+'/'+id,old=current[key]||{};
  const external=p.center!==c.center;
  if(external&&!(old.legacy&&old.view))throw Error('No verified V3 access to this center.');
  if(!choices.length||choices.some(k=>!['view','info','students','points','remove','reset'].includes(k))||
    (choices.includes('reset')&&choices.length!==1))throw Error('Use view, info, students, points, remove or reset.');
  const rights=choices.includes('reset')?null:{view:true,...(external?{legacy:true}:{}),...Object.fromEntries(choices.map(k=>[k,true]))};
  return rights;
}
function configure(uid,id,choices){
  const rights=decide(uid,id,choices,policy()),key=uid+'/'+id;
  const update=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
  update[key]=rights;
  fs.writeFileSync(file,JSON.stringify(update,null,2)+'\n');
  return rights;
}
if(require.main===module){
  const [uid,id,...options]=process.argv.slice(2);
  if(!uid)console.table(policy());
  else console.log('Local policy for next demo start:',configure(uid,id,options));
}
module.exports={configure,decide};