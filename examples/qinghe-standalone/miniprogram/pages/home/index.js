const api=require('../../utils/api');const fmt=require('../../utils/format');
Page({
  data:{loading:true,error:'',user:null,activities:[],filtered:[],category:'全部',categories:['全部','校园服务','文化教育','绿色环保','社区服务','公益关怀'],query:'',stats:{},roleName:'',dateLabel:''},
  onShow(){if(!api.guard(this,0))return;this.load();},
  async load(){this.setData({loading:true,error:''});try{const [activities,profile,stats]=await Promise.all([api.request('/api/activities'),api.request('/api/me'),api.request('/api/stats')]);api.saveUser(profile);const d=new Date();this.setData({activities:activities.map(fmt.activity),user:profile,stats,roleName:fmt.roleNames[profile.role],dateLabel:`${d.getMonth()+1}月${d.getDate()}日 · ${['星期日','星期一','星期二','星期三','星期四','星期五','星期六'][d.getDay()]}`});this.filter();}catch(e){this.setData({error:e.message});}finally{this.setData({loading:false});wx.stopPullDownRefresh();}},
  onPullDownRefresh(){this.load();},
  filter(){const {category,query,activities}=this.data;this.setData({filtered:activities.filter(a=>(category==='全部'||a.category===category)&&(!query||[a.title,a.location,a.description].join(' ').includes(query)))});},
  category(e){this.setData({category:e.currentTarget.dataset.value});this.filter();},
  search(e){this.setData({query:e.detail.value});this.filter();},
  detail(e){wx.navigateTo({url:'/pages/activity/index?id='+e.currentTarget.dataset.id});},
  workbench(){const role=this.data.user.role;wx.navigateTo({url:role==='verifier'?'/pages/verify/index':'/pages/workbench/index'});},
  records(){wx.switchTab({url:'/pages/records/index'});},
  shop(){wx.switchTab({url:'/pages/shop/index'});}
});
