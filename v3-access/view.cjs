// Compose the local page from the current V3 source without altering its production path.
function render(source, adapter) {
  let html=source.replace(/\r\n/g,'\n');
  function span(from,to,body) {
    const a=html.indexOf(from),b=html.indexOf(to,a+from.length);
    if(a<0||b<0||html.lastIndexOf(from)!==a)throw Error('V3 integration point changed: '+from);
    html=html.slice(0,a)+body+html.slice(b);
  }
  span('import { initializeApp }','const IPRO_WRITE_PROTOCOL', 'const firebaseConfig = {projectId:"demo-esd-local-access"};\n        ');
  span('const ADMIN_MASTER_HASH =',';', 'const ADMIN_MASTER_HASH = null');
  span('const initialCoreState =','let coreState = null;', 'const initialCoreState = {classes:[],centers:[],teachers:[],dojoOnlyClasses:[],archivedDojoOnlyClasses:[]};\n        ');
  span('window.addEventListener("pagehide", saveTabStaffSession);','</script>',adapter+'\n');
  span('function hasRealAcademicData(stateObj)', 'function computeCoreSignature(stateObj)', '');
  span('window.verifyTeacherRoleLogin =','// Only a password-verified login', '');
  html=html.replaceAll(source.match(/projectId:\s*"([^"]+)"/)[1],'demo-esd-local-access')
    .replace(/https:\/\/[a-z0-9.-]+\.workers\.dev/g,'/disabled')
    .replaceAll('Admin Toàn Quyền','Quản trị viên')
    .replace('Toàn quyền quản lý Trung tâm, Lớp học, Nhân sự & Phê duyệt khôi phục','Quản lý theo quyền được cấp cho từng lớp')
    .replace('Bạn đang xem toàn bộ các Trung tâm & Lớp học (Sắp xếp A–Z)','Các lớp trong trung tâm và lớp được cấp quyền xem')
    .replace('id="loginFlowAdmin" class="hidden space-y-4">',`id="loginFlowAdmin" class="hidden space-y-4">
                <label class="block text-xs font-extrabold uppercase text-[#163063]">Tài khoản quản trị viên
                  <input id="scopedAdminName" autocomplete="username" class="mt-1 w-full min-h-[48px] px-4 rounded-2xl border-2 border-purple-200">
                </label>`)
    .replaceAll('Quyền Trưởng phòng: quản lý toàn bộ Trung tâm & Lớp học','Quyền truy cập theo lớp được giao')
    .replaceAll('Showing classes in your assigned center(s)','Showing assigned classes')
    .replaceAll('Quản lý Trung tâm, Lớp học, Học sinh & Phân quyền Giáo viên','Lớp học và học sinh được phân công')
    .replaceAll('Quản lý lớp được phân công, nhập điểm, tên tiếng Anh học sinh & phân quyền','Quản lý lớp được phân công')
    .replace('const DOJO_LOCAL_PREFIX =','let DOJO_LOCAL_PREFIX =')
    .replace('const DOJO_PENDING_PREFIX =','let DOJO_PENDING_PREFIX =');
  if(/firebasejs\/|AIza[\w-]+/.test(html))throw Error('Unexpected live configuration');
  return html.replace('<script type="module">','<script type="module">\nconst localStorage = window.sessionStorage;')
    .replace('Ba/mẹ nhập tên con, chọn đúng trung tâm và lớp, sau đó nhập mật khẩu là ngày sinh để xem kết quả.', 'Ba/mẹ nhập đúng họ tên con và ngày sinh để xem kết quả.')
    .replace('3. Mật khẩu: ngày sinh học sinh', '2. Mật khẩu: ngày sinh học sinh');
}
module.exports={render};