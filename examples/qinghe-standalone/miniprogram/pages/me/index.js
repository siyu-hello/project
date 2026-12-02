const api=require('../../utils/api');const fmt=require('../../utils/format');
Page({
  data:{profile:null,roleName:'',hours:'0',error:'',blockedText:''},
  onShow(){if(api.guard(this,3))this.load();},
  async load(){try{const p=await api.request('/api/me');api.saveUser(p);this.setData({profile:p,roleName:fmt.roleNames[p.role],hours:(p.minutes/60).toFixed(1).replace(/\.0$/,''),blockedText:p.blocked_until>Date.now()?fmt.date(p.blocked_until,true):'',error:''});}catch(e){this.setData({error:e.message});}},
  records(e){wx.setStorageSync('recordTab',e.currentTarget.dataset.tab || 'activities');wx.switchTab({url:'/pages/records/index'});},
  workbench(){wx.navigateTo({url:this.data.profile.role==='verifier'?'/pages/verify/index':'/pages/workbench/index'});},
  async logout(){if(!await api.confirm('切换账号','退出当前账号后，可选择其他角色体验。'))return;try{await api.request('/api/logout','POST');}catch(e){}wx.removeStorageSync('token');wx.removeStorageSync('user');getApp().globalData.user=null;wx.navigateTo({url:'/pages/login/index'});},
  about(){wx.showModal({title:'青禾志愿',content:'让每一份善意发芽。\n校园志愿服务与积分礼品平台。\n\n当前为本地演示版，使用虚拟账号与演示数据。',showCancel:false,confirmColor:'#245c46'});}
});
