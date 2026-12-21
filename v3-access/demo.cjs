// Synthetic identities only. This file is not served by the HTTP server.
const {makeClass}=require('./model.cjs');
const north='Demo North',south='Demo South';
const x='dojo-only-1797039659645-qry',y='dojo-only-1797210912522-dte';
const people={},classes={},edges={};
function add(id,center,role='teacher',teacherActions=[]){
  const createKinds=['admin','dept_head','teacher'].includes(role)?['academic','dojo']:['dojo'];
  people[id]={name:id,center,role,teacherActions,createKinds,enabled:true};
}
add('adminA',north,'admin');add('adminB',south,'admin');
add('teacherA',north,'teacher',['students','points']);add('teacherB',south,'teacher',['points']);
add('empty',north);add('head',north,'dept_head',['info','students','points']);
add('solo',north,'independent_teacher',['students','points']);add('foreign',north,'foreign_teacher',['points']);
for(const [id,center] of [['A1',north],['A2',north],['A3',north],['B1',south],['B2',south],[x,north],[y,south]]){
  const privateClass=id.startsWith('dojo-only-');
  classes[id]=makeClass({id,name:'Demo '+id,kind:privateClass?'dojo':'academic',centerName:center,
    ownerTeacherId:privateClass?(id===x?'solo':'teacherB'):'',
    students:privateClass?[]:[{id:'s1',name:'Demo '+id,englishName:'',dob:'02/01/2016',scores:{reading:7}}]},
    {students:[{id:'s1',fullName:'Demo '+id,englishName:'',shortName:'Demo',baseShortName:'Demo',dob:'02/01/2016',points:10,creatureIdx:3}]});
}
for(const [uid,id] of [['teacherA','A1'],['teacherB','B1'],['head','A1'],['solo',x],['foreign','A1']])
  edges[uid+'/'+id]={view:true};
// Trusted operator configuration. No staff role can modify an admin grant.
edges['adminA/A1']={info:true};
edges['adminA/A2']={students:true};
edges['adminA/A3']={remove:true};
edges['adminA/'+x]={points:true};
edges['adminA/B2']={view:true,legacy:true};
module.exports={people,classes,edges,x,y};