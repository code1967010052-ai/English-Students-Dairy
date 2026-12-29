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
 classes:['a','a2','b','b2','b3'].map(id=>({id,name:id,centerName:id.startsWith('b')?B:A,students:[]})),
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
w.getTestMain=()=>db.main;
w.eval('(()=>{'+code+'\n'+[
 "coreState=ensureValidCoreState(window.fixture);mainDocRef='main';staffDocRef='staff';isInitialCloudSyncDone=true;",
 "window.resetDemo=()=>{personnelLogin=null;currentSessionRole=null;loggedInTeacherId=null;",
 "$id('teacherManagerView').classList.add('hidden');$id('parentView').classList.add('hidden')};",
 "window.eggs=data=>{activeDojoClassId=data.id;dojoStoreByClass[data.id]=data;renderDojoWorkspace()};",
 "window.inject=id=>modalTempAssignedClassIds.add(id);",
 "window.forge=()=>{currentSessionRole='admin';loggedInTeacherId=null};",
 "window.reloadState=state=>{applyManagementSchema(state);coreState=ensureValidCoreState(state)};",
 "window.allowed=(id,action)=>headRight(coreState,id,action);",
 "window.visible=()=>getAccessibleClasses().map(c=>c.id);window.activate=id=>{activeStaffClassId=id;activeDojoClassId=id;refreshReadOnly()};",
 "window.tryRemove=id=>{deletedClassIds.add(id);return syncMainToCloud(true,false,null,{id,action:'remove'})};",
 "window.tryChange=id=>{coreState.classes.find(c=>c.id===id).name='edited';return syncMainToCloud(true,false,null,{id,action:'edit'})};",
 "window.scoreStudent=(cls,id)=>{activeStaffClassId=cls;activeStaffStudentId=id;loadStudentIntoEditor()};",
 "window.scoreSave=()=>{const target=academicTarget();applyStudentEditorFieldsToMemory();return syncMainToCloud(true,false,target)};",
 "window.exportScore=()=>{const cls=coreState.classes.find(c=>c.id===activeStaffClassId);populateStaffExportCards(cls,cls.students.find(st=>st.id===activeStaffStudentId))};",
 "window.parentScore=(cls,id)=>{parentReadState=parseParentMain(window.getTestMain());selectedParentClassId=cls;selectedParentStudentId=id;renderParentReportCard()};",
 "window.restoreDemo=restoreTabStaffSession;})();"].join('\n'));
