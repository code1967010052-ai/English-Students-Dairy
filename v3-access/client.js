// Loaded inside the V3 module by the loopback demo server only.
let scope=null, accessRows=new Map(), token=sessionStorage.getItem('esd-demo-session')||'';
const localOnly=()=>showToast('Chức năng này cần dịch vụ V3 theo trung tâm. Bản thử không kết nối dữ liệu thật.','⚠️');
const can=(id,action)=>accessRows.get(id)?.rights.includes(action)===true;
const deny=()=>showToast('Bạn chưa được cấp quyền này cho lớp.','🔒');
const withRight=(id,key,fn)=>can(id,key)?fn():deny();
const classKey=r=>{if(typeof r!=='string'||!r.startsWith('dojo_class_'))throw Error('LEGACY_BLOCKED');return r.slice(11)};
const doc=(_db,_col,key)=>key;
const firestoreSetDoc=async()=>{throw Error('LEGACY_BLOCKED')};
async function api(body) {
  const r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)});
  const data=await r.json();
  if(!r.ok)throw Object.assign(Error(data.error),{status:r.status});
  return data;
}
const snapshotOf=row=>({exists:()=>true,data:()=>({payload:JSON.stringify(row.dojo),writeNonce:row.receipt}),metadata:{}});
const getDocFromServer=async ref=>snapshotOf(await api({action:'read',id:classKey(ref)}));
const getDoc=getDocFromServer;
function onSnapshot(ref,cb){
  const id=classKey(ref);
  const timer=setInterval(async()=>{
    try{
      const row=await api({action:'read',id});
      if(!dojoDirtyClassIds.has(id)&&!dojoWrites.has(id)&&JSON.stringify(row.dojo)!==dojoCloudBase.get(id))cb(snapshotOf(row));
    }catch(e){if(e.status===403||e.status===401){clearInterval(timer);location.reload()}}
  },5000);
  return ()=>clearInterval(timer);
}
async function firestoreRunTransaction(_db,work) {
  // Keep V3 three-way merging, deletion receipts and the existing queue. Retry from a fresh revision.
  for(let n=0;n<4;n++){
    let base,write;
    const out=await work({
      get:async r=>{base=await api({id:classKey(r),action:'read'});return snapshotOf(base)},
      set:(r,v)=>{if(classKey(r)!==base.id)throw Error('CLASS_MISMATCH');write=v}
    });
    if(!write)return out;
    try{
      const id=base.id;
      const saved=await api({id,action:'dojo',rev:base.rev,receipt:write.writeNonce,value:JSON.parse(write.payload),removed:[...(dojoRemovedStudents.get(id)||[])]});
      const prev=accessRows.get(id);
      if(prev&&prev.rev===base.rev)prev.rev=saved.rev;
      return out;
    }catch(e){if(e.status!==409)throw e}
  }
  throw Error('CONFLICT');
}
function clearScopedCache(allowed=new Set()){
  for(const key of Object.keys(sessionStorage)){
    if(!/^demo-(local|pending)-/.test(key))continue;
    if(!allowed.has(key))sessionStorage.removeItem(key);
  }
}
function installScope(s) {
  scope=s;accessRows=new Map(s.classes.map(c=>[c.id,c]));
  currentSessionRole=s.role; loggedInTeacherId=s.role==='admin'?null:s.uid;
  personnelLogin=s.role==='admin'?{role:'admin'}:s.role==='dept_head'?{id:s.uid,center:s.center}:null;
  DOJO_LOCAL_PREFIX='demo-local-'+s.uid+'-';DOJO_PENDING_PREFIX='demo-pending-'+s.uid+'-';
  clearScopedCache(new Set(s.classes.flatMap(c=>[DOJO_LOCAL_PREFIX+c.id,DOJO_PENDING_PREFIX+c.id])));
  const visible=s.classes.map(c=>structuredClone(c.info));
  coreState={centerName:s.center,centers:[...new Set([s.center,...visible.map(c=>c.centerName)])],teachers:s.teachers,
    classes:visible.filter(c=>c.kind==='academic'),dojoOnlyClasses:visible.filter(c=>c.kind==='dojo'),archivedDojoOnlyClasses:[],catalogVersion:1};
  academicServerBase=structuredClone(coreState);academicOnlyMain=false;
  isInitialCloudSyncDone=true;isCloudConnected=true;db={};mainDocRef='scoped';
  updateCloudBadge('online','Emulator • '+s.center);
}
const signature=s=>JSON.stringify([s.uid,s.role,s.center,s.classes.map(c=>[c.id,c.rights])]);
async function checkScope(){
  if(!scope||!token)return;
  try{
    const fresh=await api({action:'snapshot'});
    if(signature(fresh)!==signature(scope))location.reload();
  }catch(e){if(e.status===403||e.status===401){sessionStorage.removeItem('esd-demo-session');location.reload()}}
}
async function loginScoped(admin) {
  const input=$id(admin?'loginAdminPassInput':'loginTeacherPassInput');
  const name=$id(admin?'scopedAdminName':'loginTeacherUsernameInput').value;
  const error=$id(admin?'loginAdminError':'loginTeacherError');
  try{
    const result=await api({action:'login',admin,name,password:input.value});
    token=result.token;sessionStorage.setItem('esd-demo-session',token);
    installScope(result.snapshot);closeStaffLoginModal();
    if(currentSessionRole==='foreign_teacher')window.setAppLanguage('en');
    if(currentSessionRole==='independent_teacher')await openDojoClassPointsPortal();else enterStaffDashboard();
  }catch(e){error.textContent='Không thể đăng nhập. Kiểm tra tài khoản và mật khẩu.';error.classList.remove('hidden')}
  finally{input.value=''}
}
window.verifyTeacherRoleLogin=()=>loginScoped(false);
window.verifyAdminRoleLogin=()=>loginScoped(true);
window.goHome=async()=>{
  await flushPendingAutoSaveAndCommitHistory();await flushDojoSyncIfPending();
  if(token)await api({action:'logout'}).catch(()=>{});
  clearScopedCache();sessionStorage.removeItem('esd-demo-session');location.reload();
};
getAccessibleClasses=()=>coreState.classes;
getAccessibleDojoClasses=()=>[...coreState.classes.map(c=>({...c,isDojoOnly:false})),...coreState.dojoOnlyClasses.map(c=>({...c,isDojoOnly:true,centerName:'⭐ LỚP TÍCH ĐIỂM RIÊNG CỦA TÔI'}))];
getAccessibleCentersForCurrentUser=()=>coreState.centers;
saveMainLocal=saveAuditLocal=saveRestoreLocal=()=>{};
recordAuditLog=()=>false;
canCurrentUserDeleteStudents=()=>can(activeStaffClassId,'students');
function reportError(e){
  if(e.status===403)deny();else showToast('Chưa lưu. Kiểm tra quyền, kết nối hoặc tải lại phiên bản lớp mới nhất.','⚠️');
}
async function change(id,action,value,extra={}){
  const old=accessRows.get(id);
  if(!old)throw Object.assign(Error('FORBIDDEN'),{status:403});
  const saved=await api({action,id,value,rev:old.rev,...extra});
  Object.assign(old,saved);return saved;
}
syncMainToCloud=async(_force,_skip,target)=>{
  const id=target?.classId||activeStaffClassId,c=coreState.classes.find(v=>v.id===id);
  if(!c)return false;
  const saved=await change(id,'academic',structuredClone(c.students),{removed:[...deletedStudentIds]});
  const previous=academicServerBase.classes.find(v=>v.id===id);
  if(previous)Object.assign(previous,structuredClone(saved.info));
  return true;
};
persistAllSegments=async(notify=true,message='Đã lưu.',opts={syncMain:true})=>{
  try{
    if(!opts.syncMain||opts.syncRestore)throw Error('UNSUPPORTED');
    if(!await syncMainToCloud(true,false,opts.studentTarget))throw Error('EMPTY');
    if(notify)showToast(message,'✅');return true;
  }catch(e){reportError(e);return false}
};
const applyFields=applyStudentEditorFieldsToMemory;
applyStudentEditorFieldsToMemory=()=>{
  const st=coreState.classes.find(c=>c.id===activeStaffClassId)?.students.find(s=>s.id===activeStaffStudentId);
  if(!st)return null;
  const before=structuredClone(st),updated=applyFields();
  for(const key of new Set([...Object.keys(st),...Object.keys(before)])){
    const kind=['id','name','englishName','dob','videoUrl','curriculum'].includes(key)?'students':'points';
    if(!can(activeStaffClassId,kind)){
      if(Object.hasOwn(before,key))st[key]=before[key];else delete st[key];
    }
  }
  return updated;
};
async function rename(id,fields){
  if(!can(id,'info'))return deny();
  try{
    const saved=await change(id,'info',fields);
    const item=[...coreState.classes,...coreState.dojoOnlyClasses].find(c=>c.id===id);
    Object.assign(item,fields);
    if(item.kind==='academic')renderStaffDashboard();else {renderDojoHorizontalClasses();renderDojoWorkspace()}
    showToast('Đã cập nhật thông tin lớp.','✅');
  }catch(e){reportError(e)}
}
window.saveClassAndCenterInfo=()=>rename(activeStaffClassId,{name:$id('cfg-className').value.trim(),curriculum:$id('cfg-curriculum').value.trim(),term:$id('cfg-term').value.trim()});
window.editCurrentDojoOnlyClass=()=>withRight(activeDojoClassId,'info',()=>{
  const row=accessRows.get(activeDojoClassId).info;
  const name=window.prompt('Tên lớp tích điểm riêng',row.name);
  if(!name?.trim())return;
  const curriculum=window.prompt('Ghi chú / giáo trình',row.curriculum);
  if(curriculum!==null)return rename(row.id,{name:name.trim(),curriculum:curriculum.trim()});
});
function archive(id){
  if(!can(id,'remove'))return deny();
  openConfirmModal('Xóa lớp học?', 'Ẩn lớp khỏi danh sách và giữ lại dữ liệu để có thể khôi phục.',async()=>{
    try{await change(id,'archive');location.reload()}catch(e){reportError(e)}
  });
}
window.deleteCurrentClass=()=>archive(activeStaffClassId);
window.confirmDeleteCurrentDojoOnlyClass=()=>archive(activeDojoClassId);
async function createScoped(kind){
  const academic=kind==='academic';
  const value={name:$id(academic?'newClassName':'newDojoOnlyClassName').value.trim(),
    curriculum:$id(academic?'newClassCurriculum':'newDojoOnlyClassNote').value.trim(),
    term:academic?$id('newClassTerm').value.trim():''};
  if(!value.name)return showToast('Hãy nhập tên lớp.','⚠️');
  try{
    const center=academic?$id('newClassCenterSelect').value:scope.center;
    const {id}=await api({action:'create',kind,value,center});
    const fresh=await api({action:'snapshot'});installScope(fresh);
    if(academic){closeCreateClassModal();activeStaffClassId=id;renderStaffDashboard()}
    else{closeCreateDojoOnlyClassModal();activeDojoClassId=id;await openDojoClassPointsPortal()}
  }catch(e){reportError(e)}
}
window.confirmCreateClass=()=>createScoped('academic');
window.confirmCreateDojoOnlyClass=()=>createScoped('dojo');
const modeButton=openStaffModeChoiceScreen,gradeButton=openFinalGradingDashboard;
function permissionButtons(){
  for(const id of ['btnModeChoiceManageTeachers','btnAdminManageTeachers']){
    const btn=$id(id);if(btn)btn.classList.toggle('hidden',!['admin','dept_head'].includes(scope?.role));
  }
}
window.openStaffModeChoiceScreen=(...args)=>{modeButton(...args);permissionButtons()};
window.openFinalGradingDashboard=(...args)=>{gradeButton(...args);permissionButtons()};
const blocked=['openScoreLayoutEditor','applySkillVisibilityToAllStudents','openAdminSystemModal',
 'registerIndependentTeacherAccount','openChangeOwnPassModal','openCenterManagerModal','adminSaveTeacherAssignments','adminDeleteSelectedTeacher','adminCreateNewTeacher','adminRelinkOrphanedDojoClasses','importDataFromJson','exportDataAsJson','forceSyncToCloud','adminRestoreArchivedDojoClass'];
