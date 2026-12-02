// Static visual QA from actual compiled WXML and page styles, not a substitute for WeChat's simulator.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http');
const {openDatabase}=require('../server/database');const {createService}=require('../server/service');const fmt=require('../miniprogram/utils/format');
const root=path.resolve(__dirname,'..'),output=path.join(root,'.cache/preview');fs.mkdirSync(output,{recursive:true});
const ctx=vm.createContext({window:{},console});vm.runInContext(fs.readFileSync(path.join(root,'.cache/compiled/wxml.js'),'utf8'),ctx);
const db=openDatabase(':memory:'),s=createService(db);const user=db.prepare('SELECT * FROM users WHERE id=1').get(),profile=s.profile(user);
const escape=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function html(node){if(node==null)return '';if(typeof node!=='object')return escape(node);if(node.tag==='virtual')return (node.children||[]).map(html).join('');let tag=node.tag.replace(/^wx-/,'');if(tag==='page')tag='main';if(['block'].includes(tag))return (node.children||[]).map(html).join('');const children=(node.children||[]).map(html).join('');const attrs=Object.entries(node.attr||{}).filter(([k])=>['class','style','value','placeholder','disabled','type','password','maxlength'].includes(k)).map(([k,v])=>k==='disabled'?(v?' disabled':''):' '+k+'="'+escape(v)+'"').join('');if(tag==='input')return '<input'+attrs+' />';if(['scroll-view','picker'].includes(tag))tag='div';if(tag==='textarea')return '<textarea'+attrs+'>'+children+'</textarea>';return '<'+tag+attrs+'>'+children+'</'+tag+'>';}
function css(source){return source.replace(/(\d*\.?\d+)rpx/g,(_,n)=>(Number(n)*.52)+'px').replace(/(?<![.\w-])page(?=\s*\{)/g,'main');}
const common=fs.readFileSync(path.join(root,'miniprogram/app.wxss'),'utf8');
const tabs=[{path:'/pages/home/index',name:'发现',icon:'discover'},{path:'/pages/shop/index',name:'好物',icon:'bag'},{path:'/pages/records/index',name:'足迹',icon:'foot'},{path:'/pages/me/index',name:'我的',icon:'person'}];
const roles=[{name:'学生',desc:'发现活动 · 积累成长'},{name:'发布者'},{name:'管理员'},{name:'核销员'}];
const d=new Date();const activities=s.activities(user).map(fmt.activity);
const pages={
  login:{selected:0,username:'student',password:'student123',busy:false,roles},
  home:{loading:false,error:'',user:profile,activities,filtered:activities,category:'全部',categories:['全部','校园服务','文化教育','绿色环保','社区服务','公益关怀'],query:'',stats:s.stats(user),dateLabel:`${d.getMonth()+1}月${d.getDate()}日 · 星期三`},
  shop:{gifts:s.gifts(user),filtered:s.gifts(user).map((g,i)=>({...g,art:['keycap','magnet','cap','bag'][i%4],mark:['福大','FZU','FZU','繁花'][i%4]})),points:profile.points,category:'全部',categories:['全部','校园文创','校园周边','校园服饰','生活好物'],busy:false,loading:false,error:'',role:'student'}
};
for(const [name,data] of Object.entries(pages)){
  const tree=ctx.$gwx('pages/'+name+'/index.wxml')(data),pageCss=fs.readFileSync(path.join(root,'miniprogram/pages',name,'index.wxss'),'utf8');
  const nav=name==='login'?'':html(ctx.$gwx('custom-tab-bar/index.wxml')({tabs,selected:name==='home'?0:1}));
  const tabCss=fs.readFileSync(path.join(root,'miniprogram/custom-tab-bar/index.wxss'),'utf8');
  const baseline='*{box-sizing:border-box}html,body{margin:0;width:100%;background:#f6f8f4}view,main{display:block}text{display:inline}button,input,textarea{font:inherit}input,textarea{border:0;outline:none}button{cursor:default}scroll-view{display:block} .filter{overflow-x:hidden}.bar{left:0;right:0}.login-page{min-height:100vh}';
  fs.writeFileSync(path.join(output,name+'.html'),'<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>青禾 · '+name+'</title><style>'+baseline+css(common+'\n'+pageCss+'\n'+tabCss)+'</style>'+html(tree)+nav+'</html>');
}
db.close();
const page='<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><title>青禾志愿 · 界面预览</title><style>*{box-sizing:border-box}body{margin:0;background:#e9eee5;color:#34543c;font-family:system-ui;padding:28px}h1{font-size:24px;margin:0 0 6px}p{color:#85917e;font-size:12px;margin:0 0 24px}.phones{display:flex;gap:24px;justify-content:center}.phone{border-radius:29px;border:7px solid #fdfefd;overflow:hidden;box-shadow:0 12px 40px #30442b15;background:#fff;width:404px;flex-shrink:0}.phone h2{font-size:12px;font-weight:500;letter-spacing:3px;text-align:center;margin:0;padding:12px 0;background:#f6f8f4;border-bottom:1px solid #e3e9dc}iframe{border:0;width:390px;height:790px;display:block}footer{font-size:11px;color:#95a28d;text-align:center;margin-top:18px}</style><h1>青禾志愿 QINGHE VOLUNTEER</h1><p>原生微信小程序 · 四种角色 · 让每一份善意发芽</p><div class="phones">'+[['login','欢迎来到青禾'],['home','发现志愿活动'],['shop','善意有礼']].map(([name,title])=>'<section class="phone"><h2>'+title+'</h2><iframe title="'+title+'" src="'+name+'.html"></iframe></section>').join('')+'</div><footer>界面预览基于项目 WXML 编译结果与原始样式生成。实际交互请导入微信开发者工具体验。</footer></html>';
fs.writeFileSync(path.join(output,'index.html'),page);
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';if(!/^(index|login|home|shop)\.html$/.test(name)){res.writeHead(404);return res.end();}res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(fs.readFileSync(path.join(output,name)));});
server.listen(3001,'127.0.0.1',()=>console.log('静态界面预览：http://127.0.0.1:3001（实际业务运行请使用微信开发者工具）'));
