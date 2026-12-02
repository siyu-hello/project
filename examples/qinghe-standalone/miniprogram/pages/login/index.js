const api=require('../../utils/api');
Page({
  data:{selected:0,username:'student',password:'student123',busy:false,roles:[{name:'学生',username:'student',password:'student123',desc:'发现活动 · 积累成长'},{name:'发布者',username:'publisher',password:'publisher123',desc:'发起一场有意义的行动'},{name:'管理员',username:'admin',password:'admin123',desc:'审核活动 · 管理平台'},{name:'核销员',username:'verifier',password:'verifier123',desc:'让每一份善意收获回响'}]},
  select(e){const selected=Number(e.currentTarget.dataset.index),r=this.data.roles[selected];this.setData({selected,username:r.username,password:r.password});},
  input(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
  async login(){if(this.data.busy)return;this.setData({busy:true});try{const res=await api.request('/api/login','POST',{username:this.data.username,password:this.data.password});wx.setStorageSync('token',res.token);api.saveUser(res.user);wx.switchTab({url:'/pages/home/index'});}catch(e){api.notify(e);}finally{this.setData({busy:false});}}
});
