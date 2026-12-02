const api=require('../../utils/api');
Page({
  data:{gifts:[],filtered:[],points:0,category:'全部',categories:['全部','校园文创','校园周边','校园服饰','生活好物'],busy:false,loading:true,error:'',role:''},
  onShow(){if(api.guard(this,1))this.load();},onPullDownRefresh(){this.load();},
  async load(){this.setData({loading:true,error:''});try{const [gifts,me]=await Promise.all([api.request('/api/gifts'),api.request('/api/me')]);this.setData({gifts:gifts.map((g,i)=>({...g,art:['keycap','magnet','cap','bag'][i%4],mark:['福大','FZU','FZU','繁花'][i%4]})),points:me.points,role:me.role});api.saveUser(me);this.filter();}catch(e){this.setData({error:e.message});}finally{this.setData({loading:false});wx.stopPullDownRefresh();}},
  category(e){this.setData({category:e.currentTarget.dataset.value});this.filter();},filter(){this.setData({filtered:this.data.gifts.filter(g=>this.data.category==='全部'||g.category===this.data.category)});},
  orders(){wx.setStorageSync('recordTab','orders');wx.switchTab({url:'/pages/records/index'});},
  async exchange(e){if(this.data.busy)return;const id=Number(e.currentTarget.dataset.id),g=this.data.gifts.find(x=>x.id===id);if(!await api.confirm('兑换 '+g.name,`将使用 ${g.cost} 积分，订单 7 天内有效。超期未核销会自动退还积分，请前往指定服务站领取。`))return;this.setData({busy:true});try{const r=await api.request(`/api/gifts/${id}/exchange`,'POST');await this.load();wx.showModal({title:'兑换成功',content:'核销码：'+r.code+'\n请在 7 天内到服务站领取，可在「足迹 · 兑换订单」查看。',showCancel:false,confirmColor:'#245c46'});}catch(e){api.notify(e);}finally{this.setData({busy:false});}}
});
