const api=require('../../utils/api');const fmt=require('../../utils/format');
Page({
  data:{activity:null,user:null,error:'',busy:false,code:'',attendanceKind:'checkin',showAttendance:false,reviewNote:''},
  onLoad(options){this.id=Number(options.id);},
  onShow(){if(api.guard(this))this.load();},
  onPullDownRefresh(){this.load();},
  async load(){try{const a=fmt.activity(await api.request('/api/activities/'+this.id));const u=api.user();this.setData({activity:a,user:u,error:'',manager:u.role==='admin'||u.role==='publisher'&&a.publisher_id===u.id});}catch(e){this.setData({error:e.message});}finally{wx.stopPullDownRefresh();}},
  input(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
  async action(e){
    if(this.data.busy)return;const action=e.currentTarget.dataset.action;
    if(!await api.confirm(action==='register'?'确认报名':'取消报名',action==='register'?'请确认活动时间，报名后记得按时签到。缺席后 7 天内不能报名新活动。':'确定取消本次活动报名吗？'))return;
    this.setData({busy:true});try{const r=await api.request(`/api/activities/${this.id}/${action}`,'POST');wx.showToast({title:r.message,icon:'none'});await this.load();}catch(e){api.notify(e);}finally{this.setData({busy:false});}
  },
  attendance(e){this.setData({showAttendance:true,attendanceKind:e.currentTarget.dataset.kind,code:''});},
  closeAttendance(){this.setData({showAttendance:false});},
  async submitAttendance(){if(this.data.busy)return;this.setData({busy:true});try{const r=await api.request(`/api/activities/${this.id}/attendance`,'POST',{kind:this.data.attendanceKind,code:this.data.code});this.setData({showAttendance:false});wx.showToast({title:r.message,icon:'none'});await this.load();}catch(e){api.notify(e);}finally{this.setData({busy:false});}},
  async review(e){if(this.data.busy)return;const status=e.currentTarget.dataset.status;if(status==='rejected'&&!this.data.reviewNote.trim())return api.notify(new Error('请填写驳回原因'));if(!await api.confirm('确认审核',status==='approved'?'通过后活动将向学生开放报名。':'确定驳回并将原因发送至发布者？'))return;this.setData({busy:true});try{await api.request(`/api/activities/${this.id}/review`,'POST',{status,note:this.data.reviewNote});wx.showToast({title:'审核已完成'});await this.load();}catch(e){api.notify(e);}finally{this.setData({busy:false});}},
  edit(){wx.navigateTo({url:'/pages/publish/index?id='+this.id});},
  roster(){wx.navigateTo({url:'/pages/roster/index?id='+this.id});},
  async evidence(){try{const id=this.data.activity.evidence_id;const file=await api.download('/api/files/'+id);if(id.endsWith('.pdf'))wx.openDocument({filePath:file,fileType:'pdf',showMenu:true});else wx.previewImage({urls:[file]});}catch(e){api.notify(e);}}
});
