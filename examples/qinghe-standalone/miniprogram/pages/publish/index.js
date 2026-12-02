const api=require('../../utils/api');
const pad=n=>String(n).padStart(2,'0');
function split(ts){const d=new Date(ts);return {date:`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,time:`${pad(d.getHours())}:${pad(d.getMinutes())}`};}
Page({
  data:{busy:false,uploading:false,id:0,categories:['校园服务','文化教育','绿色环保','社区服务','公益关怀'],audiences:['全校学生','信息工程学院','人文学院','经济管理学院','外国语学院','艺术学院'],categoryIndex:0,audienceIndex:0,rewardIndex:0,attendanceIndex:0,rewardTypes:['志愿时长（分钟）','积分奖励'],attendanceModes:['签到 + 签退','仅签到'],title:'',reward:'120',capacity:'30',location:'',description:'',notes:'',evidence_id:'',evidenceName:'',startDate:'',startTime:'09:00',endDate:'',endTime:'11:00',deadlineDate:'',deadlineTime:'18:00',error:''},
  async onLoad(options){if(!api.guard(this))return;const u=api.user();if(!['publisher','admin'].includes(u.role)){this.setData({error:'当前账号无活动发布权限'});return;}
    const now=Date.now(),start=split(now+3*86400000),deadline=split(now+2*86400000);
    this.setData({startDate:start.date,endDate:start.date,deadlineDate:deadline.date});
    if(options.id){try{const a=await api.request('/api/activities/'+options.id);const s=split(a.start_at),e=split(a.end_at),d=split(a.deadline);const audiences=this.data.audiences.includes(a.audience)?this.data.audiences:[...this.data.audiences,a.audience];this.setData({id:a.id,title:a.title,categoryIndex:Math.max(0,this.data.categories.indexOf(a.category)),audiences,audienceIndex:audiences.indexOf(a.audience),rewardIndex:a.reward_type==='hours'?0:1,attendanceIndex:a.attendance_mode==='both'?0:1,reward:String(a.reward),capacity:String(a.capacity),location:a.location,description:a.description,notes:a.notes,evidence_id:a.evidence_id || '',evidenceName:a.evidence_id?'已上传凭证（可重新选择）':'',startDate:s.date,startTime:s.time,endDate:e.date,endTime:e.time,deadlineDate:d.date,deadlineTime:d.time});}catch(e){this.setData({error:e.message});}}
  },
  input(e){this.setData({[e.currentTarget.dataset.field]:e.detail.value});},
  select(e){this.setData({[e.currentTarget.dataset.field]:Number(e.detail.value)});},
  upload(){if(this.data.uploading)return;wx.chooseMessageFile({count:1,type:'file',extension:['jpg','jpeg','png','pdf'],success:async r=>{const file=r.tempFiles[0];if(file.size>5*1024*1024)return api.notify(new Error('凭证不能超过 5MB'));this.setData({uploading:true});try{const result=await api.upload(file.path);this.setData({evidence_id:result.id,evidenceName:file.name});wx.showToast({title:'凭证已上传'});}catch(e){api.notify(e);}finally{this.setData({uploading:false});}}});},
  async submit(){if(this.data.busy||this.data.uploading)return;const d=this.data;
    const timestamp=(date,time)=>new Date(date.replace(/-/g,'/')+' '+time+':00').getTime();
    const payload={title:d.title,category:d.categories[d.categoryIndex],audience:d.audiences[d.audienceIndex],reward_type:d.rewardIndex===0?'hours':'points',reward:Number(d.reward),capacity:Number(d.capacity),start_at:timestamp(d.startDate,d.startTime),end_at:timestamp(d.endDate,d.endTime),deadline:timestamp(d.deadlineDate,d.deadlineTime),location:d.location,attendance_mode:d.attendanceIndex===0?'both':'checkin',description:d.description,notes:d.notes,evidence_id:d.evidence_id || null};
    if(!d.title.trim()||!d.location.trim()||!d.description.trim())return api.notify(new Error('请填写活动名称、地点与介绍'));
    if(!await api.confirm('提交活动申请','提交后进入管理员审核，通过后学生即可报名。'))return;
    this.setData({busy:true});try{await api.request('/api/activities'+(d.id?'/'+d.id:''),d.id?'PUT':'POST',payload);wx.showModal({title:'提交成功',content:'活动已提交，等待管理员审核。',showCancel:false,confirmColor:'#245c46',success(){wx.navigateBack();}});}catch(e){api.notify(e);}finally{this.setData({busy:false});}}
});
