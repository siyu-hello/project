const api=require('../../utils/api');const fmt=require('../../utils/format');
Page({
  data:{profile:null,error:'',registrations:[],orders:[],ledger:[],roleName:'',blockedText:''},
  onLoad(o){this.id=Number(o.id);},onShow(){if(api.guard(this))this.load();},
  async load(){try{const p=await api.request('/api/admin/users/'+this.id);this.setData({profile:p,roleName:fmt.roleNames[p.role],hours:(p.minutes/60).toFixed(1),blockedText:p.blocked_until>Date.now()?fmt.date(p.blocked_until,true):'无报名限制',registrations:p.registrations.map(r=>({...r,statusName:fmt.registrationNames[r.status],dateText:fmt.date(r.start_at,true)})),orders:p.orders.map(fmt.order),ledger:p.ledger.map(l=>({...l,dateText:fmt.date(l.created_at,true)})),error:''});}catch(e){this.setData({error:e.message});}}
});
