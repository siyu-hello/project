const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const os=require('node:os');const path=require('node:path');
const {createApp,printable}=require('../server/index');const {openDatabase,DAY}=require('../server/database');const {excel}=require('../server/export');
async function fixture(t){
  let now=Date.now();const db=openDatabase(':memory:',now);const dir=fs.mkdtempSync(path.join(os.tmpdir(),'qinghe-test-'));
  const app=createApp({db,clock:()=>now,uploadDir:dir});await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));const base='http://127.0.0.1:'+app.server.address().port;
  t.after(async()=>{await new Promise(resolve=>app.server.close(resolve));db.close();fs.rmSync(dir,{recursive:true,force:true});});
  const request=async(route,token,method='GET',data)=>{const res=await fetch(base+route,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:data===undefined?undefined:JSON.stringify(data)});return {status:res.status,data:await res.json()};};
  const login=async(username,password)=>{const res=await request('/api/login',null,'POST',{username,password});assert.equal(res.status,200);return res.data.token;};
  return {...app,base,request,login,advance:n=>{now+=n;}};
}
test('HTTP 登录、学生报名与越权保护',async t=>{
  const {request,login,base}=await fixture(t);assert.equal((await fetch(base+'/health')).status,200);assert.equal((await request('/api/me')).status,401);
  const student=await login('student','student123');assert.equal((await request('/api/me',student)).data.name,'林同学');
  assert.equal((await request('/api/activities/1/register',student,'POST',{})).status,200);
  assert.equal((await request('/api/activities/1/register',student,'POST',{})).status,400);
  assert.equal((await request('/api/admin/users',student)).status,403);assert.equal((await fetch(base+'/api/export',{headers:{Authorization:'Bearer '+student}})).status,403);
  const admin=await login('admin','admin123');assert.equal((await request('/api/admin/users',admin)).data.length,5);
  assert.equal((await request('/api/logout',student,'POST',{})).status,200);assert.equal((await request('/api/me',student)).status,401);
});
test('API 并发兑换不会透支或产生负库存；过期请求自动退款',async t=>{
  const {request,login,advance,db}=await fixture(t);const token=await login('student','student123');
  db.prepare('UPDATE gifts SET stock=1 WHERE id=1').run();
  const results=await Promise.all([request('/api/gifts/1/exchange',token,'POST',{}),request('/api/gifts/1/exchange',token,'POST',{})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,400]);assert.equal((await request('/api/me',token)).data.points,80);
  advance(7*DAY);const newToken=await login('student','student123');const me=(await request('/api/me',newToken)).data;assert.equal(me.points,160);assert.equal(me.orders[0].status,'expired');
});
test('Excel 使用标准 XLSX；打印链接限管理员生成、单次使用且不含登录令牌',async t=>{
  const {request,login,base}=await fixture(t);const token=await login('admin','admin123');
  const res=await fetch(base+'/api/export',{headers:{Authorization:'Bearer '+token}});assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/spreadsheetml.sheet/);
  const data=Buffer.from(await res.arrayBuffer());assert.equal(data.readUInt32LE(0),0x04034b50);assert.ok(data.includes(Buffer.from('xl/worksheets/sheet1.xml')));
  const {data:ticket}=await request('/api/admin/print-ticket',token,'POST',{});assert.ok(!ticket.path.includes(token));
  const print=await fetch(base+ticket.path);assert.equal(print.status,200);assert.match(await print.text(),/window.print/);assert.match(print.headers.get('content-security-policy'),/frame-ancestors 'none'/);
  assert.equal((await fetch(base+ticket.path)).status,404);
});
test('凭证上传限制类型和大小，只有所有者及管理员可下载',async t=>{
  const {request,login,base}=await fixture(t);const publisher=await login('publisher','publisher123'),student=await login('student','student123'),admin=await login('admin','admin123');
  const upload=async(token,blob)=>{const form=new FormData();form.append('file',blob,'proof.pdf');return fetch(base+'/api/files',{method:'POST',headers:{Authorization:'Bearer '+token},body:form});};
  assert.equal((await upload(student,new Blob(['%PDF-1.4\nmock']))).status,403);
  assert.equal((await upload(publisher,new Blob(['<script>unsafe</script>']))).status,400);
  const res=await upload(publisher,new Blob(['%PDF-1.4\nmock']));assert.equal(res.status,200);const file=await res.json();
  assert.equal((await fetch(base+'/api/files/'+file.id,{headers:{Authorization:'Bearer '+student}})).status,403);
  const downloaded=await fetch(base+'/api/files/'+file.id,{headers:{Authorization:'Bearer '+admin}});assert.equal(downloaded.status,200);assert.equal(await downloaded.text(),'%PDF-1.4\nmock');
  const listing=await request('/api/activities',publisher);assert.ok(listing.data.length>0);
});
test('无效 JSON 和不存在接口返回可理解错误；浏览器无开放跨域权限',async t=>{
  const {base,request,login}=await fixture(t);const token=await login('admin','admin123');
  const bad=await fetch(base+'/api/activities',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{broken'});assert.equal(bad.status,400);
  assert.equal((await request('/api/not-a-route',token)).status,404);assert.equal(bad.headers.get('access-control-allow-origin'),null);
});
test('打印 HTML 转义活动字段，Excel 将公式样式文本存为普通字符串',()=>{
  const report={title:'<script>alert(1)</script>',headers:['姓名'],rows:[['=HYPERLINK("evil")'],['<img src=x>']]};
  const html=printable(report,'testnonce');assert.ok(!html.includes('<script>alert'));assert.match(html,/&lt;img/);
  const file=excel(report);assert.ok(file.includes(Buffer.from('t="inlineStr"')));assert.ok(!file.includes(Buffer.from('<f>')));assert.ok(file.includes(Buffer.from('&lt;img')));
});
