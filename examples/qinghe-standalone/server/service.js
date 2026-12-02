const { randomBytes, randomInt } = require('node:crypto');
const { DAY, checkPassword } = require('./database');

class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (message, status = 400) => { throw new ApiError(status, message); };
const text = (value, label, max = 2000) => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail(`${label}不能为空，且最多 ${max} 个字符`);
  return value.trim();
};
const integer = (value, label, min = 1, max = 1000000) => {
  if (!Number.isSafeInteger(value) || value < min || value > max) fail(`${label}须为 ${min} 至 ${max} 的整数`);
  return value;
};
const safeUser = user => { const { password, ...rest } = user; return rest; };
function createService(db, options = {}) {
  const clock = options.clock || Date.now;
  const demo = options.demo !== false;
  const tx = fn => {
    db.exec('BEGIN IMMEDIATE');
    try { const result = fn(); db.exec('COMMIT'); return result; }
    catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  function role(user, roles) { if (!roles.includes(user.role)) fail('当前账号没有此操作权限', 403); }
  function audit(user, action, detail) { db.prepare('INSERT INTO audit(user_id,action,detail,created_at) VALUES(?,?,?,?)').run(user.id, action, String(detail), clock()); }
  function points(userId, delta, reason, ref) {
    db.prepare('INSERT INTO ledger(user_id,delta,reason,ref,created_at) VALUES(?,?,?,?,?)').run(userId, delta, reason, ref, clock());
    db.prepare('UPDATE users SET points=points+? WHERE id=?').run(delta, userId);
  }
  function refund(order, status) {
    if (db.prepare("UPDATE orders SET status=? WHERE id=? AND status='pending'").run(status, order.id).changes) {
      points(order.user_id, order.cost, status === 'expired' ? '订单到期返还 · '+order.gift_name : '取消兑换返还 · '+order.gift_name, 'refund:'+order.id);
      db.prepare('UPDATE gifts SET stock=stock+1 WHERE id=?').run(order.gift_id);
    }
  }
  function reward(reg, activity) {
    if (reg.rewarded) return;
    db.prepare("UPDATE registrations SET status='completed',rewarded=1 WHERE id=?").run(reg.id);
    if (activity.reward_type === 'points') points(reg.user_id, activity.reward, '活动奖励 · '+activity.title, 'activity:'+reg.id);
    else db.prepare('UPDATE users SET minutes=minutes+? WHERE id=?').run(activity.reward, reg.user_id);
  }
  function maintain() {
    tx(() => {
      const now = clock();
      db.prepare("SELECT * FROM orders WHERE status='pending' AND expires_at<=?").all(now).forEach(order=>refund(order,'expired'));
      const ended = db.prepare("SELECT r.*,a.end_at,a.attendance_mode FROM registrations r JOIN activities a ON a.id=r.activity_id WHERE a.status='approved' AND a.end_at<=? AND r.status IN ('registered','checked_in')").all(now);
      for(const reg of ended) {
        const activity = db.prepare('SELECT * FROM activities WHERE id=?').get(reg.activity_id);
        if(reg.checkin_at && (activity.attendance_mode === 'checkin' || reg.checkout_at)) reward(reg, activity);
        else {
          db.prepare("UPDATE registrations SET status='absent' WHERE id=?").run(reg.id);
          db.prepare('UPDATE users SET blocked_until=MAX(blocked_until,?) WHERE id=?').run(activity.end_at+7*DAY, reg.user_id);
        }
      }
      db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(now);
    });
  }
  function auth(token) {
    maintain();
    const user = db.prepare('SELECT u.* FROM users u JOIN sessions s ON s.user_id=u.id WHERE s.token=? AND s.expires_at>?').get(token || '',clock());
    if(!user) fail('登录已过期，请重新登录',401);
    return user;
  }
  function login(body) {
    if(!demo) fail('演示登录已关闭，请接入学校统一身份认证后使用',403);
    const username = text(body.username,'账号',50);
    const password = text(body.password,'密码',100);
    const user = db.prepare('SELECT * FROM users WHERE username=?').get(username);
    if(!user || !checkPassword(password,user.password)) fail('账号或密码不正确',401);
    const token = randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(token,user.id,clock()+7*DAY);
    return { token, user: safeUser(user), demo: true };
  }
  function activities(user, mine = false) {
    let rows = db.prepare(`SELECT a.*,u.name publisher_name,(SELECT COUNT(*) FROM registrations r WHERE r.activity_id=a.id AND r.status!='cancelled') enrolled FROM activities a JOIN users u ON u.id=a.publisher_id ORDER BY a.start_at`).all();
    if(user.role==='student' || user.role==='verifier') rows=rows.filter(a=>a.status==='approved');
    if(user.role==='publisher') rows=rows.filter(a=>a.status==='approved' || a.publisher_id===user.id);
    if(mine) rows=rows.filter(a=>a.publisher_id===user.id);
    return rows.map(a=>decorateActivity(a,user));
  }
  function decorateActivity(a,user) {
    const reg=db.prepare('SELECT * FROM registrations WHERE activity_id=? AND user_id=?').get(a.id,user.id);
    const {checkin_code,checkout_code,...publicActivity}=a;
    const result={...publicActivity,registration:reg || null};
    if(user.role==='admin' || (user.role==='publisher' && a.publisher_id===user.id)) Object.assign(result,{checkin_code,checkout_code});
    return result;
  }
  function getActivity(id,user) {
    const a=db.prepare(`SELECT a.*,u.name publisher_name,(SELECT COUNT(*) FROM registrations r WHERE r.activity_id=a.id AND r.status!='cancelled') enrolled FROM activities a JOIN users u ON u.id=a.publisher_id WHERE a.id=?`).get(id);
    if(!a) fail('活动不存在',404);
    if(a.status!=='approved' && user.role!=='admin' && a.publisher_id!==user.id) fail('没有查看此活动的权限',403);
    return decorateActivity(a,user);
  }
  function register(user,id) {
    role(user,['student']);
    return tx(()=>{
      const now=clock();
      const current=db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
      if(current.blocked_until>now) fail('因活动缺席，7 天限制期内暂不能报名');
      const a=db.prepare('SELECT * FROM activities WHERE id=?').get(id);
      if(!a || a.status!=='approved') fail('活动尚未开放报名');
      if(now>=a.deadline || now>=a.start_at) fail('该活动报名已截止');
      if(a.audience!=='全校学生' && a.audience!==current.college) fail('本活动仅面向'+a.audience);
      const old=db.prepare('SELECT * FROM registrations WHERE activity_id=? AND user_id=?').get(id,user.id);
      if(old && old.status!=='cancelled') fail('你已经报名此活动');
      const clash=db.prepare("SELECT a.title FROM registrations r JOIN activities a ON a.id=r.activity_id WHERE r.user_id=? AND r.status NOT IN ('cancelled','absent') AND a.status='approved' AND a.start_at<? AND a.end_at>? LIMIT 1").get(user.id,a.end_at,a.start_at);
      if(clash) fail('时间冲突：你已报名「'+clash.title+'」');
      const count=db.prepare("SELECT COUNT(*) n FROM registrations WHERE activity_id=? AND status!='cancelled'").get(id).n;
      if(count>=a.capacity) fail('活动名额已满');
      if(old) db.prepare("UPDATE registrations SET status='registered',created_at=?,checkin_at=NULL,checkout_at=NULL,rewarded=0 WHERE id=?").run(now,old.id);
      else db.prepare('INSERT INTO registrations(activity_id,user_id,created_at) VALUES(?,?,?)').run(id,user.id,now);
      return {message:'报名成功，期待与你相遇'};
    });
  }
  function cancelRegistration(user,id) {
    role(user,['student']);
    return tx(()=>{
      const a=db.prepare('SELECT * FROM activities WHERE id=?').get(id);
      if(!a) fail('活动不存在',404);
      if(clock()>=a.deadline) fail('报名截止后无法取消，请联系活动发布者');
      if(!db.prepare("UPDATE registrations SET status='cancelled' WHERE activity_id=? AND user_id=? AND status='registered'").run(id,user.id).changes) fail('当前报名状态不可取消');
      return {message:'已取消报名'};
    });
  }
  function attendance(user,id,body) {
    role(user,['student']);
    return tx(()=>{
      const a=db.prepare("SELECT * FROM activities WHERE id=? AND status='approved'").get(id);
      const r=db.prepare('SELECT * FROM registrations WHERE activity_id=? AND user_id=?').get(id,user.id);
      if(!a || !r || !['registered','checked_in'].includes(r.status)) fail('请先报名，或检查签到状态');
      const now=clock();
      const kind=body.kind;
      if(!['checkin','checkout'].includes(kind)) fail('签到类型不正确');
      if(now<a.start_at-30*60000 || now>=a.end_at) fail('签到开放时间为活动开始前 30 分钟至结束前');
      if(kind==='checkin') {
        if(r.checkin_at) fail('已经签到，请勿重复操作');
        if(body.code!==a.checkin_code) fail('签到码不正确');
        db.prepare("UPDATE registrations SET checkin_at=?,status='checked_in' WHERE id=?").run(now,r.id);
      } else {
        if(a.attendance_mode!=='both') fail('本活动无需签退');
        if(!r.checkin_at) fail('请先签到');
        if(now<a.end_at-15*60000) fail('签退在活动结束前 15 分钟开放');
        if(body.code!==a.checkout_code) fail('签退码不正确');
        db.prepare('UPDATE registrations SET checkout_at=? WHERE id=?').run(now,r.id);
        reward(r,a);
      }
      return {message:kind==='checkin'?'签到成功，感谢你的参与':'签退成功，奖励已到账'};
    });
  }
  function saveActivity(user,body,id) {
    role(user,['publisher','admin']);
    const titleValue=text(body.title,'活动名称',60);
    const category=text(body.category,'活动分类',20);
    if(!['hours','points'].includes(body.reward_type)) fail('请选择志愿时长或积分奖励');
    const amount=integer(body.reward,'奖励数量',1,10000);
    const capacity=integer(body.capacity,'参与人数',1,10000);
    const audience=text(body.audience,'面向对象',50);
    const location=text(body.location,'活动地点',100);
    const description=text(body.description,'活动介绍',3000);
    if(!['both','checkin'].includes(body.attendance_mode)) fail('签到方式不正确');
    const {start_at,end_at,deadline}=body;
    [start_at,end_at,deadline].forEach(v=>integer(v,'时间',1,9000000000000));
    if(start_at<=clock() || end_at<=start_at || deadline>start_at || deadline<=clock()) fail('请设置未来的报名截止和活动时间，结束须晚于开始，截止不得晚于开始');
    const notes=typeof body.notes==='string'?body.notes.trim().slice(0,2000):'';
    const evidence=body.evidence_id || null;
    if(evidence && !db.prepare('SELECT id FROM files WHERE id=? AND (owner_id=? OR ?=1)').get(evidence,user.id,user.role==='admin'?1:0)) fail('凭证文件不可用');
    const values=[titleValue,category,body.reward_type,amount,audience,capacity,start_at,end_at,deadline,location,body.attendance_mode,description,notes,evidence];
    return tx(()=>{
      if(id) {
        const a=db.prepare('SELECT * FROM activities WHERE id=?').get(id);
        if(!a) fail('活动不存在',404);
        if(a.publisher_id!==user.id && user.role!=='admin') fail('只能编辑自己发布的活动',403);
        if(!['pending','rejected'].includes(a.status)) fail('仅待审核或已驳回的活动可编辑');
        db.prepare("UPDATE activities SET title=?,category=?,reward_type=?,reward=?,audience=?,capacity=?,start_at=?,end_at=?,deadline=?,location=?,attendance_mode=?,description=?,notes=?,evidence_id=?,status='pending',review_note='' WHERE id=?").run(...values,id);
      } else {
        id=Number(db.prepare(`INSERT INTO activities(title,category,reward_type,reward,audience,capacity,start_at,end_at,deadline,location,attendance_mode,description,notes,evidence_id,publisher_id,checkin_code,checkout_code,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(...values,user.id,String(randomInt(100000,1000000)),String(randomInt(100000,1000000)),clock()).lastInsertRowid);
      }
      audit(user,'提交活动',id);
      return {id,message:'已提交，等待管理员审核'};
    });
  }
  function review(user,id,body) {
    role(user,['admin']);
    if(!['approved','rejected'].includes(body.status)) fail('审核状态不正确');
    const note=body.status==='rejected'?text(body.note,'驳回原因',300):String(body.note || '').slice(0,300);
    return tx(()=>{
      const a=db.prepare("SELECT * FROM activities WHERE id=? AND status='pending'").get(id);
      if(!a) fail('活动不存在或已审核');
      if(body.status==='approved' && a.deadline<=clock()) fail('报名截止时间已过，请驳回并请发布者修改');
      db.prepare('UPDATE activities SET status=?,review_note=? WHERE id=?').run(body.status,note,id);
      audit(user,'审核活动',`${id}:${body.status}:${note}`);
      return {message:body.status==='approved'?'活动已通过审核':'活动已驳回'};
    });
  }
  function gifts(user) {
    return db.prepare(`SELECT * FROM gifts ${user.role==='admin'?'':'WHERE enabled=1'} ORDER BY id`).all();
  }
  function saveGift(user,body,id) {
    role(user,['admin']);
    const values=[text(body.name,'礼品名称',60),text(body.description,'礼品介绍',500),integer(body.cost,'所需积分',1,100000),integer(body.stock,'可兑换库存',0,100000),text(body.category,'礼品分类',20),body.enabled===false || body.enabled===0?0:1];
    return tx(()=>{
      if(id) { if(!db.prepare('UPDATE gifts SET name=?,description=?,cost=?,stock=?,category=?,enabled=? WHERE id=?').run(...values,id).changes) fail('礼品不存在',404); }
      else id=Number(db.prepare('INSERT INTO gifts(name,description,cost,stock,category,enabled) VALUES(?,?,?,?,?,?)').run(...values).lastInsertRowid);
      audit(user,'维护礼品',id); return {id,message:'礼品已保存'};
    });
  }
  function exchange(user,id) {
    role(user,['student']);
    return tx(()=>{
      const gift=db.prepare('SELECT * FROM gifts WHERE id=? AND enabled=1').get(id);
      if(!gift) fail('礼品已下架');
      if(gift.stock<1) fail('礼品暂时缺货');
      const current=db.prepare('SELECT points FROM users WHERE id=?').get(user.id);
      if(current.points<gift.cost) fail('可用积分不足');
      const code=randomBytes(6).toString('hex').toUpperCase();
      const now=clock();
      const orderId=Number(db.prepare('INSERT INTO orders(user_id,gift_id,gift_name,cost,code,created_at,expires_at) VALUES(?,?,?,?,?,?,?)').run(user.id,id,gift.name,gift.cost,code,now,now+7*DAY).lastInsertRowid);
      points(user.id,-gift.cost,'兑换礼品 · '+gift.name,'order:'+orderId);
      db.prepare('UPDATE gifts SET stock=stock-1 WHERE id=?').run(id);
      return {id:orderId,code,message:'兑换成功，请在 7 天内前往服务站核销'};
    });
  }
  function orders(user) {
    return db.prepare('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC').all(user.id);
  }
  function cancelOrder(user,id) {
    role(user,['student']);
    return tx(()=>{
      const order=db.prepare("SELECT * FROM orders WHERE id=? AND user_id=? AND status='pending'").get(id,user.id);
      if(!order) fail('当前订单无法取消');
      refund(order,'cancelled'); return {message:'订单已取消，积分已退还'};
    });
  }
  function verify(user,body,preview=false) {
    role(user,['verifier']);
    const code=text(body.code,'核销码',30).toUpperCase();
    return tx(()=>{
      const order=db.prepare('SELECT o.*,u.name student_name,u.student_no FROM orders o JOIN users u ON u.id=o.user_id WHERE o.code=?').get(code);
      if(!order) fail('核销码不存在',404);
      if(!db.prepare('SELECT 1 FROM grants WHERE verifier_id=? AND gift_id=?').get(user.id,order.gift_id)) fail('你没有此礼品的核销权限',403);
      if(order.status!=='pending' || order.expires_at<=clock()) fail('订单已核销、取消或过期');
      if(preview) return order;
      db.prepare("UPDATE orders SET status='redeemed',redeemed_by=?,redeemed_at=? WHERE id=? AND status='pending'").run(user.id,clock(),order.id);
      audit(user,'核销订单',order.id);
      return {message:'核销成功，请交付礼品',order:{...order,status:'redeemed'}};
    });
  }
  function roster(user,id) {
    role(user,['admin','publisher']);
    const activity=getActivity(id,user);
    if(user.role==='publisher' && activity.publisher_id!==user.id) fail('只能查看自己活动的名单',403);
    const rows=db.prepare('SELECT r.*,u.name,u.student_no,u.college FROM registrations r JOIN users u ON u.id=r.user_id WHERE r.activity_id=? ORDER BY r.id').all(id);
    return {activity,rows};
  }
  function profile(user) {
    const fresh=safeUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id));
    return {...fresh, ledger:db.prepare('SELECT * FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 100').all(user.id),
      registrations:db.prepare('SELECT r.*,a.title,a.start_at,a.end_at,a.location,a.reward_type,a.reward,a.attendance_mode FROM registrations r JOIN activities a ON a.id=r.activity_id WHERE r.user_id=? ORDER BY a.start_at DESC').all(user.id),orders:orders(user)};
  }
  function users(user) { role(user,['admin']); return db.prepare('SELECT id,username,role,name,student_no,college,points,minutes,blocked_until FROM users ORDER BY id').all(); }
  function userDetail(user,id) { role(user,['admin']); const found=db.prepare('SELECT * FROM users WHERE id=?').get(id); if(!found) fail('用户不存在',404); return profile(found); }
  function grants(user) {
    role(user,['admin','verifier']);
    return db.prepare(`SELECT g.*,u.name verifier_name,f.name gift_name FROM grants g JOIN users u ON u.id=g.verifier_id JOIN gifts f ON f.id=g.gift_id ${user.role==='verifier'?'WHERE g.verifier_id=?':''}`).all(...(user.role==='verifier'?[user.id]:[]));
  }
  function saveGrant(user,body) {
    role(user,['admin']);
    const verifier=integer(body.verifier_id,'核销员'); const gift=integer(body.gift_id,'礼品');
    if(!db.prepare("SELECT id FROM users WHERE id=? AND role='verifier'").get(verifier) || !db.prepare('SELECT id FROM gifts WHERE id=?').get(gift)) fail('请选择有效的核销员与礼品');
    return tx(()=>{
      if(body.enabled===false) db.prepare('DELETE FROM grants WHERE verifier_id=? AND gift_id=?').run(verifier,gift);
      else db.prepare('INSERT OR IGNORE INTO grants VALUES(?,?)').run(verifier,gift);
      audit(user,body.enabled===false?'撤销核销权限':'授予核销权限',`${verifier}:${gift}`); return {message:'核销权限已更新'};
    });
  }
  function stats(user) {
    const result={activities:db.prepare("SELECT COUNT(*) n FROM activities WHERE status='approved'").get().n,students:db.prepare("SELECT COUNT(*) n FROM users WHERE role='student'").get().n};
    if(user.role==='admin') Object.assign(result,{pending:db.prepare("SELECT COUNT(*) n FROM activities WHERE status='pending'").get().n,orders:db.prepare("SELECT COUNT(*) n FROM orders WHERE status='pending'").get().n});
    return result;
  }
  return {db, clock, demo, tx, role, audit, maintain, auth, login, activities,getActivity,register,cancelRegistration,attendance,saveActivity,review,gifts,saveGift,exchange,orders,cancelOrder,verify,roster,profile,users,userDetail,grants,saveGrant,stats};
}
module.exports={createService,ApiError};
