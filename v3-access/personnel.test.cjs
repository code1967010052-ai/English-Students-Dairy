const {JSDOM}=require('jsdom'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const w=new JSDOM(html,{url:'http://localhost/',runScripts:'outside-only',pretendToBeVisual:true}).window;
const d=w.document,$=id=>d.getElementById(id),hidden=id=>$(id).classList.contains('hidden');
w.scrollTo=()=>{};w.TextEncoder=TextEncoder;w.structuredClone=structuredClone;
Object.defineProperty(w,'crypto',{value:crypto.webcrypto});
const password='demo-only',hash=crypto.createHash('sha256').update(password).digest('hex');
const profile=(id,role,assignedCenters,assignedClassIds=[])=>({id,name:id,password:hash,dob:'01011990',role,assignedCenters,assignedClassIds,gender:'male',canViewHistory:false,canDeleteStudents:false});
const A='Anh Apro',B='Athena',dojo=['dojo-only-1797039659645-qry','dojo-only-1797210912522-dte'];
const main={centers:[A,B],centerName:A,teachers:[
 profile('tam','dept_head',[A]),profile('vn','teacher',[A],['a']),profile('solo','independent_teacher',[A]),
 profile('foreign','foreign_teacher',[A]),profile('athena','teacher',[B],['b']),
 profile('multi','teacher',[A,B],['a','b',...dojo]),profile('missing','dept_head',[]),profile('ambiguous','dept_head',[A,B])],
 classes:['a','a2','b'].map(id=>({id,name:id,centerName:id==='b'?B:A,students:[]})),
 dojoOnlyClasses:dojo.map(id=>({id,name:id,ownerTeacherId:'multi',students:[{id:'d',points:12,creatureIdx:3}]}))};
const orig=JSON.stringify(main.dojoOnlyClasses);
const db={main:JSON.stringify(main),staff:JSON.stringify(main.teachers)};
let writes=0;
w.getDocFromServer=async key=>({exists:()=>true,data:()=>({payload:db[key]})});
w.firestoreRunTransaction=async(_,work)=>{
 for(let retry=0;retry<2;retry++){
  const staged={};
  const result=await work({get:async key=>{assert(!Object.keys(staged).length);return {exists:()=>true,data:()=>({payload:db[key]})}},
    update:(key,data)=>{assert(['main','staff'].includes(key));staged[key]=data.payload}});
  if(!retry){const live=JSON.parse(db.main);live.classes[2].term='concurrent';db.main=JSON.stringify(live)}
  else {Object.assign(db,staged);writes++;return result}
 }
};
const code=d.querySelector('script[type=module]').textContent.replace(/^\s*import .*$/gm,'')
 .replace(/const ADMIN_MASTER_HASH = .*;/,'const ADMIN_MASTER_HASH = "'+hash+'";').split('window.addEventListener("pagehide", saveTabStaffSession);')[0];
w.fixture=structuredClone(main);
w.eval('(()=>{'+code+'\n'+[
 "coreState=ensureValidCoreState(window.fixture);mainDocRef='main';staffDocRef='staff';isInitialCloudSyncDone=true;",
 "window.resetDemo=()=>{personnelLogin=null;currentSessionRole=null;loggedInTeacherId=null;",
 "$id('teacherManagerView').classList.add('hidden');$id('parentView').classList.add('hidden')};",
 "window.inject=id=>modalTempAssignedClassIds.add(id);",
 "window.forge=()=>{currentSessionRole='admin';loggedInTeacherId=null};",
 "window.restoreDemo=restoreTabStaffSession;})();"].join('\n'));
async function login(name){
 w.resetDemo();
 if(name==='admin'){$('loginAdminPassInput').value=password;await w.verifyAdminRoleLogin()}
 else {$('loginTeacherUsernameInput').value=name;$('loginTeacherPassInput').value=password;await w.verifyTeacherRoleLogin()}
 await w.openTeacherManagerView();
}
const staff=id=>JSON.parse(db.staff).find(t=>t.id===id);
async function run(){
 for(const name of ['vn','solo','foreign','missing','ambiguous']){
  await login(name);assert(hidden('teacherManagerView')&&hidden('btnModeChoiceManageTeachers'),name);
  await w.adminCreateNewTeacher();await w.adminSaveTeacherAssignments();w.quickDeleteTeacherById('vn');
  await w.openCreateClassModal();assert(hidden('createClassModal'));
  w.forge();await w.openTeacherManagerView();assert(hidden('teacherManagerView'));assert.equal(writes,0);
 }
 w.resetDemo();w.sessionStorage.setItem('ipro_portal_staff_tab_session_v1',JSON.stringify({role:'admin',view:'teacherManagerView',savedAt:Date.now()}));
 await w.restoreDemo();await w.openTeacherManagerView();assert(hidden('teacherManagerView'));
 console.log('PASS ordinary roles, missing/ambiguous scope, direct calls, forged role and tab');
 await login('admin');assert(!hidden('teacherManagerView'));assert(!hidden('tmCenterSearchBox'));
 assert($('adminTeachersList').textContent.includes('athena'));assert($('assignClassCenterFilter').querySelector('[value=DOJO_ONLY]'));
 w.selectAdminEditingTeacher('vn');
 $('editTeacherName').value='vn';await w.adminSaveTeacherAssignments();assert.equal(writes,1);
 writes=0;
 console.log('PASS Admin');
 await login('tam');assert(!hidden('teacherManagerView'));assert(hidden('tmCenterSearchBox'));
 assert.equal($('tmFixedCenter').textContent,'Trung tâm quản lý: '+A);
 assert(!$('adminTeachersList').textContent.includes('athena'));
 w.selectTmCenter(B);w.selectAdminEditingTeacher('athena');assert.notEqual($('editTeacherName').value,'athena');
 w.selectAdminEditingTeacher('multi');assert($('editTeacherName').disabled);
 assert.deepEqual([...d.querySelectorAll('.admin-assign-class-cb')].map(c=>c.value).sort(),['a','a2']);
 w.inject('b');await w.adminSaveTeacherAssignments();assert.equal(writes,0);
 w.selectAdminEditingTeacher('multi');w.toggleModalAssignClassCheckbox('a',false);w.toggleModalAssignClassCheckbox('a2',true);
 await w.adminSaveTeacherAssignments();assert.equal(writes,1);
 assert.deepEqual(staff('multi').assignedClassIds.sort(),['a2','b',...dojo].sort());
 assert.deepEqual(staff('multi').assignedCenters,[A,B]);
 console.log('PASS fixed center, cross-center rejection, multi-center grants');
 w.selectAdminEditingTeacher('vn');$('radioRoleDeptHead').checked=true;await w.adminSaveTeacherAssignments();assert.equal(writes,1);
 $('newTeacherNameInput').value='demoNew';$('newTeacherDobInput').value='01012000';
 $('newTeacherRoleSelect').value='dept_head';await w.adminCreateNewTeacher();assert.equal(writes,1);
 $('newTeacherRoleSelect').value='teacher';await w.adminCreateNewTeacher();assert.equal(writes,2);
 assert.deepEqual(JSON.parse(db.staff).at(-1).assignedCenters,[A]);
 w.selectAdminEditingTeacher('vn');$('editTeacherName').value='demoVN';await w.adminSaveTeacherAssignments();assert.equal(staff('vn').name,'demoVN');
 const live=JSON.parse(db.main);live.teachers.find(t=>t.id==='vn').name='other device';
 db.main=JSON.stringify(live);db.staff=JSON.stringify(live.teachers);
 await w.adminSaveTeacherAssignments();assert.equal(staff('vn').name,'other device');
 assert.equal(JSON.stringify(live.dojoOnlyClasses),orig);assert.equal(live.classes[2].term,'concurrent');
 await login('admin');w.selectAdminEditingTeacher(JSON.parse(db.staff).find(t=>t.name==='demoNew').id);w.adminDeleteSelectedTeacher();
 await $('confirmOkBtn').onclick();assert(!JSON.parse(db.staff).some(t=>t.name==='demoNew'));
 assert.equal(staff('vn').name,'other device');
 assert.equal(JSON.stringify(JSON.parse(db.main).dojoOnlyClasses),orig);
 console.log('PASS Admin isolated delete');
 await login('tam');w.selectAdminEditingTeacher('multi');
 const updated=JSON.parse(db.main);
 updated.teachers.find(t=>t.id==='tam').assignedCenters=[B];
 db.main=JSON.stringify(updated);db.staff=JSON.stringify(updated.teachers);
 const previous=writes;
 w.toggleModalAssignClassCheckbox('a2',false);await w.adminSaveTeacherAssignments();
 assert.equal(writes,previous);
 assert(staff('multi').assignedClassIds.includes('a2'));
 console.log('PASS reassigned manager denied with editor open');
 console.log('PASS scoped create/edit, role escalation denied, retry, stale save blocked, Dojo unchanged');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
