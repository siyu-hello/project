const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../miniprogram/config.js'), 'utf8');
function loadConfig(platform) {
  const module = { exports: {} };
  const wx = platform === undefined ? undefined : { getSystemInfoSync: () => ({ platform }) };
  vm.runInNewContext(source, { module, wx });
  return module.exports;
}

test('开发者工具使用本机后端，真机使用最近配置的局域网地址', () => {
  const local = loadConfig('devtools');
  assert.equal(local.baseURL, 'http://127.0.0.1:3000');

  const simulatorDefault = loadConfig();
  assert.equal(simulatorDefault.baseURL, 'http://127.0.0.1:3000');

  const device = loadConfig('ios');
  assert.match(device.baseURL, /^http:\/\/\d{1,3}(?:\.\d{1,3}){3}:3000$/);
  assert.notEqual(device.baseURL, 'http://127.0.0.1:3000');
});
