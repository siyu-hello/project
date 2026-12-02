const api=require('../../utils/api');const fmt=require('../../utils/format');
Page({
  data:{activity:null,rows:[],error:'',query:'',filtered:[],isAdmin:false,busy:false},
  onLoad(o){this.id=Number(o.id);},onShow(){if(api.guard(this))this.load();},onPullDownRefresh(){this.load();},
  async load(){try{const result=await api.request(`/api/activities/${this.id}/roster`);this.setData({activity:result.activity,rows:result.rows.map(r=>({...r,statusName:fmt.registrationNames[r.status],checkinText:fmt.date(r.checkin_at,true),checkoutText:fmt.date(r.checkout_at,true)})),isAdmin:api.user().role==='admin',error:''});this.filter();}catch(e){this.setData({error:e.message});}finally{wx.stopPullDownRefresh();}},
  input(e){this.setData({query:e.detail.value});this.filter();},filter(){const q=this.data.query;this.setData({filtered:this.data.rows.filter(r=>!q||[r.name,r.student_no,r.college].join(' ').includes(q))});},
  async export(){if(this.data.busy)return;this.setData({busy:true});try{const filePath=await api.download('/api/export?activity='+this.id);wx.openDocument({filePath,fileType:'xlsx',showMenu:true});}catch(e){api.notify(e);}finally{this.setData({busy:false});}},
  async print(){if(this.data.busy)return;this.setData({busy:true});try{const r=await api.request('/api/admin/print-ticket','POST',{activity_id:this.id});wx.setClipboardData({data:api.baseURL+r.path,success(){wx.showModal({title:'打印链接已复制',content:'在电脑浏览器粘贴打开，再点击打印。链接 5 分钟内有效，仅可打开一次。',showCancel:false,confirmColor:'#245c46'});}});}catch(e){api.notify(e);}finally{this.setData({busy:false});}}
});
