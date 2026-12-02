const {test}=require('node:test');
const assert=require('node:assert/strict');
const {openDatabase,DAY}=require('../server/database');
const {createService,ApiError}=require('../server/service');

function setup(t){
  let now=Date.now();const db=openDatabase(':memory:',now);t.after(()=>db.close());
  const service=createService(db,{clock:()=>now});
  const users=Object.fromEntries(db.prepare('SELECT * FROM users').all().map(u=>[u.username,u]));
  const payload=(overrides={})=>({title:'测试志愿活动',category:'校园服务',reward_type:'points',reward:30,audience:'全校学生',capacity:10,start_at:now+DAY,end_at:now+DAY+3600000,deadline:now+DAY-3600000,location:'校园服务台',attendance_mode:'both',description:'为同学提供志愿服务。',notes:'',...overrides});
  function activity(overrides={}){const result=service.saveActivity(users.publisher,payload(overrides));service.review(users.admin,result.id,{status:'approved'});return db.prepare('SELECT * FROM activities WHERE id=?').get(result.id);}
  return {db,service,users,payload,activity,now:()=>now,setTime:n=>{now=n;},advance:n=>{now+=n;}};
}
function rejects(fn,pattern,status){assert.throws(fn,e=>e instanceof ApiError&&pattern.test(e.message)&&(!status||e.status===status));}

