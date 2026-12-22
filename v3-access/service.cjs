// Emulator adapter. Each authenticated request uses the caller's UID with Rules enabled.
const {initializeTestEnvironment}=require('@firebase/rules-unit-testing');
const {doc,getDocFromServer,runTransaction,setDoc,setLogLevel}=require('firebase/firestore');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {people,classes,edges}=require('./demo.cjs');
const {makeClass,project,patch,requireValue,validId}=require('./model.cjs');
const projectId='demo-esd-local-access';
const grant=(db,uid,id)=>doc(db,'esdUsers',uid,'classes',id);
const klass=(db,id)=>doc(db,'esdClasses',id);
const user=(db,id)=>doc(db,'esdUsers',id);
const get=async ref=>(await getDocFromServer(ref)).data();
const hash=p=>crypto.createHash('sha256').update(p.trim()).digest();
async function createService(port,passwords,policy=edges) {
  setLogLevel('silent');
  const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port,
    rules:fs.readFileSync(path.join(__dirname,'firestore.rules'),'utf8')}});
  // Only this bootstrap uses elevated rights. It runs against a fresh, loopback demo database.
  await env.withSecurityRulesDisabled(async ctx=>{
    const db=ctx.firestore();
    for(const [uid,data] of Object.entries(people))await setDoc(user(db,uid),data);
    for(const [id,data] of Object.entries(classes))await setDoc(klass(db,id),data);
    for(const [key,data] of Object.entries(policy))await setDoc(grant(db,...key.split('/')),data);
  });
  const classIndex=new Set(Object.keys(classes));
  const clients=new Map(),secrets=new Map(Object.keys(people).map(id=>[id,hash(passwords[id])]));
  function client(uid) {
    if(!clients.has(uid)) clients.set(uid,env.authenticatedContext(uid,{firebase:{sign_in_provider:'custom'},v3Gateway:true}).firestore());
    return clients.get(uid);
  }
  async function login({name,password,admin}) {
    const uid=Object.keys(people).find(k=>k.toLowerCase()===String(name).trim().toLowerCase());
    requireValue(uid&&typeof password==='string'&&crypto.timingSafeEqual(hash(password),secrets.get(uid))
      && (people[uid].role==='admin')===admin,'LOGIN',401);
    await get(user(client(uid),uid));
    return uid;
  }
  async function snapshot(uid){
    const db=client(uid),me=await get(user(db,uid)),admin=me.role==='admin',visible=[],teachers=[];
    // Enumeration stays server-side. No names, IDs, grants or counts of hidden classes are returned.
    for(const id of classIndex){
      let c;
      try{c=await get(klass(db,id))}catch(e){if(e.code==='permission-denied')continue;throw e}
      if(!c||c.archived)continue;
      const g=await get(grant(db,uid,id))||{};
      const rights=admin?['info','students','points','remove'].filter(k=>g[k]===true):me.teacherActions;
      const scope=me.role==='dept_head' && me.adminScope;
      const scoped=scope && scope.center===me.center && c.center===me.center && c.kind==='academic';
      const permitted=key=>scope.mode==='full'||scope[key]?.includes(id);
      visible.push({...project(id,c),rights:scoped?
        [...(permitted('edit')?['info','students','points']:[]),...(permitted('remove')?['remove']:[])]:rights});
    }
    if(admin||me.role==='dept_head'){
      if(!admin)teachers.push({id:uid,name:me.name,role:me.role,assignedClassIds:visible.map(v=>v.id),assignedCenters:[me.center]});
      for(const [target,p] of Object.entries(people)){
        if(p.center!==me.center||p.role==='admin'||!p.enabled||(!admin&&p.role==='dept_head'))continue;
        const profile=await get(user(db,target)), assigned=[];
        for(const c of visible.filter(v=>v.info.centerName===me.center && (admin||v.info.kind==='academic'))){
          if((await get(grant(db,target,c.id)))?.view)assigned.push(c.id);
        }
        teachers.push({id:target,name:profile.name,role:profile.role,assignedClassIds:assigned,assignedCenters:[profile.center]});
      }
    }else teachers.push({id:uid,name:me.name,role:me.role,assignedClassIds:visible.map(v=>v.id),assignedCenters:[me.center]});
    return {uid,role:me.role,center:me.center,teachers,classes:visible};
  }
  async function execute(uid,req){
    const db=client(uid);
    if(req.action==='snapshot')return snapshot(uid);
    if(req.action==='create'){
      const actor=await get(user(db,uid));
      if(actor.role==='dept_head'&&actor.adminScope&&req.kind==='academic')
        requireValue(actor.adminScope.mode==='full'&&actor.adminScope.center===actor.center,'FORBIDDEN',403);
      requireValue(actor.createKinds.includes(req.kind)&&req.center===actor.center,'FORBIDDEN',403);
      const id='class-'+crypto.randomUUID(),input={id,kind:req.kind,centerName:actor.center,students:[],
        ownerTeacherId:req.kind==='dojo'?uid:''};
      const data=makeClass(input,{students:[]});
      const changes=patch(data,{rev:1,action:'info',value:req.value});
      requireValue(changes?.name);
      Object.assign(data,changes,{rev:1,createdBy:uid});
      await runTransaction(db,async tx=>{
        tx.set(klass(db,id),data);
        if(actor.role!=='admin')tx.set(grant(db,uid,id),{view:true});
      });
      classIndex.add(id);
      return {id};
    }
    const {id,target}=req;
    requireValue(validId(id),'BAD_ID');
    const ref=klass(db,id);
    if(req.action==='read'){
      const c=await get(ref);requireValue(c&&!c.archived,'FORBIDDEN',403);return project(id,c);
    }
    if(req.action==='assign'){
      requireValue(validId(target)&&typeof req.view==='boolean'&&uid!==target,'FORBIDDEN',403);
      return runTransaction(db,async tx=>{
        const person=(await tx.get(user(db,uid))).data();
        requireValue(['admin','dept_head'].includes(person.role),'FORBIDDEN',403);
        const teacher=(await tx.get(user(db,target))).data();
        // Heads need not read student records to assign a class. Rules check the live class and center.
        const c=person.role==='admin'?(await tx.get(ref)).data():classes[id];
        if(person.role==='dept_head')requireValue(c?.kind==='academic' && teacher?.role!=='dept_head','FORBIDDEN',403);
        requireValue(teacher?.enabled&&teacher.role!=='admin'&&teacher.center===person.center&&c?.center===person.center&&!c.archived,'FORBIDDEN',403);
        const access=grant(db,target,id),old=(await tx.get(access)).data();
        if(req.view&&!old)tx.set(access,{view:true});
        if(!req.view&&old)tx.delete(access);
        return {ok:true};
      });
    }
    return runTransaction(db,async tx=>{
      const c=(await tx.get(ref)).data();requireValue(c&&!c.archived,'FORBIDDEN',403);
      const delta=patch(c,req);
      if(delta)tx.update(ref,delta);
      return project(id,{...c,...delta});
    });
  }
  // Server-only projection. Do not send a public index of student or class names.
  async function parentReport({name,dob}){
    const norm=v=>String(v||'').toLocaleLowerCase('vi').trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
    requireValue(norm(name).length>=2&&/^\d{7,8}$/.test(dob),'PARENT',403);
    let result;
    await env.withSecurityRulesDisabled(async ctx=>{
      const db=ctx.firestore(),matches=[];
      for(const id of classIndex){
        const c=await get(klass(db,id));if(!c||c.archived||c.kind!=='academic')continue;
        const info=project(id,c).info;
        for(const s of info.students){
          const digits=String(s.dob||'').replace(/\D/g,'');
          const forms=[digits];
          if(digits.length===8)forms.push(Number(digits.slice(0,2))+digits.slice(2),digits.slice(0,2)+Number(digits.slice(2,4))+digits.slice(4));
          if(norm(s.name)===norm(name)&&forms.includes(dob))matches.push({...info,students:[s]});
        }
      }
      requireValue(matches.length===1,'PARENT',403);
      result={classes:matches};
    });
    return result;
  }
  return {env,login,execute,snapshot,client,parentReport};
}
module.exports={createService,projectId};