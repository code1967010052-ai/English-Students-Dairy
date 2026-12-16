// English Students Diary V4.2 — SANDBOX ONLY. Never point to live records.
const API_KEY = "AIzaSyArZOM-89N9Uac_wF5482xWRkKnssDH5_U";
const BASE = "https://firestore.googleapis.com/v1/projects/project-001-95a04/databases/(default)/documents/";
const ORIGINS = new Set(["https://english-students-diary.vercel.app", "https://code1967010052-ai.github.io"]);
const text=v=>typeof v==='string'?v:typeof v==='number'&&Number.isFinite(v)?String(v):'';
const safeUrl=v=>{try{const raw=text(v).trim();if(!raw)return '';const u=new URL(/^https?:\/\//i.test(raw)?raw:'https://'+raw);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:'';}catch{return '';}};
// Explicit output allow-list; never spread a Firestore student or class object.
function projectReport(main, mapping) {
  if(!Array.isArray(main?.classes)||!mapping)return null;
  const classes=main.classes.filter(c=>c?.id===mapping.classId);
  if(classes.length!==1)return null;
  const c=classes[0]; if(!Array.isArray(c.students))return null;
  const students=c.students.filter(s=>s?.id===mapping.studentId);
  if(students.length!==1)return null;
  const s=students[0];
  const out={id:'student',name:text(s.name),englishName:text(s.englishName),curriculum:text(s.curriculum),overallBadge:text(s.overallBadge),scores:{},testMode:!!s.testMode,testScore:s.testMode?text(s.testScore):'',hideAvg:!!s.hideAvg||!!s.testMode,avgScore:s.hideAvg||s.testMode?'':text(s.avgScore),fbAttitude:text(s.fbAttitude),fbSkills:text(s.fbSkills),fbOrientation:text(s.fbOrientation),customNotes:[],speaking:{score:text(s.speaking?.score),en:text(s.speaking?.en),vi:text(s.speaking?.vi)},videoUrl:safeUrl(s.videoUrl)};
  for(const skill of ['vocab','grammar','listening','reading','writing']){const flag='hide'+skill[0].toUpperCase()+skill.slice(1);out[flag]=!!s[flag]||!!s.testMode;out.scores[skill]=out[flag]?'':text(s.scores?.[skill]);}
  if(Array.isArray(s.customNotes))out.customNotes=s.customNotes.filter(n=>n&&text(n.content).trim()).map(n=>({title:text(n.title),content:text(n.content)}));
  return {centerName:text(main.centerName),classes:[{id:'class',name:text(c.name),centerName:text(c.centerName),curriculum:text(c.curriculum),term:text(c.term),students:[out]}]};
}
// Full-name matching ignores accents, case and repeated whitespace. No public name directory.
function normalizeName(v){return text(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/gi,'d').toLowerCase().trim().replace(/\s+/g,' ');}
function validLookup(q){return !!q&&typeof q.name==='string'&&q.name.trim().length>=2&&q.name.length<=100&&typeof q.dob==='string'&&/^\d{7,8}$/.test(q.dob)&&['className','centerName'].every(k=>q[k]===undefined||typeof q[k]==='string'&&q[k].length<=150);}
function dobMatches(input,stored){
 if(!/^\d{7,8}$/.test(input))return false;
 const raw=text(stored).trim();let d,m,y;
 if(/^\d{4}-\d{2}-\d{2}$/.test(raw)){[y,m,d]=raw.split('-');}
 else if(/^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(raw)){[d,m,y]=raw.split(/[\/.-]/);if(y.length===2)y='20'+y;}
 else if(/^\d{8}$/.test(raw)){d=raw.slice(0,2);m=raw.slice(2,4);y=raw.slice(4);}
 else return /^\d{7}$/.test(raw)&&raw===input;
 if(!/^\d{4}$/.test(y)||Number(d)<1||Number(d)>31||Number(m)<1||Number(m)>12)return false;
 const date=new Date(Date.UTC(Number(y),Number(m)-1,Number(d)));if(date.getUTCFullYear()!==Number(y)||date.getUTCMonth()!==Number(m)-1||date.getUTCDate()!==Number(d))return false;
 return [String(Number(d)),String(Number(d)).padStart(2,'0')].some(day=>[String(Number(m)),String(Number(m)).padStart(2,'0')].some(month=>day+month+y===input));
}
function resolveLookup(main,q){
 if(!validLookup(q)||!Array.isArray(main?.classes))return {status:'DENIED'};
 const name=normalizeName(q.name),className=normalizeName(q.className),centerName=normalizeName(q.centerName);const hits=[];
 for(const c of main.classes){if(!c||c.id!=='class-v42-test'||!Array.isArray(c.students))continue;if(className&&normalizeName(c.name)!==className)continue;if(centerName&&normalizeName(c.centerName||main.centerName)!==centerName)continue;
 for(const st of c.students){if(st&&['student-v42-test-01','student-v42-test-02'].includes(st.id)&&normalizeName(st.name)===name&&dobMatches(q.dob,st.dob))hits.push({classId:c.id,studentId:st.id});}}
 if(hits.length>1)return {status:'AMBIGUOUS'};if(hits.length!==1)return {status:'DENIED'};
 const result=projectReport(main,hits[0]);return result?{status:'OK',result}:{status:'DENIED'};
}

// D1 counters: fixed 10-minute windows; no raw names, DOB or IP stored.
const WINDOW_MS = 600000;
async function counterKey(secret, value) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, enc.encode('diary-rate-v1:' + value));
  return Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('');
}
async function take(db, key, windowId, limit) {
  const row = await db.prepare(`INSERT INTO lookup_limits (counter_key, window_id, hits)
    VALUES (?, ?, 1)
    ON CONFLICT(counter_key) DO UPDATE SET
      hits = CASE WHEN lookup_limits.window_id = excluded.window_id THEN lookup_limits.hits + 1 ELSE 1 END,
      window_id = excluded.window_id
    WHERE lookup_limits.window_id < excluded.window_id OR
      (lookup_limits.window_id = excluded.window_id AND lookup_limits.hits < ?)
    RETURNING hits`).bind(key, windowId, limit).first();
  return !!row;
}
async function checkLimit(env, request, name) {
  const ip = request.headers.get('CF-Connecting-IP');
  if (!env.LOOKUP_LIMITS || !env.FIREBASE_API_PASSWORD || !ip) throw new Error('LIMIT_NOT_READY');
  const windowId = Math.floor(Date.now()/WINDOW_MS);
  const ipKey = await counterKey(env.FIREBASE_API_PASSWORD, JSON.stringify(['ip', ip]));
  if (!await take(env.LOOKUP_LIMITS, ipKey, windowId, 200)) return false;
  // Opportunistic bounded cleanup of old counters, without logging input.
  if (crypto.getRandomValues(new Uint32Array(1))[0] % 100 === 0) {
    await env.LOOKUP_LIMITS.prepare(`DELETE FROM lookup_limits WHERE counter_key IN
       (SELECT counter_key FROM lookup_limits WHERE window_id < ? ORDER BY window_id LIMIT 100)`)
       .bind(windowId-144).run();
  }
  const nameKey = await counterKey(env.FIREBASE_API_PASSWORD, JSON.stringify(['ip-name', ip, normalizeName(name)]));
  return take(env.LOOKUP_LIMITS, nameKey, windowId, 20);
}


const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(v)&&!/^__.*__$/.test(v);
function decodeValue(v){
 if(!v||typeof v!=='object')throw Error('bad value');
 if('nullValue' in v)return null;
 if('stringValue' in v)return v.stringValue;
 if('booleanValue' in v)return v.booleanValue;
 if('integerValue' in v)return Number(v.integerValue);
 if('doubleValue' in v)return Number(v.doubleValue);
 if('timestampValue' in v)return v.timestampValue;
 if('arrayValue' in v)return (v.arrayValue.values||[]).map(decodeValue);
 if('mapValue' in v)return decodeFields(v.mapValue.fields||{});
 throw Error('unsupported value');
}
function decodeFields(fields){return Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,decodeValue(v)]));}
async function readDoc(path,opts){const res=await fetch(BASE+path,opts);if(!res.ok)throw Error('read failed');return decodeFields((await res.json()).fields||{});}
async function nameHash(s){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(normalizeName(s)))),x=>x.toString(16).padStart(2,'0')).join('');}
async function previewLookup(q,opts){
 const control=await readDoc('diary_parent_v42/control',opts);
 if(control.enabled!==false||!safeId(control.workspaceId)||!(/^[a-f0-9]{32}$/.test(control.version)))throw Error('not ready');
 const prefix='diary_v42_workspaces/'+control.workspaceId;
 const idx=await readDoc(prefix+'/parent_lookup/index',opts);
 if(idx.version!==control.version||typeof idx.payload!=='string')throw Error('stale index');
 const index=JSON.parse(idx.payload), key=await nameHash(q.name);
 const candidates=Object.hasOwn(index,key)?index[key]:[];
 if(!Array.isArray(candidates)||candidates.length>30)throw Error('too many candidates');
 const hits=[];
 for(const pair of candidates){
  if(!Array.isArray(pair)||pair.length!==2||!pair.every(safeId))throw Error('bad index');
  const [cid,sid]=pair,c=await readDoc(prefix+'/classes/'+cid,opts);
  if(c.kind!=='academic'||!Array.isArray(c.studentIds)||!c.studentIds.includes(sid))throw Error('stale roster');
  const m=c.metadata||{};
  if(q.className&&normalizeName(m.name)!==normalizeName(q.className))continue;
  if(q.centerName&&normalizeName(m.centerName)!==normalizeName(q.centerName))continue;
  const s=(await readDoc(prefix+'/classes/'+cid+'/students/'+sid,opts)).record;
  if(!s||s.id!==sid||normalizeName(s.name)!==normalizeName(q.name))throw Error('stale student');
  if(!dobMatches(q.dob,s.dob))continue;
  hits.push({c:{id:cid,name:m.name,centerName:m.centerName,curriculum:m.curriculum,term:m.term,students:[s]},sid});
 }
 if(hits.length!==1)return {status:hits.length>1?'AMBIGUOUS':'DENIED'};
 // Recheck config to fail closed if admin switched the preview workspace during lookup.
 const end=await readDoc('diary_parent_v42/control',opts);
 if(end.enabled!==false||end.workspaceId!==control.workspaceId||end.version!==control.version)throw Error('preview changed');
 const h=hits[0],result=projectReport({centerName:h.c.centerName,classes:[h.c]},{classId:h.c.id,studentId:h.sid});
 return result?{status:'OK',result}:{status:'DENIED'};
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const headers = {"Content-Type":"application/json; charset=utf-8", "Cache-Control":"no-store, private", "X-Content-Type-Options":"nosniff", "Vary":"Origin"};
    if (origin && ORIGINS.has(origin)) Object.assign(headers, {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type, Authorization"});
    const reply = (data,status=200) => new Response(JSON.stringify(data),{status,headers});
    const path = new URL(request.url).pathname;
    if (path === "/" && request.method === "GET") return reply({system:"English Students Diary",version:"4.2",status:"online",mode:"sandbox_only",lookup:"/lookup-test",rate_limit:env.LOOKUP_LIMITS?"binding_present":"not_configured"});
    if (path !== "/lookup-test" && path !== "/lookup-preview") return reply({error:"NOT_FOUND"},404);
    if (origin && !ORIGINS.has(origin)) return reply({error:"DENIED"},403);
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers});
    if (request.method !== "POST") return reply({error:"METHOD"},405);
    if (!request.headers.get("Content-Type")?.toLowerCase().startsWith("application/json")) return reply({error:"DENIED"},403);
    let q;
    try {const raw=await request.text(); if(raw.length>2048)return reply({error:"DENIED"},403); q=JSON.parse(raw);} catch {return reply({error:"DENIED"},403);}
    if (!validLookup(q)) return reply({error:"DENIED"},403);
    try {
      if (!await checkLimit(env, request, q.name)) {
        headers['Retry-After'] = String(Math.max(1, Math.ceil((WINDOW_MS-Date.now()%WINDOW_MS)/1000)));
        return reply({error:'RATE_LIMITED'},429);
      }
    } catch { return reply({error:'LIMIT_NOT_READY'},503); }
    if (path === '/lookup-preview') {
      try {
        const token=request.headers.get('Authorization')||'';
        if(!/^Bearer [A-Za-z0-9._-]{100,10000}$/.test(token))return reply({error:'DENIED'},403);
        const opts={headers:{Authorization:token}};
        // UID from token is untrusted until Firestore verifies the token and allows own admin role read.
        const jwt=token.slice(7).split('.');
        const raw=jwt[1].replace(/-/g,'+').replace(/_/g,'/');
        const uid=JSON.parse(atob(raw.padEnd(Math.ceil(raw.length/4)*4,'='))).sub;
        if(!safeId(uid))return reply({error:'DENIED'},403);
        const role=await readDoc('ipro_staff_roles/'+uid,opts);
        if(role.enabled!==true||role.role!=='admin')return reply({error:'DENIED'},403);
        const result=await previewLookup(q,opts);
        if(result.status==='AMBIGUOUS')return reply({error:'AMBIGUOUS'},409);
        if(result.status!=='OK')return reply({error:'DENIED'},403);
        return reply(result.result);
      }catch{return reply({error:'NOT_READY'},503);}
    }
    // Limit this public test to the two original synthetic names before any Firebase call.
    if (!['hoc sinh test 01','hoc sinh test 02'].includes(normalizeName(q.name))) return reply({error:"DENIED"},403);
    try {
      if (!env.FIREBASE_API_EMAIL || !env.FIREBASE_API_PASSWORD) return reply({error:"NOT_READY"},503);
      const auth=await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+API_KEY,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email:env.FIREBASE_API_EMAIL.trim(),password:env.FIREBASE_API_PASSWORD,returnSecureToken:true})});
      const a=await auth.json();
      if(!auth.ok||!a.idToken||!a.localId)return reply({error:"AUTH_FAILED"},503);
      const opts={headers:{Authorization:"Bearer "+a.idToken}};
      const role=await fetch(BASE+"ipro_staff_roles/"+encodeURIComponent(a.localId),opts);
      if(!role.ok)return reply({error:"ROLE_FAILED"},503);
      const rf=(await role.json()).fields;
      if(rf?.enabled?.booleanValue!==true||rf?.role?.stringValue!=="parent_api")return reply({error:"ROLE_FAILED"},503);
      const res=await fetch(BASE+"ipro_v42_teacher_test/main_database_v1",opts);
      if(!res.ok)return reply({error:"TEST_DATA_UNAVAILABLE"},503);
      const raw=(await res.json()).fields?.payload?.stringValue;
      if(typeof raw!=="string")return reply({error:"TEST_DATA_UNAVAILABLE"},503);
      const found=resolveLookup(JSON.parse(raw),q);
      if(found.status==="AMBIGUOUS")return reply({error:"AMBIGUOUS"},409);
      if(found.status!=="OK")return reply({error:"DENIED"},403);
      return reply(found.result);
    }catch{return reply({error:"NOT_READY"},503);}
  }
};
