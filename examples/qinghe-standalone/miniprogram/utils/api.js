const { baseURL } = require('../config');
function token() { return wx.getStorageSync('token') || ''; }
function connectionError() {
  const local = /127\.0\.0\.1|localhost/.test(baseURL);
  const hint = local
    ? '请双击项目目录中的 start-service.bat，服务启动后点重新连接。'
    : '请确认电脑和手机处于同一 Wi-Fi，并用 start-lan.bat 启动服务。';
  return new Error(`无法连接后端（${baseURL}）。${hint}`);
}
function request(path, method = 'GET', data) {
  return new Promise((resolve,reject)=>wx.request({
    url:baseURL+path,method,data,timeout:12000,
    header:{'Content-Type':'application/json','Authorization':'Bearer '+token()},
    success(res) {
      if(res.statusCode>=200 && res.statusCode<300) resolve(res.data);
      else {
        if(res.statusCode===401) {wx.removeStorageSync('token');wx.removeStorageSync('user');getApp().globalData.user=null;}
        reject(new Error((res.data && res.data.message) || '请求失败，请重试'));
      }
    },
    fail(){reject(connectionError());}
  }));
}
function notify(error) { wx.showToast({title:error.message || String(error),icon:'none',duration:3000}); }
function confirm(title,content) { return new Promise(resolve=>wx.showModal({title,content,confirmColor:'#245c46',success:r=>resolve(r.confirm),fail:()=>resolve(false)})); }
function user() { return getApp().globalData.user || wx.getStorageSync('user') || null; }
function guard(page,index) {
  if(index!==undefined && page.getTabBar && page.getTabBar()) page.getTabBar().setData({selected:index});
  if(!token()) {wx.navigateTo({url:'/pages/login/index'});return false;}
  return true;
}
function saveUser(value) {getApp().globalData.user=value;wx.setStorageSync('user',value);}
function upload(filePath) {
  return new Promise((resolve,reject)=>wx.uploadFile({url:baseURL+'/api/files',filePath,name:'file',header:{Authorization:'Bearer '+token()},
    success(res){try{const data=JSON.parse(res.data);if(res.statusCode===200)resolve(data);else reject(new Error(data.message));}catch{reject(new Error('上传失败'));}},
    fail(){reject(connectionError());}
  }));
}
function download(path) {
  return new Promise((resolve,reject)=>wx.downloadFile({url:baseURL+path,header:{Authorization:'Bearer '+token()},
    success(res){res.statusCode===200?resolve(res.tempFilePath):reject(new Error('文件下载失败或无访问权限'));},
    fail(){reject(connectionError());}
  }));
}
module.exports={request,notify,confirm,user,guard,saveUser,upload,download,baseURL};
