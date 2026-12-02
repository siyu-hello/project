const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');
const { openDatabase } = require('./database');
const { createService, ApiError } = require('./service');
const { excel } = require('./export');

const escapeXml = value => String(value == null ? '' : value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const date = value => value ? new Date(value).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}) : '—';
const attendanceNames = {registered:'已报名',checked_in:'已签到',completed:'已完成',absent:'缺席',cancelled:'已取消'};

function reportData(service, user, activityId) {
  if(activityId) {
    const {activity,rows}=service.roster(user,activityId);
    return {title:activity.title+' · 活动名单',headers:['学号','姓名','学院','参与状态','签到时间','签退时间'],rows:rows.map(r=>[r.student_no,r.name,r.college,attendanceNames[r.status],date(r.checkin_at),date(r.checkout_at)])};
  }
  service.role(user,['admin']);
  return {title:'校园志愿活动表',headers:['活动编号','活动名称','发布者','审核状态','开始时间','结束时间','地点','人数','奖励'],rows:service.activities(user).map(a=>[a.id,a.title,a.publisher_name,{pending:'待审核',approved:'已通过',rejected:'已驳回'}[a.status],date(a.start_at),date(a.end_at),a.location,`${a.enrolled}/${a.capacity}`,a.reward_type==='points'?a.reward+' 积分':a.reward+' 分钟'])};
}
function printable(report,nonce) {
  return `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeXml(report.title)}</title><style>body{font:14px system-ui;margin:36px;color:#243c32}h1{font-size:24px}p{color:#68766e}table{border-collapse:collapse;width:100%;font-size:12px}td,th{border:1px solid #cbd5ce;padding:12px;text-align:left}th{background:#edf5ee}button{border:0;border-radius:8px;padding:12px 24px;background:#215943;color:white;cursor:pointer;margin-bottom:24px}@media print{button{display:none}body{margin:0}@page{size:A4 landscape;margin:12mm}}</style><h1>${escapeXml(report.title)}</h1><p>青禾志愿 · 生成时间 ${date(Date.now())}</p><button id="print">打印 / 保存为 PDF</button><table><thead><tr>${report.headers.map(v=>'<th>'+escapeXml(v)+'</th>').join('')}</tr></thead><tbody>${report.rows.map(row=>'<tr>'+row.map(v=>'<td>'+escapeXml(v)+'</td>').join('')+'</tr>').join('')}</tbody></table><script nonce="${nonce}">document.getElementById('print').addEventListener('click',()=>window.print())</script></html>`;
}
function createApp(options = {}) {
  const db=options.db || openDatabase(options.dbPath || path.join(__dirname,'data','qinghe.sqlite'));
  const service=createService(db,{clock:options.clock,demo:options.demo ?? process.env.DEMO_MODE!=='false'});
  const uploadDir=options.uploadDir || path.join(__dirname,'uploads');
  fs.mkdirSync(uploadDir,{recursive:true});
  const tickets=new Map();
  const attempts=new Map();
  function json(res,status,data) {
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
    res.end(JSON.stringify(data));
  }
  async function readBody(req,limit=1024*1024) {
    let size=0; const chunks=[];
    for await(const chunk of req) { size+=chunk.length; if(size>limit) throw new ApiError(413,'文件或请求内容过大'); chunks.push(chunk); }
    return Buffer.concat(chunks);
  }
  async function body(req) {
    const raw=await readBody(req);
    try { const value=JSON.parse(raw.toString('utf8') || '{}'); if(!value || Array.isArray(value) || typeof value!=='object') throw Error(); return value; }
    catch { throw new ApiError(400,'请求格式不正确'); }
  }
  const server=http.createServer(async(req,res)=>{
    try {
      const url=new URL(req.url,'http://localhost');
      const route=url.pathname;
      if(req.method==='GET' && route==='/health') return json(res,200,{ok:true,name:'青禾志愿',demo:service.demo});
      if(req.method==='GET' && route.startsWith('/print/')) {
        const key=route.slice(7), ticket=tickets.get(key); tickets.delete(key);
        if(!ticket || ticket.expires<Date.now()) throw new ApiError(404,'打印链接已过期，请在小程序重新生成');
        const nonce=randomBytes(12).toString('hex');
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':`default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; frame-ancestors 'none'`});
        return res.end(printable(ticket.report,nonce));
      }
      if(req.method==='POST' && route==='/api/login') {
        const ip=req.socket.remoteAddress; const now=Date.now();
        for(const [key,value] of attempts) if(value.expires<=now) attempts.delete(key);
        const current=attempts.get(ip) || {count:0,expires:now+60000};
        if(current.count>=20) throw new ApiError(429,'尝试次数过多，请 1 分钟后重试');
        current.count++; attempts.set(ip,current);
        return json(res,200,service.login(await body(req)));
      }
      const token=(req.headers.authorization || '').replace(/^Bearer /,'');
      const user=service.auth(token);
      const idMatch=route.match(/^\/api\/activities\/(\d+)(?:\/(register|cancel|attendance|review|roster))?$/);
      const giftMatch=route.match(/^\/api\/gifts\/(\d+)(?:\/(exchange))?$/);
      const orderMatch=route.match(/^\/api\/orders\/(\d+)\/cancel$/);
      let result;
      if(req.method==='POST' && route==='/api/logout') { db.prepare('DELETE FROM sessions WHERE token=?').run(token); result={message:'已退出登录'}; }
      else if(req.method==='GET' && route==='/api/me') result=service.profile(user);
      else if(req.method==='GET' && route==='/api/stats') result=service.stats(user);
      else if(req.method==='GET' && route==='/api/activities') result=service.activities(user,url.searchParams.get('mine')==='1');
      else if(req.method==='POST' && route==='/api/activities') result=service.saveActivity(user,await body(req));
      else if(idMatch) {
        const id=Number(idMatch[1]),action=idMatch[2];
        if(req.method==='GET' && !action) result=service.getActivity(id,user);
        else if(req.method==='PUT' && !action) result=service.saveActivity(user,await body(req),id);
        else if(req.method==='GET' && action==='roster') result=service.roster(user,id);
        else if(req.method==='POST' && action==='register') result=service.register(user,id);
        else if(req.method==='POST' && action==='cancel') result=service.cancelRegistration(user,id);
        else if(req.method==='POST' && action==='attendance') result=service.attendance(user,id,await body(req));
        else if(req.method==='POST' && action==='review') result=service.review(user,id,await body(req));
      }
      else if(req.method==='GET' && route==='/api/gifts') result=service.gifts(user);
      else if(req.method==='POST' && route==='/api/gifts') result=service.saveGift(user,await body(req));
      else if(giftMatch) {
        const id=Number(giftMatch[1]);
        if(req.method==='PUT' && !giftMatch[2]) result=service.saveGift(user,await body(req),id);
        else if(req.method==='POST' && giftMatch[2]==='exchange') result=service.exchange(user,id);
      }
      else if(req.method==='GET' && route==='/api/orders') result=service.orders(user);
      else if(req.method==='POST' && orderMatch) result=service.cancelOrder(user,Number(orderMatch[1]));
      else if(req.method==='GET' && route==='/api/admin/users') result=service.users(user);
      else if(req.method==='GET' && /^\/api\/admin\/users\/\d+$/.test(route)) result=service.userDetail(user,Number(route.split('/').pop()));
      else if(req.method==='GET' && route==='/api/grants') result=service.grants(user);
      else if(req.method==='POST' && route==='/api/grants') result=service.saveGrant(user,await body(req));
      else if(req.method==='POST' && route==='/api/verify/preview') result=service.verify(user,await body(req),true);
      else if(req.method==='POST' && route==='/api/verify') result=service.verify(user,await body(req));
      else if(req.method==='GET' && route==='/api/verify/history') {
        service.role(user,['verifier']);
        result=db.prepare("SELECT o.*,u.name student_name FROM orders o JOIN users u ON u.id=o.user_id WHERE o.redeemed_by=? ORDER BY o.redeemed_at DESC LIMIT 100").all(user.id);
      }
      else if(req.method==='GET' && route==='/api/export') {
        service.role(user,['admin']);
        const report=reportData(service,user,Number(url.searchParams.get('activity')) || 0);
        res.writeHead(200,{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="qinghe-activities.xlsx"','Cache-Control':'no-store'});
        return res.end(excel(report));
      }
      else if(req.method==='POST' && route==='/api/admin/print-ticket') {
        service.role(user,['admin']); const b=await body(req);
        const report=reportData(service,user,Number(b.activity_id)||0);
        for(const [key,value] of tickets) if(value.expires<Date.now()) tickets.delete(key);
        const key=randomBytes(24).toString('hex'); tickets.set(key,{report,expires:Date.now()+5*60000});
        result={path:'/print/'+key,message:'链接 5 分钟内有效，仅可打开一次'};
      }
      else if(req.method==='POST' && route==='/api/files') {
        service.role(user,['publisher','admin']);
        const type=req.headers['content-type'] || '';
        const boundary=type.match(/boundary=(?:"([^"]+)"|([^;\s]+))/);
        if(!boundary) throw new ApiError(400,'上传格式不正确');
        const raw=await readBody(req,6*1024*1024);
        const marker=Buffer.from('--'+(boundary[1]||boundary[2]));
        let start=raw.indexOf(marker), file;
        while(start>=0) {
          const headerEnd=raw.indexOf('\r\n\r\n',start);
          if(headerEnd<0) break;
          const header=raw.subarray(start,headerEnd).toString('utf8');
          const end=raw.indexOf(Buffer.concat([Buffer.from('\r\n'),marker]),headerEnd+4);
          if(end<0) break;
          if(/filename="/.test(header)) { file=raw.subarray(headerEnd+4,end); break; }
          start=end+2;
        }
        if(!file || !file.length || file.length>5*1024*1024) throw new ApiError(400,'请选择 5MB 以内的图片或 PDF');
        let extension,mime;
        if(file.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) { extension='png'; mime='image/png'; }
        else if(file[0]===255 && file[1]===216 && file[2]===255) { extension='jpg'; mime='image/jpeg'; }
        else if(file.subarray(0,5).toString()==='%PDF-') { extension='pdf'; mime='application/pdf'; }
        else throw new ApiError(400,'仅支持 JPG、PNG、PDF 凭证');
        const id=randomBytes(16).toString('hex')+'.'+extension;
        fs.writeFileSync(path.join(uploadDir,id),file,{flag:'wx'});
        try { db.prepare('INSERT INTO files VALUES(?,?,?,?)').run(id,user.id,'活动凭证.'+extension,mime); }
        catch(e) { fs.unlinkSync(path.join(uploadDir,id)); throw e; }
        result={id,name:'活动凭证.'+extension};
      }
      else if(req.method==='GET' && /^\/api\/files\/[a-f0-9]{32}\.(png|jpg|pdf)$/.test(route)) {
        const id=route.split('/').pop(); const file=db.prepare('SELECT * FROM files WHERE id=?').get(id);
        if(!file) throw new ApiError(404,'文件不存在');
        if(user.role!=='admin' && file.owner_id!==user.id) throw new ApiError(403,'没有查看该凭证的权限');
        const fullpath=path.join(uploadDir,id);
        if(!fs.existsSync(fullpath)) throw new ApiError(404,'文件不存在');
        res.writeHead(200,{'Content-Type':file.mime,'Content-Disposition':'attachment; filename="evidence.'+id.split('.').pop()+'"','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'});
        return fs.createReadStream(fullpath).pipe(res);
      }
      if(result===undefined) throw new ApiError(404,'接口不存在');
      json(res,200,result);
    } catch(e) {
      if(e instanceof ApiError) return json(res,e.status,{message:e.message});
      console.error('[server]',e);
      if(!res.headersSent) json(res,500,{message:'服务暂时不可用，请稍后重试'});
      else res.end();
    }
  });
  server.requestTimeout=30000;
  const timer=setInterval(()=>{ try {service.maintain();} catch(e){console.error('[maintenance]',e.message);} },30000);
  timer.unref();
  server.on('close',()=>clearInterval(timer));
  return {server,service,db};
}
if(require.main===module) {
  const {server}=createApp(); const port=Number(process.env.PORT)||3000;
  const host=process.env.HOST || '127.0.0.1';
  server.listen(port,host,()=>console.log(`\n青禾志愿服务已启动：http://${host}:${port}\n健康检查：http://${host}:${port}/health\n小程序 API 地址请在 miniprogram/config.js 中设置。\n演示模式：${process.env.DEMO_MODE!=='false'?'开启':'关闭'}\n`));
}
module.exports={createApp,excel,printable};
