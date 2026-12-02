// 微信开发者工具模拟器使用本机地址；start-lan.bat 会更新真机调试的局域网地址。
const lanBaseURL = 'http://10.194.26.208:3000';
let platform = 'devtools';
try {
  if (typeof wx !== 'undefined' && wx.getSystemInfoSync) {
    platform = wx.getSystemInfoSync().platform || 'devtools';
  }
} catch (_) {}

module.exports = {
  baseURL: platform === 'devtools' ? 'http://127.0.0.1:3000' : lanBaseURL
};