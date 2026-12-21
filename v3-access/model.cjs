const {isDeepStrictEqual:equal}=require('node:util');
function requireValue(ok, code='INVALID',status=400) {
  if (!ok) throw Object.assign(new Error(code),{status});
}
const validId=id=>typeof id==='string' && /^[A-Za-z0-9_-]{1,180}$/.test(id) &&
  !['__proto__','prototype','constructor'].includes(id);
const profileKeys=['name','englishName','dob','curriculum','videoUrl'];
const dojoKeys=['fullName','englishName','dob','shortName','baseShortName','creatureIdx'];
const gradeKeys=['hideVocab','hideGrammar','hideListening','hideReading','hideWriting','hideAvg','testMode','testScore','avgScore','overallBadge','scores','fbAttitude','fbSkills','fbOrientation','customNotes','speaking'];
const metaKeys=['name','term','curriculum'];
function clean(x) {
  if(typeof x==='string') requireValue(!/[<>]/.test(x) && x.length<=16000);
  if(x && typeof x==='object')for(const [k,v] of Object.entries(x)){
    requireValue(validId(k));clean(v);
  }
}
function select(obj,keys){return Object.fromEntries(keys.filter(k=>Object.hasOwn(obj,k)).map(k=>[k,obj[k]]))}
function split(students,dojo=false,previous={}) {
  requireValue(Array.isArray(students));
  const seen=new Set(),marks={...previous},profiles=[];
  for(const s of students){
    requireValue(validId(s?.id)&&!seen.has(s.id));seen.add(s.id);
    const profile=select(s,dojo?dojoKeys:profileKeys);
    requireValue(typeof (dojo?profile.fullName:profile.name)==='string' && (dojo?profile.fullName:profile.name).trim());
    if(dojo){
      requireValue(Number.isSafeInteger(s.points)&&Number.isSafeInteger(s.creatureIdx));
      if(s.points!==0 || Object.hasOwn(previous,s.id))marks[s.id]=s.points;
    }else{
      const grade={scores:{},speaking:{},customNotes:[],...select(s,gradeKeys)};
      requireValue(grade.scores && grade.speaking && Array.isArray(grade.customNotes));
      if(Object.hasOwn(previous,s.id)||Object.values(grade).some(v=>!blank(v)))marks[s.id]=grade;
    }
    profiles.push({id:s.id,...profile});
  }
  return [profiles,marks];
}
function blank(v){return v===''||v===false||v==null||(typeof v==='object'&&Object.values(v).every(blank))}
function makeClass(meta,dojo){
  requireValue(validId(meta.id)&&meta.centerName&&Array.isArray(meta.students));
  const [profiles,grades]=split(meta.students),[dojoProfiles,points]=split(dojo.students,true);
  return {center:meta.centerName,kind:meta.kind,ownerTeacherId:meta.ownerTeacherId||'',
    name:meta.name,curriculum:meta.curriculum||'',term:meta.term||'',archived:false,rev:1,
    profiles,grades,dojoProfiles,points,attendance:dojo.attendance||{},
    hatchThreshold:dojo.hatchThreshold||10,adultThreshold:dojo.adultThreshold||20,receipt:''};
}
function project(id,c) {
  const info={id,centerName:c.center,kind:c.kind,...select(c,metaKeys),ownerTeacherId:c.ownerTeacherId};
  if(c.kind==='academic')info.students=c.profiles.map(p=>({...p,scores:{},speaking:{},customNotes:[],...c.grades[p.id]}));
  return {id,rev:c.rev,info,dojo:{hatchThreshold:c.hatchThreshold,adultThreshold:c.adultThreshold,
    students:c.dojoProfiles.map(p=>({...p,points:c.points[p.id]??0})),attendance:c.attendance},receipt:c.receipt};
}
function patch(c,req) {
  requireValue(req.rev===c.rev,'CONFLICT',409);
  const next={};
  if(req.action==='archive')next.archived=true;
  else if(req.action==='info'){
    requireValue(Object.keys(req.value).every(k=>metaKeys.includes(k)));
    for(const [k,v] of Object.entries(req.value)){
      requireValue(typeof v==='string'&&v.length<=250&&(k!=='name'||v.trim()));
      next[k]=v;
    }
  }else if(req.action==='academic'){
    requireValue(c.kind==='academic');
    [next.profiles,next.grades]=split(req.value,false,c.grades);
    for(const old of c.profiles) if(!next.profiles.some(p=>p.id===old.id))requireValue(req.removed?.includes(old.id),'REMOVAL_NOT_CONFIRMED');
  }else if(req.action==='dojo'){
    const d=req.value;
    requireValue(/^[a-f0-9]{32}$/.test(req.receipt)&&req.receipt!==c.receipt);
    [next.dojoProfiles,next.points]=split(d.students,true,c.points);
    for(const old of c.dojoProfiles)if(!next.dojoProfiles.some(p=>p.id===old.id))requireValue(req.removed?.includes(old.id),'REMOVAL_NOT_CONFIRMED');
    requireValue(Number.isSafeInteger(d.hatchThreshold)&&Number.isSafeInteger(d.adultThreshold)&&d.hatchThreshold>0&&d.adultThreshold>d.hatchThreshold);
    Object.assign(next,select(d,['attendance','hatchThreshold','adultThreshold']));
  }else requireValue(false);
  clean(next);
  for(const k of Object.keys(next))if(equal(next[k],c[k]))delete next[k];
  if(!Object.keys(next).length)return null;
  if(req.action==='dojo')next.receipt=req.receipt;
  return {...next,rev:c.rev+1};
}
module.exports={makeClass,project,patch,requireValue,validId};