for(const name of blocked)window[name]=localOnly;
function guardActions(names,permission,dojo){
  for(const name of names){
    const fn=window[name];if(!fn)continue;
    window[name]=(...args)=>withRight(dojo?activeDojoClassId:activeStaffClassId,permission,()=>fn(...args));
  }
}
guardActions(['addNewStudentToClass','deleteSelectedStudent','confirmBatchAddStudents','openBatchAddStudentsModal','applyStudentCurriculumToAll','applyClassCurriculumToAllStudents'],'students',false);
guardActions(['dojoImportStudentNamesList','dojoRemoveStudentFromList','dojoUpdateStudentName','dojoUpdateStudentDob','dojoUpdateStudentEnglishName','shuffleDojoClassMonsters','openDojoMonsterPickerModal'],'students',true);
guardActions(['dojoUpdateStudentDirectPoints','dojoApplyPointsToSelected','finishDojoGroupScoring','confirmResetDojoClassPoints','onDojoEggRightClick'],'points',true);
guardActions(['dojoUpdateHatchThreshold'],'info',true);
const left=window.onDojoEggLeftClick;
window.onDojoEggLeftClick=(...args)=>dojoMultiSelectMode?left(...args):withRight(activeDojoClassId,dojoAttendanceMode||dojoMonsterMode?'students':'points',()=>left(...args));
function updateAccessButtons(){
  for(const el of document.querySelectorAll('[onclick="openScoreLayoutEditor()"],[onclick="applySkillVisibilityToAllStudents()"]'))el.hidden=true;
  for(const [selector,id,key] of [
    ['[onclick="saveClassAndCenterInfo()"]',activeStaffClassId,'info'],
    ['[onclick="deleteCurrentClass()"]',activeStaffClassId,'remove'],
    ['#btnDeleteDojoOnlyClass',activeDojoClassId,'remove'],['#btnEditDojoOnlyClass',activeDojoClassId,'info'],
    ['#staffStudentAddBtnsRow button,#btnAdminDeleteStudent',activeStaffClassId,'students'],
    ['#vnTeacherBasicInfoSection input,#ft-englishNameInput',activeStaffClassId,'students'],
    ['#vnTeacherScoresAndFeedbackSection input,#vnTeacherScoresAndFeedbackSection textarea',activeStaffClassId,'points']
  ])for(const el of document.querySelectorAll(selector))el.disabled=!can(id,key);
  for(const input of document.querySelectorAll('#cfg-className,#cfg-curriculum,#cfg-term'))input.disabled=!can(activeStaffClassId,'info');
  for(const input of document.querySelectorAll('[onchange^="dojoUpdateStudent"]'))input.disabled=!can(activeDojoClassId,input.type==='number'?'points':'students');
  if($id('cfg-centerNameSelect'))$id('cfg-centerNameSelect').disabled=true;
}
const refreshLock=updateConcurrentEditLockBanner;
updateConcurrentEditLockBanner=()=>{
  refreshLock();
  if(!getActiveForeignLockForClass(activeStaffClassId))updateAccessButtons();
};
const originalQuickAllowed=quickAllowed;
quickAllowed=kind=>originalQuickAllowed(kind) && (kind==='view' ? can(activeDojoClassId,'students')||can(activeDojoClassId,'points') : can(activeDojoClassId,kind));
const staffRender=renderStaffClassAndListOnly,dojoRender=renderDojoWorkspace;
renderStaffClassAndListOnly=(...a)=>{staffRender(...a);updateConcurrentEditLockBanner()};
renderDojoWorkspace=(...a)=>{dojoRender(...a);updateAccessButtons()};
const panel=document.createElement('dialog');
panel.className='rounded-3xl p-5 shadow-2xl w-full max-w-lg text-slate-800';
panel.innerHTML='<form method="dialog"><button class="float-right font-bold" aria-label="Đóng">✕</button></form><h3 class="font-black text-xl">Phân quyền lớp</h3><p class="text-sm my-2"></p><select class="w-full border rounded-xl p-2"></select><div id="scopeRows" class="space-y-3 mt-4"></div>';
document.body.append(panel);
const picker=panel.querySelector('select'),box=panel.querySelector('#scopeRows');
function listRights(){
  const person=scope.teachers.find(t=>t.id===picker.value);
  box.replaceChildren();
  for(const row of accessRows.values()){
    if(person&&(row.info.centerName!==scope.center || (scope.role==='dept_head' && row.info.kind!=='academic')))continue;
    const line=document.createElement('label'),name=document.createElement('span');
    line.className='flex gap-2 items-center border-b pb-2 text-sm';
    name.textContent=row.info.name;line.append(name);
    if(!person){
      const label=document.createElement('span');label.className='ml-auto text-indigo-700 font-semibold';
      label.textContent=['Xem',...row.rights.map(k=>({info:'Sửa lớp',students:'Học sinh',points:'Điểm',remove:'Xóa'})[k])].join(' · ');line.append(label);
    }else{
      const check=document.createElement('input');check.type='checkbox';check.checked=person.assignedClassIds.includes(row.id);
      check.onchange=async()=>{
        check.disabled=true;
        try{
          await api({action:'assign',id:row.id,target:person.id,view:check.checked});
          person.assignedClassIds=check.checked?[...new Set([...person.assignedClassIds,row.id])]:person.assignedClassIds.filter(id=>id!==row.id);
          showToast('Đã lưu phân công.','✅');
        }catch(e){check.checked=!check.checked;reportError(e)}finally{check.disabled=false}
      };
      line.prepend(check);
    }
    box.append(line);
  }
}
picker.onchange=listRights;
window.openTeacherManagerView=async()=>{
  if(!['admin','dept_head'].includes(scope?.role))return deny();
  try{
    const fresh=await api({action:'snapshot'});
    if(signature(fresh)!==signature(scope))return location.reload();
    scope.teachers=fresh.teachers;
    panel.querySelector('p').textContent=scope.center+' • Chọn giáo viên để giao hoặc thu hồi lớp.';
    picker.replaceChildren(new Option('Quyền của tôi',''),...scope.teachers.filter(t=>t.id!==scope.uid).map(t=>new Option(t.name,t.id)));
    listRights();panel.showModal();
  }catch(e){reportError(e)}
};
parentReadState={classes:[]};
window.onParentDobInput=()=>{
  $id('parentDobMatchedSection').classList.add('hidden');
  $id('clearParentDobBtn').classList.toggle('hidden',!$id('parentDobInput').value);
  $id('parentDobHintText').textContent='Nhập chính xác họ tên và ngày sinh để xem phiếu.';
};
window.verifyParentAccess=async()=>{
  try{
    const record=await api({action:'report',name:$id('parentDobInput').value,dob:$id('parentPasswordInput').value.trim()});
    parentReadState=record;
    selectedParentClassId=record.classes[0].id;selectedParentStudentId=record.classes[0].students[0].id;
    $id('parentPasswordInput').value='';$id('parentLoginBox').classList.add('hidden');
    $id('parentReportResult').classList.remove('hidden');$id('parentResetLookupBtn').classList.remove('hidden');
    renderParentReportCard();
  }catch(e){$id('parentLoginErrorText').textContent='Không xác minh được thông tin học sinh.';$id('parentLoginError').classList.remove('hidden')}
};
coreState=structuredClone(initialCoreState);
window.setAppLanguage(currentAppLang);
updateCloudBadge('loading','Bản thử phân quyền cục bộ');
if(token)api({action:'snapshot'}).then(s=>{installScope(s);enterStaffDashboard()}).catch(()=>sessionStorage.removeItem('esd-demo-session'));
window.addEventListener('focus',checkScope);
setInterval(checkScope,8000);