async function login(name){
 w.resetDemo();
 if(name==='admin'){$('loginAdminPassInput').value=password;await w.verifyAdminRoleLogin()}
 else {$('loginTeacherUsernameInput').value=name;$('loginTeacherPassInput').value=password;await w.verifyTeacherRoleLogin()}
 await w.openTeacherManagerView();
}
const staff=id=>JSON.parse(db.staff).find(t=>t.id===id);
async function scopeTests(){
 await login('admin');
 const click=selector=>{const el=d.querySelector(selector);assert(el,selector);el.click()};
 const select=id=>w.selectAdminEditingTeacher(id);
 const byName=name=>JSON.parse(db.staff).find(t=>t.name===name);
 w.selectTmCenter(B);
 async function create(name,mode){
  $('newTeacherNameInput').value=name;$('newTeacherDobInput').value='01012000';
  $('newTeacherRoleSelect').value='dept_head';
  await w.adminCreateNewTeacher();
  const id=byName(name).id;
  select(id);
  assert(!hidden('headScopeBox'));
  assert.equal(staff(id).adminScope.mode,'classes');
  assert.deepEqual(staff(id).adminScope.edit,[]);
  click('[name=headMode][value='+mode+']');
  await w.adminSaveTeacherAssignments();
  assert.equal(staff(id).adminScope.mode,mode);
  return id;
 }
 const full=await create('fullDemo','full'),limited=await create('limitedDemo','classes');
 select(full);assert(hidden('headScopeTable'));select(limited);
 assert(!hidden('headScopeTable'));
 assert.deepEqual([...d.querySelectorAll('[data-right=edit]')].map(c=>c.value),['b','b2','b3']);
 click('[data-all=edit]');assert.equal(d.querySelectorAll('[data-right=edit]:checked').length,3);
 click('[data-all=edit]');click('[data-all=remove]');click('[data-all=remove]');
 click('[data-right=edit][value=b]');click('[data-right=remove][value=b2]');
 await w.adminSaveTeacherAssignments();select(full);select(limited);
 assert(d.querySelector('[data-right=edit][value=b]').checked);
 assert(d.querySelector('[data-right=remove][value=b2]').checked);
 assert.equal($('headScopeCount').textContent,'Xem 3 lớp · Sửa 1 · Xóa 1');
 assert.deepEqual(staff(limited).adminScope,{center:B,mode:'classes',edit:['b'],remove:['b2']});
 console.log('PASS actual panel, creation, save/reopen, selected center and select-all');
 async function signIn(name){
  w.resetDemo();w.reloadState(JSON.parse(db.main));
  $('loginTeacherUsernameInput').value=name;$('loginTeacherPassInput').value='01012000';
  await w.verifyTeacherRoleLogin();await w.openTeacherManagerView();
  assert.equal($('tmFixedCenter').textContent,'Trung tâm quản lý: '+B);
  assert.deepEqual(Array.from(w.visible()),['b','b2','b3']);
 }
 await signIn('fullDemo');assert(w.allowed('b3'));assert(w.allowed('b','remove'));assert(!w.allowed('a'));
 await signIn('limitedDemo');assert(w.allowed('b'));assert(!w.allowed('b','remove'));
 assert(w.allowed('b2','remove'));assert(!w.allowed('b2'));assert(!w.allowed('b3'));
 w.activate('b3');assert.equal(await w.saveClassAndCenterInfo(),false);w.deleteCurrentClass();
 assert(hidden('confirmModal'));assert.equal(w.dojoUpdateStudentDirectPoints('d',12),false);
 await assert.rejects(w.tryChange('b3'),/CLASS_CONFLICT/);
 await w.tryChange('b');
 assert.equal(JSON.parse(db.main).classes.find(c=>c.id==='b').name,'edited');
 await login('admin');select(limited);click('[data-right=edit][value=b]');click('[data-right=remove][value=b2]');
 await w.adminSaveTeacherAssignments();await signIn('limitedDemo');
 assert(!w.allowed('b')&&!w.allowed('b2','remove'));
 await assert.rejects(w.tryRemove('b2'),/CLASS_CONFLICT/);
 await login('admin');select(limited);click('[data-right=remove][value=b2]');await w.adminSaveTeacherAssignments();
 await signIn('limitedDemo');await w.tryRemove('b2');
 assert(!JSON.parse(db.main).classes.some(c=>c.id==='b2'));
 assert(JSON.parse(db.main).classes.some(c=>c.id==='a'));
 assert.equal(JSON.stringify(JSON.parse(db.main).dojoOnlyClasses),orig);
 console.log('PASS remove-only allowed after grant and blocked while revoked');
 console.log('PASS full and limited sessions, read-only denial, allow edit, revoke after fresh login');
}
async function testScoreLayout() {
 await login('admin');
 const live=JSON.parse(db.main), cls=live.classes.find(item=>item.id==='a');
 live.teachers.push(profile('rubric-teacher','teacher',[A],['a']));
 db.staff=JSON.stringify(live.teachers);
 cls.students=[
   {id:'rubric-one',name:'Demo One',speaking:{},dob:'01012015',scores:{vocab:7,grammar:8,listening:9,reading:6,writing:4},avgScore:'6.8'},
   {id:'rubric-two',name:'Demo Two',speaking:{},dob:'02012015',scores:{vocab:6,grammar:9,listening:5,reading:10,writing:8},avgScore:'7.6'}
 ];
 db.main=JSON.stringify(live);w.reloadState(live);await login('rubric-teacher');w.scoreStudent('a','rubric-one');
 const actual=()=>JSON.parse(db.main).classes.find(item=>item.id==='a');
 const dialog=$('scoreLayoutDialog');
 const rows=()=>$('scoreLayoutRows').children;
 const save=async value=>await dialog.querySelector('form').onsubmit({preventDefault(){},submitter:{value}});
 w.confirm=()=>true;
 assert.equal(d.querySelectorAll('[data-score-box]').length,5);
 w.openScoreLayoutEditor();
 rows()[2].querySelector('input').value='Nghe & hội thoại';
 rows()[2].querySelector('input').oninput();
 rows()[4].querySelector('button').click();
 $('scoreLayoutAdd').click();
 const newItem=rows()[5].querySelector('input');
 newItem.value='Dự án';newItem.oninput();
 await save('student');
 const custom=actual().students[0].scoreLayout.at(-1).key;
 assert(!actual().students[1].scoreLayout && !actual().scoreLayout);
 assert(!$('st-writing'));
 assert.equal($('st-listening').value,'9');
 $('st-'+custom).value='10';
 // Save through the same MAIN student patch used by autosave.
 await w.scoreSave();
 assert.equal(actual().students[0].extraSkillScores[custom],10);
 w.openScoreLayoutEditor();
 await save('all');
 assert.equal(actual().scoreLayout.find(item=>item.key==='listening').label,'Nghe & hội thoại');
 assert.deepEqual(actual().students.map(item=>item.scores.writing),[4,8]);
 assert(!actual().students[0].scoreLayout);
 assert.equal(actual().students[0].extraSkillScores[custom],10);
 assert.equal(actual().students[1].extraSkillScores,undefined);
 w.parentScore('a','rubric-one');
 const grid=$('card1-skills-grid');
 assert(grid.textContent.includes('Nghe & hội thoại')&&grid.textContent.includes('Dự án'));
 assert(!grid.textContent.includes('Viết'));
 assert.equal($('card1-avg-score').textContent,'8 / 10');
 w.parentScore('a','rubric-two');
 assert(grid.textContent.includes('Nghe & hội thoại')&&!grid.textContent.includes('Dự án'));
 assert.equal($('card1-avg-score').textContent,'7.5 / 10');
 w.exportScore();
 assert($('st-exp-card1-skills-grid').textContent.includes('Dự án'));
 $('st-hideListening').checked=true;
 await w.applySkillVisibilityToAllStudents();
 assert(actual().students.every(item=>item.hideListening));
 assert.deepEqual(actual().students.map(item=>item.scores.listening),[9,5]);
 w.openScoreLayoutEditor();rows()[4].querySelector('button').click();await save('all');
 assert.equal($('st-writing').value,'4');
 // Attempt a save from a dialog opened before another device changes the layout.
 w.openScoreLayoutEditor();
 const updated=JSON.parse(db.main);
 updated.classes.find(item=>item.id==='a').scoreLayout[0].label='Tên mới từ máy khác';
 db.main=JSON.stringify(updated);
 await save('all');
 assert(dialog.open && $('scoreLayoutError').textContent.includes('vừa thay đổi'));
 assert.equal(actual().scoreLayout[0].label,'Tên mới từ máy khác');
 assert.deepEqual(JSON.parse(db.main).dojoOnlyClasses,main.dojoOnlyClasses);
 dialog.close();
 console.log('PASS custom skill labels, student and class scope, restore, preserved scores, parent averages and stale config');
}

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
 w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
 w.HTMLDialogElement.prototype.close=function(){this.open=false};
 const eggData={id:dojo[0],students:['An','Bình'].map((name,i)=>({id:'demo'+i,fullName:'Nguyễn '+name,shortName:name,baseShortName:name,points:3,creatureIdx:i}))};
 w.eggs(eggData);
 const editEgg=()=>d.querySelector('.egg-edit[aria-label$="An"],.egg-edit[aria-label$="Lan"]').click();
 editEgg();
 const form=d.querySelector('dialog[open] form');
 assert.equal(form.elements.full.value,'Nguyễn An');
 assert.equal(eggData.students[0].points,3);
 form.elements.full.value='Trần Lan';form.elements.points.value='17';form.requestSubmit();
 assert.equal(eggData.students[0].fullName,'Trần Lan');assert.equal(eggData.students[0].shortName,'Lan');
 assert.equal(eggData.students[0].points,17);assert.equal(eggData.students[1].points,3);
 editEgg();const changed=d.querySelector('dialog[open] form');
 changed.elements.points.value='';changed.requestSubmit();assert.equal(eggData.students[0].points,17);
 eggData.students[0].points=18;changed.elements.points.value='25';changed.requestSubmit();assert.equal(eggData.students[0].points,18);
 changed.elements.cancel.click();editEgg();
 w.confirm=()=>false;d.querySelector('dialog[open] [name=remove]').click();assert.equal(eggData.students.length,2);
 w.confirm=()=>true;d.querySelector('dialog[open] [name=remove]').click();assert.equal(eggData.students.length,1);
 assert.equal(eggData.students[0].id,'demo1');
 console.log('PASS egg quick edit, stale and blank points, cancel, confirmed removal');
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
 await scopeTests();
 await testScoreLayout();
 console.log('PASS scoped create/edit, role escalation denied, retry, stale save blocked, Dojo unchanged');
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>w.close());
