const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

if (process.env.CONTEXT === 'production') throw Error('Preview only');
const root = '_site/editors';
function write(file, data) {
  const dest = path.join(root, file);
  fs.mkdirSync(path.dirname(dest), {recursive:true});
  fs.writeFileSync(dest, typeof data === 'string' ? data : JSON.stringify(data));
}
const read = file => fs.readFileSync(file, 'utf8');
const config = yaml.load(read('src/admin/config.yml'));
const collections = config.collections.filter(c => ['daily','weekly'].includes(c.name));
write('sveltia/config.yml', yaml.dump({
  backend:{name:'test-repo'}, media_folder:config.media_folder,
  public_folder:config.public_folder, collections
}, {noRefs:true}));
write('sveltia/index.html', `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Worship Connected · Sveltia sandbox</title>
<link rel="cms-seed-url" href="../seed/manifest.json">
</head><body><script src="https://unpkg.com/@sveltia/cms/dist/sveltia-cms.js"></script></body></html>`);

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
    posts.push({date,slug,source,type:name,title:data.title||slug,description:data.description||'',weekly_post:data.weekly_post});
    write('entries/'+name+'/'+slug+'.json',{...data,body:raw.slice(match[0].length)});
  }
}
posts.sort((a,b)=>b.date.localeCompare(a.date));
const weeks = posts.filter(p=>p.type==='weekly').slice(0,3);
if (!weeks.length) throw Error('No weekly posts');
const files = posts.filter(p=>weeks.includes(p)||weeks.some(w=>w.slug===p.weekly_post)).map(p=>p.source);
for (const file of files) write('seed/'+file,read(file));
write('seed/manifest.json',{files});
write('index.json',{posts,tags:config.common_tags.options.map(t=>t.value)});
write('index.html',read('preview/index.html'));
write('editor.js',read('preview/editor.js'));
write('yaml.js',read('node_modules/js-yaml/dist/js-yaml.min.js'));
console.log('Editor preview',posts.length,'posts,',files.length,'Sveltia samples');
