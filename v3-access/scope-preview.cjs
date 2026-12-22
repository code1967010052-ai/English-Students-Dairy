// Disposable loopback preview with synthetic data and in-memory writes.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {JSDOM}=require('jsdom');
const doc=new JSDOM(fs.readFileSync(path.join(__dirname,'../index.html'),'utf8')).window.document;
const script=doc.querySelector('script[type=module]');
for(const el of doc.querySelectorAll('script[src]'))if(el.src!=='https://cdn.tailwindcss.com/')el.remove();
let code=script.textContent.split('window.addEventListener("pagehide", saveTabStaffSession);')[0];
function cut(from,to,replacement){
 const a=code.indexOf(from),b=code.indexOf(to,a+1);
 if(a<0||b<0)throw Error(from);
 code=code.slice(0,a)+replacement+code.slice(b);
}
cut('import { initializeApp }','const IPRO_WRITE_PROTOCOL','const firebaseConfig={projectId:"demo-scope"};\n');
cut('const ADMIN_MASTER_HASH =',';','const ADMIN_MASTER_HASH = null');
cut('const initialCoreState =','let coreState = null;', 'const initialCoreState = {classes:[],centers:[],teachers:[],dojoOnlyClasses:[]};\n');
code=code.replace(/https:\/\/[a-z0-9.-]+\.workers\.dev/g,'/disabled');
if(/firebasejs\/|AIza[\w-]+/.test(code))throw Error('Unexpected live SDK');
script.textContent='const localStorage=window.sessionStorage;\n'+code+'\n'+`const center='Athena';
const fixture={centerName:center,centers:[center,'iPro'],dojoOnlyClasses:[],archivedDojoOnlyClasses:[],
 classes:['Starters 1','Movers 2','Flyers 3','KET 4','iPro Demo'].map((name,i)=>({id:'demo'+i,name,centerName:i===4?'iPro':center,students:[]})),
 teachers:['Quản lý Athena','Giáo viên Athena','Giáo viên iPro'].map((name,i)=>({id:'teacher'+i,name,role:i?'teacher':'dept_head',assignedCenters:[i===2?'iPro':center],assignedClassIds:[],password:'demo',gender:'female',dob:'01/01/1990',...(i?{}:{adminScope:{center,mode:'classes',edit:['demo0','demo1'],remove:['demo1']}})}))};
coreState=ensureValidCoreState(fixture);
mainDocRef='main';staffDocRef='staff';isInitialCloudSyncDone=true;
const store={main:JSON.stringify(coreState),staff:JSON.stringify(coreState.teachers)};
async function firestoreRunTransaction(db,work){
 const staged={};
 const result=await work({get:async key=>({exists:()=>true,data:()=>({payload:store[key]})}),update:(key,data)=>staged[key]=data.payload});
 Object.assign(store,staged);return result;
}
personnelLogin={role:'admin'};currentSessionRole='admin';loggedInTeacherId=null;
await openTeacherManagerView();
selectAdminEditingTeacher('teacher0');
$id('teacherModalRoleBanner').textContent='BẢN THỬ • Chỉ dùng dữ liệu giả • F5 để đặt lại';
$id('headScopeBox').scrollIntoView({block:'center'});`;
const body='<!doctype html>'+doc.documentElement.outerHTML;
http.createServer((req,res)=>{
 if(req.url!=='/'||req.headers.host!=='127.0.0.1:4196'){res.writeHead(404);return res.end()}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
 'Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https://cdn.tailwindcss.com; style-src 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src data:; connect-src 'none'; frame-ancestors 'none'"});
 res.end(body);
}).listen(4196,'127.0.0.1');
