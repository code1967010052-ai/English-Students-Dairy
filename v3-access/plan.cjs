// Pure, offline staging step. No file access, network access, credential export or database writes.
const {isDeepStrictEqual:equal}=require('node:util');
const {validId,makeClass,project,requireValue}=require('./model.cjs');
const protectedIds=['dojo-only-1797039659645-qry','dojo-only-1797210912522-dte'];
function plan(bundle,verified) {
  const m=bundle.coreState, rows={}, roster={}, grants={};
  const centers=new Set(m.centers);
  requireValue(Array.isArray(m.classes)&&Array.isArray(m.dojoOnlyClasses)&&Array.isArray(m.teachers),'MAIN_INVALID');
  requireValue(!m.archivedDojoOnlyClasses?.length,'ARCHIVE_REVIEW');
  for(const [kind,items] of [['academic',m.classes],['dojo',m.dojoOnlyClasses]]){
    for(const item of items){
      const id=item.id,center=verified.classCenters[id];
      requireValue(validId(id)&&!Object.hasOwn(rows,id)&&centers.has(center),'CENTER_OR_ID_REVIEW');
      requireValue(!item.centerName || item.centerName===center,'CENTER_CONFLICT');
      const dojo=bundle.dojoByClass[id];
      requireValue(Array.isArray(dojo?.students),'MISSING_DOJO');
      if(kind==='dojo')requireValue(validId(item.ownerTeacherId),'OWNER_MISSING');
      const meta=bundle.dojoMetaByClass?.[id];
      if(meta)requireValue(meta.id===id&&meta.ownerTeacherId===item.ownerTeacherId,'OWNER_CONFLICT');
      const row=makeClass({...item,kind,centerName:center,students:kind==='dojo'?[]:item.students},dojo);
      const rebuilt=project(id,row);
      for(const original of [item,dojo]){
        const out=original===item?rebuilt.info:rebuilt.dojo;
        for(const [key,v] of Object.entries(original)){
          if(key!=='students')requireValue(equal(out[key],v),'UNMAPPED_CLASS_FIELD');
          else for(const [i,st] of v.entries())for(const [field,value] of Object.entries(st))
            requireValue(equal(out.students?.[i]?.[field],value),'UNMAPPED_STUDENT_FIELD');
        }
      }
      rows[id]=row;
    }
  }
  for(const id of protectedIds)requireValue(rows[id]?.kind==='dojo'&&rows[id].dojoProfiles.length>0,'PROTECTED_CLASS_MISSING');
  for(const id of Object.keys(bundle.dojoByClass))requireValue(Object.hasOwn(rows,id),'ORPHAN_DOJO');
  for(const [uid,actor] of Object.entries(verified.accounts)){
    requireValue(validId(uid)&&centers.has(actor.center),'ACCOUNT_INVALID');
    const admin=actor.role==='admin';
    const source=m.teachers.find(t=>t.id===uid);
    requireValue(admin?!source:source&&actor.role===source.role,'ROLE_REVIEW');
    requireValue(['admin','teacher','dept_head','independent_teacher','foreign_teacher'].includes(actor.role),'INVALID_ROLE');
    requireValue(admin||!actor.teacherActions?.some(k=>!['info','students','points','remove'].includes(k)),'INVALID_ACTION');
    roster[uid]={name:admin?actor.name:source.name,center:actor.center,role:actor.role,enabled:true,
      teacherActions:admin?[]:(actor.teacherActions||[]),createKinds:actor.createKinds||[]};
    for(const id of actor.view||[]){
      const c=rows[id];requireValue(Object.hasOwn(rows,id),'UNKNOWN_CLASS');
      if(c.center!==actor.center){
        requireValue(verified.legacy?.[uid]?.includes(id),'CROSS_CENTER_REVIEW');
        grants[uid+'/'+id]={view:true,legacy:true};
      }else if(!admin)grants[uid+'/'+id]={view:true};
    }
    if(!admin)for(const [id,c] of Object.entries(rows)){
      const legacy=source.assignedClassIds?.includes(id)||c.ownerTeacherId===uid||
        (['foreign_teacher','dept_head'].includes(actor.role)&&c.kind==='academic'&&source.assignedCenters?.includes(c.center));
      if(legacy)requireValue(grants[uid+'/'+id]||verified.revoked?.[uid]?.includes(id),'REVIEW_PREVIOUS_GRANT');
    }
  }
  for(const t of m.teachers)requireValue(Object.hasOwn(roster,t.id),'UNMAPPED_STAFF');
  for(const c of Object.values(rows))if(c.kind==='dojo'&&c.ownerTeacherId!=='admin')
    requireValue(Object.hasOwn(roster,c.ownerTeacherId),'UNMAPPED_OWNER');
  return {classes:rows,people:roster,edges:grants};
}
module.exports={plan};