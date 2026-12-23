const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const yaml=require('js-yaml');
const root=path.resolve('_site/admin-week');
if(fs.existsSync(root)) throw Error('Existing admin-week route');
function write(file,data) {
  const dest=path.resolve(root,file);
  if(!dest.startsWith(root+path.sep)) throw Error('Unexpected editor path');
  fs.mkdirSync(path.dirname(dest),{recursive:true});
  fs.writeFileSync(dest,typeof data==='string'?data:JSON.stringify(data));
}
const read=file=>fs.readFileSync(file,'utf8');
const config=yaml.load(read('src/admin/config.yml'));
const collections=['weekly','daily'].map(name=>({name,folder:'src/posts/'+name}));
const posts = [];
for (const {folder,name} of collections) {
  for (const file of fs.readdirSync(folder).filter(f => f.endsWith('.md'))) {
    const source = folder + '/' + file;
    const raw = read(source);
    const match = raw.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
    if (!match) continue;
    const data = yaml.load(match[1]);
    if (!data?.date || !Number.isFinite(Date.parse(data.date))) continue;
    const date = new Date(data.date).toISOString().slice(0,10);
    const slug = file.slice(0,-3);
    const base=crypto.createHash('sha1').update('blob '+Buffer.byteLength(raw)+'\0').update(raw).digest('hex');
    posts.push({date,slug,source,base,type:name,title:data.title||slug,description:data.description||'',weekly_post:data.weekly_post});
    write('entries/'+name+'/'+base+'.json',{...data,body:raw.slice(match[0].length)});
  }
}
posts.sort((a,b)=>b.date.localeCompare(a.date));

write('index.json',{posts,tags:config.common_tags.options.map(t=>t.value)});
write('index.html',read('week-editor/index.tmpl'));
for(const file of ['editor.js','sync.js','login.js','gateway.js']) write(file,read('week-editor/'+file));
write('yaml.js',read('node_modules/js-yaml/dist/js-yaml.min.js'));
write('purify.min.js',read('week-editor/node_modules/dompurify/dist/purify.min.js'));
write('markdown-it.min.js',read('week-editor/node_modules/markdown-it/dist/markdown-it.min.js'));
console.log('Week editor:',posts.length,'posts');
