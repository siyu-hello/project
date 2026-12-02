const pad=v=>String(v).padStart(2,'0');
function date(value,year=false){if(!value)return '—';const d=new Date(value);return (year?d.getFullYear()+'.':'')+pad(d.getMonth()+1)+'.'+pad(d.getDate())+' '+pad(d.getHours())+':'+pad(d.getMinutes());}
function shortDate(value){const d=new Date(value);return pad(d.getMonth()+1)+' / '+pad(d.getDate());}
const roleNames={student:'学生',publisher:'活动发布者',admin:'超级管理员',verifier:'核销员'};
const registrationNames={registered:'已报名',checked_in:'已签到',completed:'已完成',absent:'已缺席',cancelled:'已取消'};
const orderNames={pending:'待核销',redeemed:'已核销',expired:'已过期 · 积分已退',cancelled:'已取消 · 积分已退'};
function activity(a){
  const now=Date.now();const registered=a.registration && a.registration.status!=='cancelled';
  let phase='报名中',tone='';
  if(a.status==='pending'){phase='待审核';tone='amber';}
  else if(a.status==='rejected'){phase='已驳回';tone='red';}
  else if(now>=a.end_at){phase='已结束';tone='gray';}
  else if(now>=a.start_at){phase='进行中';tone='amber';}
  else if(now>=a.deadline){phase='报名截止';tone='gray';}
  else if(a.enrolled>=a.capacity){phase='名额已满';tone='gray';}
  return {...a,dateText:date(a.start_at),endText:date(a.end_at),deadlineText:date(a.deadline),dayText:shortDate(a.start_at),
    rewardText:a.reward_type==='hours'?(a.reward/60).toFixed(1).replace(/\.0$/,'')+' 志愿时长':a.reward+' 积分',
    rewardUnit:a.reward_type==='hours'?'小时':'积分',rewardNumber:a.reward_type==='hours'?(a.reward/60).toFixed(1).replace(/\.0$/,''):a.reward,
    phase,tone,registered,canRegister:phase==='报名中'&&!registered,
    progress:Math.min(100,Math.round(a.enrolled/a.capacity*100)),
    registrationName:a.registration?registrationNames[a.registration.status]:'',
    canCheckin:registered&&a.registration.status==='registered'&&now>=a.start_at-1800000&&now<a.end_at,
    canCheckout:registered&&a.registration.status==='checked_in'&&a.attendance_mode==='both'&&now>=a.end_at-900000&&now<a.end_at,
    canCancel:registered&&a.registration.status==='registered'&&now<a.deadline};
}
function order(o){return {...o,statusName:orderNames[o.status],createdText:date(o.created_at,true),expiryText:date(o.expires_at,true),redeemedText:date(o.redeemed_at,true),pending:o.status==='pending'};}
module.exports={date,shortDate,roleNames,registrationNames,orderNames,activity,order};
