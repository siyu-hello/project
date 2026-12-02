const api=require('../../utils/api');const fmt=require('../../utils/format');
Page({
  data:{tab:'activities',profile:null,registrations:[],orders:[],ledger:[],error:'',loading:true,busy:false},
  onShow(){if(!api.guard(this,2))return;const tab=wx.getStorageSync('recordTab');if(tab){this.setData({tab});wx.removeStorageSync('recordTab');}this.load();},
  onPullDownRefresh(){this.load();},
  async load(){this.setData({loading:true,error:''});try{const me=await api.request('/api/me');api.saveUser(me);this.setData({profile:me,registrations:me.registrations.map(r=>({...r,statusName:fmt.registrationNames[r.status],dateText:fmt.date(r.start_at),rewardText:r.reward_type==='points'?r.reward+' 积分':(r.reward/60)+' 小时'})),orders:me.orders.map(fmt.order),ledger:me.ledger.map(l=>({...l,dateText:fmt.date(l.created_at,true)})),hours:(me.minutes/60).toFixed(1).replace(/\.0$/,'')});}catch(e){this.setData({error:e.message});}finally{this.setData({loading:false});wx.stopPullDownRefresh();}},
  tab(e){this.setData({tab:e.currentTarget.dataset.tab});},
  detail(e){wx.navigateTo({url:'/pages/activity/index?id='+e.currentTarget.dataset.id});},
  copy(e){wx.setClipboardData({data:e.currentTarget.dataset.code});},
  async cancel(e){if(this.data.busy)return;if(!await api.confirm('取消兑换','取消后积分立即返还，礼品库存将释放。'))return;this.setData({busy:true});try{await api.request('/api/orders/'+e.currentTarget.dataset.id+'/cancel','POST');wx.showToast({title:'积分已返还'});await this.load();}catch(e){api.notify(e);}finally{this.setData({busy:false});}}
});
