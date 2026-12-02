const api=require('../../utils/api');const fmt=require('../../utils/format');
Page({
  data:{code:'',order:null,grants:[],history:[],busy:false,error:''},
  onShow(){if(api.guard(this))this.load();},onPullDownRefresh(){this.load();},
  async load(){try{const [grants,history]=await Promise.all([api.request('/api/grants'),api.request('/api/verify/history')]);this.setData({grants,history:history.map(fmt.order),error:''});}catch(e){this.setData({error:e.message});}finally{wx.stopPullDownRefresh();}},
  input(e){this.setData({code:e.detail.value.toUpperCase(),order:null});},
  async lookup(){if(this.data.busy)return;this.setData({busy:true,order:null});try{const order=await api.request('/api/verify/preview','POST',{code:this.data.code.trim()});this.setData({order:fmt.order(order)});}catch(e){api.notify(e);}finally{this.setData({busy:false});}},
  async redeem(){if(this.data.busy||!this.data.order)return;const o=this.data.order;if(!await api.confirm('确认发放礼品',`请核对学生信息：${o.student_name}（${o.student_no}）\n礼品：${o.gift_name}\n确认核销后，请将礼品交给该学生。`))return;
    this.setData({busy:true});try{await api.request('/api/verify','POST',{code:o.code});wx.showModal({title:'核销成功',content:'请发放「'+o.gift_name+'」。感谢你的协助！',showCancel:false,confirmColor:'#245c46'});this.setData({order:null,code:''});await this.load();}catch(e){this.setData({order:null});api.notify(e);}finally{this.setData({busy:false});}}
});
