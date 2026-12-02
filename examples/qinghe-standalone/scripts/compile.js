// Optional verification using the wcc/wcsc binaries shipped in miniprogram-compiler.
// The application itself does not depend on this package.
const fs=require('node:fs');const path=require('node:path');const {spawnSync}=require('node:child_process');const vm=require('node:vm');
const root=path.resolve(__dirname,'..'),source=path.join(root,'miniprogram');
const packageRoot=path.join(root,'.cache/compiler/node_modules/miniprogram-compiler');
if(!fs.existsSync(packageRoot)){console.error('可选编译器未安装。可执行 npm install --prefix .cache/compiler --no-save --ignore-scripts miniprogram-compiler@0.2.3');process.exit(1);}
const platform=process.platform==='win32'?'windows':process.platform==='darwin'?'mac':'linux';
function walk(dir,ext){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name),ext):e.name.endsWith(ext)?[path.relative(source,path.join(dir,e.name)).replace(/\\/g,'/')]:[]);}
function run(name,args){const exe=path.join(packageRoot,'bin',platform,name+(platform==='windows'?'.exe':''));const r=spawnSync(exe,args,{cwd:source,encoding:'utf8',maxBuffer:8*1024*1024,windowsHide:true});if(r.error)throw r.error;if(r.status!==0)throw Error(name+': '+r.stderr);if(r.stderr)console.log(r.stderr);return r.stdout;}
const wxmlFiles=walk(source,'.wxml'),wxssFiles=walk(source,'.wxss');
const wxml=run('wcc',['-d','-cc','0',...wxmlFiles,'-gn','$gwx']);new vm.Script(wxml);
const components=wxssFiles.filter(f=>f.startsWith('custom-tab-bar/'));
const wxss=run('wcsc',['-db','-pc',String(components.length),...components,...wxssFiles.filter(f=>f!=='app.wxss'&&!components.includes(f)),'app.wxss']);
const output=path.join(root,'.cache/compiled');fs.mkdirSync(output,{recursive:true});fs.writeFileSync(path.join(output,'wxml.js'),wxml);fs.writeFileSync(path.join(output,'wxss.txt'),wxss);
console.log(`wcc / wcsc 编译成功：${wxmlFiles.length} 个 WXML，${wxssFiles.length} 个 WXSS。`);
