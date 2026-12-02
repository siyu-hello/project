const fs=require('node:fs');const path=require('node:path');const vm=require('node:vm');const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()&&!['node_modules','data','uploads','.git','.cache'].includes(e.name)?walk(path.join(dir,e.name)):e.isFile()?[path.join(dir,e.name)]:[]);}
const files=walk(root),errors=[];let jsCount=0,jsonCount=0,wxmlCount=0;
function check(label,fn){try{fn();}catch(e){errors.push(label+': '+e.message);}}
for(const file of files){const relative=path.relative(root,file),source=fs.readFileSync(file,'utf8');
  if(file.endsWith('.js'))check(relative,()=>{new vm.Script(source,{filename:relative});jsCount++;});
  if(file.endsWith('.json'))check(relative,()=>{JSON.parse(source);jsonCount++;});
  if(file.endsWith('.wxss'))check(relative,()=>{assert.equal((source.match(/{/g)||[]).length,(source.match(/}/g)||[]).length,'样式括号未闭合');assert.ok(!/@import/.test(source),'请检查样式导入');});
  if(file.endsWith('.wxml'))check(relative,()=>{
    const allowed=new Set(['view','text','block','button','input','textarea','scroll-view','picker','switch','image','navigator','icon','loading','progress','form','label','radio','checkbox']);
    const markup=source.replace(/{{[\s\S]*?}}/g,'EXPRESSION');
    const stack=[];for(const m of markup.matchAll(/<\/?([\w-]+)\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)){const tag=m[1];assert.ok(allowed.has(tag),'非小程序标签 '+tag);if(m[0].startsWith('</'))assert.equal(stack.pop(),tag,'标签未配对');else if(!m[0].endsWith('/>'))stack.push(tag);}
    assert.equal(stack.length,0,'标签未闭合：'+stack.join(','));
    const controller=file.replace('.wxml','.js');let definition;
    vm.runInNewContext(fs.readFileSync(controller,'utf8'),{require:()=>({}),Page:d=>{definition=d;},Component:d=>{definition=d.methods;},console},{filename:controller});
    for(const binding of source.matchAll(/\b(?:bind|catch)(?::)?(?:tap|input|change|confirm|submit)="([\w]+)"/g))assert.equal(typeof definition[binding[1]],'function','缺少事件处理 '+binding[1]);
    for(const expr of source.matchAll(/{{([\s\S]*?)}}/g)){const decoded=expr[1].replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>');new vm.Script('('+decoded+')');}
    wxmlCount++;
  });
}
check('小程序配置',()=>{const config=JSON.parse(fs.readFileSync(path.join(root,'project.config.json'),'utf8'));const app=JSON.parse(fs.readFileSync(path.join(root,config.miniprogramRoot,'app.json'),'utf8'));const routes=new Set(app.pages);assert.equal(app.tabBar.list.length,4);for(const page of app.pages)for(const ext of ['js','json','wxml','wxss'])assert.ok(fs.existsSync(path.join(root,config.miniprogramRoot,page+'.'+ext)),'缺少 '+page+'.'+ext);for(const tab of app.tabBar.list)assert.ok(routes.has(tab.pagePath));for(const file of files.filter(f=>f.endsWith('.js')&&f.includes('miniprogram')))for(const m of fs.readFileSync(file,'utf8').matchAll(/['"]\/pages\/([\w/-]+)(?:\?[^'"\n]*)?['"]/g))assert.ok(routes.has('pages/'+m[1]),'未注册的页面 '+m[1]);});
if(errors.length){errors.forEach(e=>console.error(e));process.exit(1);}
console.log(`检查通过：${jsCount} 个 JavaScript、${jsonCount} 个 JSON、${wxmlCount} 个 WXML；页面配置、模板表达式与事件绑定均有效。`);
