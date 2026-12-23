const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

if (process.env.CONTEXT !== 'deploy-preview' || process.env.REVIEW_ID !== '31') process.exit(0);
const crypto = require('crypto');
const branch = 'editor-staging-31';
const root = '_site/editors';
function write(file, data) {
  const dest = path.join(root, file);
  fs.mkdirSync(path.dirname(dest), {recursive:true});
  fs.writeFileSync(dest, typeof data === 'string' ? data : JSON.stringify(data));
}
const read = file => fs.readFileSync(file, 'utf8');
const config = yaml.load(read('src/admin/config.yml'));
const collections = config.collections.filter(c => ['daily','weekly'].includes(c.name));
// Clone the original interface with its own local config. No production login redirect.
const classic={...config,backend:{name:'git-gateway',branch},local_backend:false};
const classicHtml=read('src/admin/index.html').replace('<body>', '<body><p>Test branch only · editor-staging-31</p>');
write('classic/index.html',classicHtml);
write('classic/config.yml',yaml.dump(classic));
write('../admin/config.yml',yaml.dump(classic));
for (const file of ['classic/config.yml','../admin/config.yml']) {
  if (yaml.load(read(path.join(root,file))).backend.branch!==branch) throw Error('Wrong editor branch');
}
for (const c of collections) {
  c.delete=false;
  c.fields.push({name:'staging_revision',label:'Original revision',widget:'hidden',required:false,default:''});
}
write('sveltia/config.yml', yaml.dump({
  backend:{name:'test-repo'}, media_folder:config.media_folder,
  public_folder:config.public_folder, collections
}, {noRefs:true}));
write('sveltia/index.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Worship Connected · Sveltia sandbox</title>
<link rel="cms-seed-url" href="../seed/manifest.json">
</head><body><script src="https://unpkg.com/@sveltia/cms/dist/sveltia-cms.js"></script><script src="sveltia.js"></script></body></html>`);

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
    write('entries/'+name+'/'+slug+'.json',{...data,body:raw.slice(match[0].length)});
  }
}
posts.sort((a,b)=>b.date.localeCompare(a.date));
const weeks = posts.filter(p=>p.type==='weekly').slice(0,3);
if (!weeks.length) throw Error('No weekly posts');
const files = posts.filter(p=>weeks.includes(p)||weeks.some(w=>w.slug===p.weekly_post)).map(p=>p.source);
for (const file of files) {
  const post=posts.find(p=>p.source===file);
  write('seed/'+file,read(file).replace(/^\uFEFF?---[ \t]*\r?\n/,'---\nstaging_revision: '+post.base+'\n'));
}
write('seed/manifest.json',{files});
write('index.json',{posts,tags:config.common_tags.options.map(t=>t.value)});
write('index.html',read('preview/chooser.html'));
write('week/index.html',read('preview/index.html'));
write('week/editor.js',read('preview/editor.js'));
write('week/sync.js',read('preview/sync.js'));
write('review/index.html',read('preview/review.html'));
write('sveltia/sveltia.js',read('preview/sveltia.js'));
for(const file of ['login.js','gateway.js']) write(file,read('preview/'+file));
write('yaml.js',read('node_modules/js-yaml/dist/js-yaml.min.js'));
console.log('Editor preview',posts.length,'posts,',files.length,'Sveltia samples');

for(const [src,dest] of [['dompurify/dist/purify.min.js','purify.min.js'],['markdown-it/dist/markdown-it.min.js','markdown-it.min.js']]){
  write('week/'+dest,read('preview/node_modules/'+src));
}