test('账号验证、服务端角色与过期会话',t=>{
  const {service:s,users:u,advance}=setup(t);
  rejects(()=>s.login({username:'student',password:'wrong'}),/密码/,401);
  const session=s.login({username:'student',password:'student123'});
  assert.equal(session.user.password,undefined);assert.equal(s.auth(session.token).id,u.student.id);
  rejects(()=>s.users(u.student),/权限/,403);
  advance(7*DAY);rejects(()=>s.auth(session.token),/过期/,401);
});
test('关闭演示模式后禁止使用演示登录',t=>{
  const {db}=setup(t);const s=createService(db,{demo:false});rejects(()=>s.login({username:'admin',password:'admin123'}),/关闭/,403);
});
test('活动需审核，发布者无法自行审核，学生不能查看未公开申请',t=>{
  const {service:s,users:u,payload}=setup(t);const {id}=s.saveActivity(u.publisher,payload());
  rejects(()=>s.register(u.student,id),/未开放/);
  rejects(()=>s.review(u.publisher,id,{status:'approved'}),/权限/,403);
  rejects(()=>s.getActivity(id,u.student),/权限/,403);
  s.review(u.admin,id,{status:'approved'});s.register(u.student,id);
  const item=s.getActivity(id,u.student);assert.equal(item.registration.status,'registered');assert.equal(item.checkin_code,undefined);
  assert.match(s.getActivity(id,u.publisher).checkin_code,/^\d{6}$/);
});
test('重叠活动不可报名，相邻时间边界可以报名',t=>{
  const {service:s,users:u,activity}=setup(t);const a=activity();s.register(u.student,a.id);
  const b=activity({start_at:a.start_at+1800000,end_at:a.end_at+1800000});
  rejects(()=>s.register(u.student,b.id),/时间冲突/);
  const c=activity({start_at:a.end_at,end_at:a.end_at+3600000});s.register(u.student,c.id);
});
test('报名人数、重复报名、面向学院与截止时间均在服务端校验',t=>{
  const {service:s,users:u,activity,setTime}=setup(t);const a=activity({capacity:1});s.register(u.student,a.id);
  rejects(()=>s.register(u.student,a.id),/已经报名/);
  rejects(()=>s.register(u.student2,a.id),/名额已满/);
  const b=activity({audience:'人文学院'});rejects(()=>s.register(u.student,b.id),/仅面向/);
  s.register(u.student2,b.id);setTime(b.deadline);rejects(()=>s.register(u.student,a.id),/截止/);
});
test('取消报名释放名额，允许重新报名且不留下冲突',t=>{
  const {service:s,users:u,activity}=setup(t);const a=activity({capacity:1});s.register(u.student,a.id);s.cancelRegistration(u.student,a.id);
  s.register(u.student2,a.id);s.cancelRegistration(u.student2,a.id);s.register(u.student,a.id);
  assert.equal(s.getActivity(a.id,u.student).enrolled,1);
});
test('截止后不能取消报名',t=>{
  const {service:s,users:u,activity,setTime}=setup(t);const a=activity();s.register(u.student,a.id);setTime(a.deadline);rejects(()=>s.cancelRegistration(u.student,a.id),/截止/);
});
test('缺席从活动结束起限制 7 天，期满自动解除',t=>{
  const {service:s,users:u,activity,setTime,db}=setup(t);const a=activity();s.register(u.student,a.id);setTime(a.end_at);s.maintain();
  assert.equal(db.prepare('SELECT blocked_until FROM users WHERE id=1').get().blocked_until,a.end_at+7*DAY);
  const future=activity({start_at:a.end_at+9*DAY,end_at:a.end_at+9*DAY+3600000,deadline:a.end_at+8*DAY});
  rejects(()=>s.register(u.student,future.id),/7 天/);setTime(a.end_at+7*DAY);s.maintain();s.register(u.student,future.id);
});
test('活动签到与签退校验时间、现场码与顺序，积分仅发放一次',t=>{
  const {service:s,users:u,activity,setTime,db}=setup(t);const a=activity();s.register(u.student,a.id);
  rejects(()=>s.attendance(u.student,a.id,{kind:'checkin',code:a.checkin_code}),/开放时间/);
  setTime(a.start_at-1800000);rejects(()=>s.attendance(u.student,a.id,{kind:'checkout',code:a.checkout_code}),/先签到/);
  rejects(()=>s.attendance(u.student,a.id,{kind:'checkin',code:'000000'}),/码不正确/);
  s.attendance(u.student,a.id,{kind:'checkin',code:a.checkin_code});
  rejects(()=>s.attendance(u.student,a.id,{kind:'checkin',code:a.checkin_code}),/重复/);
  rejects(()=>s.attendance(u.student,a.id,{kind:'checkout',code:a.checkout_code}),/15 分钟/);
  setTime(a.end_at-900000);s.attendance(u.student,a.id,{kind:'checkout',code:a.checkout_code});
  assert.equal(s.profile(u.student).points,190);
  rejects(()=>s.attendance(u.student,a.id,{kind:'checkout',code:a.checkout_code}),/状态/);
  setTime(a.end_at);s.maintain();s.maintain();assert.equal(s.profile(u.student).points,190);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM ledger WHERE ref LIKE 'activity:%'").get().n,1);
});
test('仅签到活动在结束后结算；未结束不提前奖励',t=>{
  const {service:s,users:u,activity,setTime}=setup(t);const a=activity({attendance_mode:'checkin'});s.register(u.student,a.id);setTime(a.start_at);
  s.attendance(u.student,a.id,{kind:'checkin',code:a.checkin_code});assert.equal(s.profile(u.student).points,160);
  setTime(a.end_at);s.maintain();assert.equal(s.profile(u.student).points,190);s.maintain();assert.equal(s.profile(u.student).points,190);
});
test('签到但缺少要求的签退，记为缺席且不结算',t=>{
  const {service:s,users:u,activity,setTime}=setup(t);const a=activity();s.register(u.student,a.id);setTime(a.start_at);s.attendance(u.student,a.id,{kind:'checkin',code:a.checkin_code});setTime(a.end_at);s.maintain();
  assert.equal(s.getActivity(a.id,u.student).registration.status,'absent');assert.equal(s.profile(u.student).points,160);
});
test('志愿时长与积分独立结算',t=>{
  const {service:s,users:u,activity,setTime}=setup(t);const a=activity({reward_type:'hours',reward:90,attendance_mode:'checkin'});s.register(u.student,a.id);setTime(a.start_at);s.attendance(u.student,a.id,{kind:'checkin',code:a.checkin_code});setTime(a.end_at);s.maintain();
  assert.equal(s.profile(u.student).minutes,810);assert.equal(s.profile(u.student).points,160);
});
test('申请时间与整数参数有效性，驳回原因，编辑后重走审核',t=>{
  const {service:s,users:u,payload}=setup(t);
  rejects(()=>s.saveActivity(u.publisher,payload({capacity:1.5})),/整数/);
  rejects(()=>s.saveActivity(u.publisher,payload({end_at:1})),/结束/);
  rejects(()=>s.saveActivity(u.publisher,payload({start_at:NaN})),/整数/);
  const {id}=s.saveActivity(u.publisher,payload());rejects(()=>s.review(u.admin,id,{status:'rejected',note:''}),/原因/);
  s.review(u.admin,id,{status:'rejected',note:'请补充说明'});s.saveActivity(u.publisher,payload({title:'重新申请'}),id);
  assert.equal(s.getActivity(id,u.publisher).status,'pending');assert.equal(s.getActivity(id,u.publisher).review_note,'');
});
test('待审核活动过了截止时间后不能通过',t=>{
  const {service:s,users:u,payload,setTime}=setup(t);const data=payload();const {id}=s.saveActivity(u.publisher,data);setTime(data.deadline);rejects(()=>s.review(u.admin,id,{status:'approved'}),/截止/);
});
test('兑换原子扣减积分和库存，余额不足不可超兑',t=>{
  const {service:s,users:u,db}=setup(t);db.prepare('UPDATE users SET points=100 WHERE id=1').run();const stock=s.gifts(u.student)[0].stock;
  const cost=s.gifts(u.student)[0].cost,initial=s.profile(u.student).points;
  s.exchange(u.student,1);assert.equal(s.profile(u.student).points,initial-cost);assert.equal(s.gifts(u.student)[0].stock,stock-1);
  rejects(()=>s.exchange(u.student,1),/不足/);assert.equal(s.profile(u.student).points,initial-cost);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM orders').get().n,1);
});
test('缺货、下架和非学生账号无法兑换',t=>{
  const {service:s,users:u,db}=setup(t);db.prepare('UPDATE gifts SET stock=0 WHERE id=1').run();rejects(()=>s.exchange(u.student,1),/缺货/);
  db.prepare('UPDATE gifts SET enabled=0 WHERE id=2').run();rejects(()=>s.exchange(u.student,2),/下架/);
  rejects(()=>s.exchange(u.admin,3),/权限/,403);
});
test('取消订单只返还一次，并以订单创建时积分为准',t=>{
  const {service:s,users:u,db}=setup(t);const gift=s.gifts(u.student).find(g=>g.id===2),stock=gift.stock;const order=s.exchange(u.student,2);db.prepare('UPDATE gifts SET cost=200 WHERE id=2').run();s.cancelOrder(u.student,order.id);
  assert.equal(s.profile(u.student).points,160);assert.equal(s.gifts(u.student).find(g=>g.id===2).stock,stock);
  rejects(()=>s.cancelOrder(u.student,order.id),/无法取消/);assert.equal(s.profile(u.student).points,160);
});
test('订单满 7 天自动退款与返库，多次维护不重复退款',t=>{
  const {service:s,users:u,advance}=setup(t);const gift=s.gifts(u.student)[0],stock=gift.stock,cost=gift.cost;s.exchange(u.student,1);advance(7*DAY-1);s.maintain();assert.equal(s.profile(u.student).points,160-cost);
  advance(1);s.maintain();s.maintain();assert.equal(s.profile(u.student).points,160);assert.equal(s.orders(u.student)[0].status,'expired');assert.equal(s.gifts(u.student)[0].stock,stock);
});
test('核销员只能查询和核销授权礼品，不能越权或重复核销',t=>{
  const {service:s,users:u,db}=setup(t);db.prepare('UPDATE users SET points=1000 WHERE id=1').run();const denied=s.exchange(u.student,3);rejects(()=>s.verify(u.verifier,{code:denied.code},true),/权限/,403);
  const allowed=s.exchange(u.student,2);const preview=s.verify(u.verifier,{code:allowed.code},true);assert.equal(preview.student_no,u.student.student_no);
  assert.equal(s.orders(u.student).find(o=>o.id===allowed.id).status,'pending');s.verify(u.verifier,{code:allowed.code});
  rejects(()=>s.verify(u.verifier,{code:allowed.code}),/已核销/);rejects(()=>s.cancelOrder(u.student,allowed.id),/无法取消/);
  assert.equal(s.profile(u.student).points,1000-s.gifts(u.student).find(g=>g.id===3).cost-s.gifts(u.student).find(g=>g.id===2).cost);
});
test('授权可撤销；管理员权限和核销权限分离',t=>{
  const {service:s,users:u}=setup(t);const order=s.exchange(u.student,2);s.saveGrant(u.admin,{verifier_id:u.verifier.id,gift_id:2,enabled:false});
  rejects(()=>s.verify(u.verifier,{code:order.code}),/权限/,403);
  rejects(()=>s.verify(u.admin,{code:order.code}),/权限/,403);
  rejects(()=>s.saveGrant(u.publisher,{verifier_id:5,gift_id:2}),/权限/,403);
  s.saveGrant(u.admin,{verifier_id:5,gift_id:2,enabled:true});s.verify(u.verifier,{code:order.code});
});
test('过期核销码维护后不可领取',t=>{
  const {service:s,users:u,advance}=setup(t);const order=s.exchange(u.student,2);advance(7*DAY);s.maintain();rejects(()=>s.verify(u.verifier,{code:order.code}),/过期/);
});
test('学生只能取消自己的订单；管理员可查看完整信息，其他角色不可',t=>{
  const {service:s,users:u}=setup(t);const order=s.exchange(u.student,2);rejects(()=>s.cancelOrder(u.student2,order.id),/无法取消/);
  rejects(()=>s.userDetail(u.publisher,1),/权限/,403);const detail=s.userDetail(u.admin,1);assert.equal(detail.orders.length,1);assert.equal(detail.password,undefined);assert.ok(detail.ledger.length>0);
});
test('事务失败回滚积分库存与订单；用户输入不会变成 SQL',t=>{
  const {service:s,users:u,db,activity}=setup(t);const a=activity({title:"'; DROP TABLE users; --"});assert.equal(s.getActivity(a.id,u.student).title,"'; DROP TABLE users; --");
  const before=s.profile(u.student).points;
  assert.throws(()=>s.tx(()=>{db.prepare('UPDATE users SET points=points+1 WHERE id=1').run();throw Error('rollback');}));assert.equal(s.profile(u.student).points,before);
});
