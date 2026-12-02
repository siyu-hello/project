// Execute the actual mini-program Page controllers against a real HTTP service.
// wx network/storage/navigation dialogs are adapted here; layout remains verified separately by wcc/wcsc.
const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const path=require('node:path');const os=require('node:os');
const {openDatabase}=require('../server/database');const {createApp}=require('../server/index');
async function setup(t){
  let now=Date.now();const db=openDatabase(':memory:',now),dir=fs.mkdtempSync(path.join(os.tmpdir(),'qinghe-pages-'));
  const app=createApp({db,clock:()=>now,uploadDir:dir});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
  t.after(async()=>{await new Promise(r=>app.server.close(r));db.close();fs.rmSync(dir,{recursive:true,force:true});});
  const baseURL='http://127.0.0.1:'+app.server.address().port,storage=new Map(),miniApp={globalData:{user:null}},messages=[],navigation=[];
  const wx={getStorageSync:k=>storage.get(k),setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),
    showModal:o=>{messages.push(o);if(o.success)o.success({confirm:true});},showToast:o=>messages.push(o),
    switchTab:o=>{navigation.push(o.url);if(o.success)o.success();},navigateTo:o=>navigation.push(o.url),navigateBack:()=>navigation.push('back'),stopPullDownRefresh:()=>{},
    setClipboardData:o=>{storage.set('clipboard',o.data);if(o.success)o.success();},
    request:o=>{fetch(o.url,{method:o.method,headers:o.header,body:o.data===undefined?undefined:JSON.stringify(o.data)}).then(async r=>o.success({statusCode:r.status,data:await r.json()})).catch(e=>o.fail(e));}};
  const root=path.resolve(__dirname,'../miniprogram'),cache=new Map();let currentDefinition;
  function load(filename){
    const absolute=path.resolve(filename);if(absolute===path.join(root,'config.js'))return {baseURL};
    if(cache.has(absolute))return cache.get(absolute).exports;
    const module={exports:{}};cache.set(absolute,module);
    const context={module,exports:module.exports,wx,getApp:()=>miniApp,Page:d=>{currentDefinition=d;},Component:d=>{currentDefinition=d;},console,require:id=>load(path.resolve(path.dirname(absolute),id)+(path.extname(id)?'':'.js'))};
    vm.runInNewContext(fs.readFileSync(absolute,'utf8'),context,{filename:absolute});return module.exports;
  }
  function page(name){const file=path.join(root,'pages',name,'index.js');cache.delete(file);load(file);const definition=currentDefinition;
    const instance={...definition,data:structuredClone(definition.data),setData(patch){Object.assign(this.data,patch);},getTabBar(){return {setData(){}};}};
    for(const key of Object.keys(instance))if(typeof instance[key]==='function')instance[key]=instance[key].bind(instance);return instance;
  }
  async function login(index){const p=page('login');p.select({currentTarget:{dataset:{index}}});await p.login();assert.ok(storage.get('token'));return p;}
  return {...app,storage,messages,navigation,page,login,setTime:n=>{now=n;}};
}
const event=dataset=>({currentTarget:{dataset}});
test('真实页面控制器：登录、发现搜索、报名、签到、商城兑换与订单跳转',async t=>{
  const {page,login,storage,db,setTime}=await setup(t);await login(0);const home=page('home');await home.load();assert.equal(home.data.error,'');assert.equal(home.data.user.name,'林同学');assert.equal(home.data.activities.length,4);
  home.search({detail:{value:'书香'}});assert.equal(home.data.filtered.length,1);home.category(event({value:'绿色环保'}));assert.equal(home.data.filtered.length,0);
  const detail=page('activity');detail.onLoad({id:'1'});await detail.load();assert.equal(detail.data.manager,false);await detail.action(event({action:'register'}));assert.equal(detail.data.activity.registration.status,'registered');
  const active=page('activity');active.onLoad({id:'4'});await active.load();active.attendance(event({kind:'checkin'}));active.setData({code:'123456'});await active.submitAttendance();assert.equal(active.data.activity.registration.status,'checked_in');
  setTime(db.prepare('SELECT end_at FROM activities WHERE id=4').get().end_at-600000);active.attendance(event({kind:'checkout'}));active.setData({code:'654321'});await active.submitAttendance();assert.equal(active.data.activity.registration.status,'completed');
  const shop=page('shop');await shop.load();assert.equal(shop.data.points,180);await shop.exchange(event({id:2}));assert.equal(shop.data.points,135);
  shop.orders();assert.equal(storage.get('recordTab'),'orders');const records=page('records');await records.load();assert.equal(records.data.orders.length,1);assert.equal(records.data.orders[0].gift_name,'福大冰箱贴 · 四季系列');
  records.copy(event({code:records.data.orders[0].code}));assert.equal(storage.get('clipboard'),records.data.orders[0].code);
  const me=page('me');await me.load();assert.equal(me.data.profile.points,135);assert.equal(me.data.hours,'12');
});
test('真实页面控制器：发布者提交、管理员审核与用户详情、核销员查询发放',async t=>{
  const {page,login,db}=await setup(t);await login(0);const shop=page('shop');await shop.load();await shop.exchange(event({id:2}));const code=db.prepare('SELECT code FROM orders').get().code;
  await login(1);const publish=page('publish');await publish.onLoad({});publish.setData({title:'页面联调活动',location:'大学生活动中心',description:'页面提交的一场志愿活动'});await publish.submit();
  const created=db.prepare("SELECT * FROM activities WHERE title='页面联调活动'").get();assert.ok(created);assert.equal(created.status,'pending');
  const pub=page('workbench');pub.setData({user:{id:3,role:'publisher'}});await pub.load();assert.ok(pub.data.activities.some(a=>a.id===created.id));
  await login(2);const admin=page('workbench');admin.setData({user:{id:4,role:'admin'}});await admin.load();assert.equal(admin.data.error,'');assert.equal(admin.data.users.length,5);
  const detail=page('activity');detail.onLoad({id:String(created.id)});await detail.load();await detail.review(event({status:'approved'}));assert.equal(detail.data.activity.status,'approved');
  const user=page('user');user.onLoad({id:'1'});await user.load();assert.equal(user.data.orders.length,1);assert.equal(user.data.profile.name,'林同学');
  const roster=page('roster');roster.onLoad({id:'4'});await roster.load();assert.equal(roster.data.rows.length,1);
  await login(3);const verify=page('verify');await verify.load();verify.setData({code});await verify.lookup();assert.equal(verify.data.order.student_name,'林同学');await verify.redeem();assert.equal(verify.data.order,null);assert.equal(verify.data.history.length,1);assert.equal(db.prepare('SELECT status FROM orders').get().status,'redeemed');
});
