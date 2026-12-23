'use strict';
const el = id => document.getElementById(id);
const storageKey = 'worship-week-staging-31-v2';
const fields = ['title','description','author','weekly_post','body'];
const dayName = date => format(date,{weekday:'long'});
const format = (date, opts) => new Date(date).toLocaleDateString('en-US',{timeZone:'UTC',...opts});
const add = (date,n) => new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
const sunday = d => add(d,-new Date(d).getUTCDay());
const key = p => p.type+'/'+p.slug;
let originals, drafts={}, week, selected, entry, pending=0, dirty=false;
const cache = new Map();
const all = () => [...originals.filter(p=>!drafts[key(p)]),...Object.values(drafts).map(d=>d.meta)];
const at = (date,type) => all().find(p=>p.date===date && p.type===type);
function make(date,type) {
  const end=add(date,6);
  const stamp=d=>format(d,{month:'short',day:'numeric'});
  const title=type==='weekly' ? stamp(date)+'–'+stamp(end)+' '+end.slice(0,4)
    : (dayName(date)==='Sunday'?"Lord’s Day":dayName(date).slice(0,3))+' '+stamp(date);
  const slug=title.toLowerCase().replace(/’/g,'').replace(/[^a-z0-9]+/g,'-')+(type==='daily'?'-'+date.slice(0,4):'');
  return {date,type,title,slug,description:''};
}
function blank(p) {
  const data={title:p.title,description:'',author:'Ed Blackwood',date:p.date+'T08:00:00.000Z',type:p.type,tags:[],body:''};
  if(p.type==='daily') data.weekly_post=at(sunday(p.date),'weekly')?.slug||'';
  return data;
}
function button(parent,p,label,sub) {
  const b=document.createElement('button');
  b.textContent=label;
  const detail=document.createElement('small');
  detail.textContent=sub;
  b.append(detail);
  if(key(selected)===key(p)) b.className='active';
  b.onclick=()=>openPost(p);
  parent.append(b);
}
function search() {
  const q=el('find').value.toLowerCase().trim();
  const results=el('results');
  results.replaceChildren();
  if(!q) return;
  const matches=all().filter(p=>[p.title,p.description,p.date,p.slug].join(' ').toLowerCase().includes(q)).sort((a,b)=>b.date.localeCompare(a.date));
  for(const p of matches.slice(0,40)) button(results,p,p.title,p.date+' · '+p.description);
  if(!matches.length) results.textContent='No matching posts';
  if(matches.length>40) results.append('Showing 40 of '+matches.length+' matches. Refine your search.');
}
function render() {
  el('week').textContent=format(week,{month:'long',day:'numeric'})+' – '+format(add(week,6),{month:'short',day:'numeric',year:'numeric'});
  el('jump').value=selected.date;
  const nav=el('days');
  nav.replaceChildren();
  for(let i=-1;i<7;i++) {
    const date=add(week,Math.max(0,i)), type=i<0?'weekly':'daily';
    const p=at(date,type);
    button(nav,p||make(date,type),i<0?'Weekly overview':format(date,{weekday:'short',month:'short',day:'numeric'}),
      p?(drafts[key(p)]?'Draft · ':'')+(p.description||p.title):'＋ Create post');
  }
  search();
}
function editMode() {
  el('reading').hidden=true;
  el('body').hidden=false;
  el('toggle').textContent='Preview Markdown';
}
async function openPost(p) {
  if(dirty && !save()) {el('jump').value=selected.date;return;}
  const request=++pending;
  selected=p;
  week=sunday(p.date);
  entry=null;
  el('form').hidden=true;
  el('day').textContent=p.type==='weekly'?'Weekly overview':dayName(p.date);
  el('status').textContent='Loading…';
  render();
  try {
    const id=key(p);
    let data=drafts[id]?.data||cache.get(p.base);
    if(!data && p.source) {
      const res=await fetch('../entries/'+p.type+'/'+encodeURIComponent(p.slug)+'.json');
      if(!res.ok) throw Error('Could not load this post. Select it again to retry.');
      data=await res.json();
      cache.set(p.base,data);
    }
    if(request!==pending) return;
    entry=data||blank(p);
    const select=el('weekly_post');
    select.replaceChildren(new Option('Choose a week',''));
    el('relation').hidden=p.type==='weekly';
    const weeks=all().filter(item=>item.type==='weekly').sort((a,b)=>b.date.localeCompare(a.date));
    for(const w of weeks) select.add(new Option(w.title,w.slug));
    if(entry.weekly_post&&!weeks.some(w=>w.slug===entry.weekly_post)) select.add(new Option(entry.weekly_post,entry.weekly_post));
    for(const field of fields) el(field).value=entry[field]??'';
    el('tags').value=[entry.tags||[]].flat().join(', ');
    editMode();
    el('form').hidden=false;
    el('status').textContent=drafts[id]?'Local draft':p.source?'Original post':'New post';
  } catch(error) {if(request===pending) el('status').textContent=error.message;}
}
function collect() {
  const data={...entry};
  for(const field of fields) if(field!=='weekly_post'||selected.type==='daily') data[field]=el(field).value;
  data.tags=el('tags').value.split(',').map(t=>t.trim()).filter(Boolean);
  return data;
}
function persist(next) {
  try {
    localStorage.setItem(storageKey,JSON.stringify(next));
    drafts=next;
    return true;
  } catch {el('status').textContent='Storage unavailable. Download your changes before leaving.';return false;}
}
function save() {
  if(!entry) return false;
  const data=collect();
  const meta={...selected,title:data.title,description:data.description,weekly_post:data.weekly_post};
  if(!persist({...drafts,[key(meta)]:{meta,data}})) return false;
  dirty=false;
  selected=meta;
  render();
  el('status').textContent='Saved in this browser';
  return true;
}
function go(date,type='weekly') {openPost(at(date,type)||make(date,type));}
el('prev').onclick=()=>go(add(week,-7));
el('next').onclick=()=>go(add(week,7));
el('jump').onchange=e=>{if(e.target.value) go(e.target.value,'daily');};
el('find').oninput=search;
el('prepare').onclick=()=>{
  if(dirty&&!save()) return;
  const start=add(week,7), next={...drafts};
  const overview=at(start,'weekly')||make(start,'weekly');
  for(let i=-1;i<7;i++) {
    const date=add(start,Math.max(0,i)),type=i<0?'weekly':'daily';
    if(at(date,type)) continue;
    const meta=i<0?overview:make(date,type);
    if(all().some(p=>key(p)===key(meta))) {el('status').textContent='Filename already in use. Choose another week.';return;}
    const data=blank(meta);
    if(i>=0) meta.weekly_post=data.weekly_post=overview.slug;
    next[key(meta)]={meta,data};
  }
  if(persist(next)) go(start);
};
el('form').oninput=()=>{dirty=true;el('status').textContent='Unsaved changes';};
el('form').onsubmit=e=>{e.preventDefault();save();};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=true;}});
el('toggle').onclick=()=>{
  if(!el('reading').hidden) return editMode();
  if(!window.markdownit||!window.DOMPurify?.isSupported){el('status').textContent='Markdown preview unavailable. Try reloading.';return;}
  const markdown=window.markdownit({html:true});
  const fragment=DOMPurify.sanitize(markdown.render(el('body').value),{
    RETURN_DOM_FRAGMENT:true,
    ALLOWED_TAGS:'p br div span small i em b strong s del sub sup h1 h2 h3 h4 h5 h6 blockquote code pre hr ol ul li a img'.split(' '),
    ALLOWED_ATTR:['href','src','alt','title','width','height','start'],
    ALLOW_DATA_ATTR:false, ALLOW_ARIA_ATTR:false
  });
  for(const img of fragment.querySelectorAll('img')){
    const src=img.getAttribute('src')||'';
    if(!/^\/static\/img\/[\w.%/-]+$/i.test(src)||!new URL(src,location.href).pathname.startsWith('/static/img/')){
      img.replaceWith(document.createTextNode(img.alt||''));
    }
  }
  for(const a of fragment.querySelectorAll('a')){
    if(!a.textContent.trim()&&!a.querySelector('img')) {a.remove();continue;}
    a.target='_blank';
    a.rel='noopener noreferrer';
  }
  el('reading').replaceChildren(fragment);
  el('reading').hidden=false;
  el('body').hidden=true;
  el('toggle').textContent='Edit Markdown';
};
el('reset').onclick=()=>{
  if(!confirm('Discard this post’s local edits?')) return;
  const next={...drafts};
  delete next[key(selected)];
  if(!persist(next)) return;
  dirty=false;
  openPost(originals.find(p=>key(p)===key(selected))||make(selected.date,selected.type));
};
el('download').onclick=()=>{
  const {body,...front}=collect();
  const file=new Blob(['---\n',jsyaml.dump(front,{lineWidth:-1}),'---\n',body],{type:'text/markdown'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(file);
  a.download=selected.slug+'.md';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
async function init() {
  const response=await fetch('../index.json');
  if(!response.ok) throw Error('Could not load the post index');
  const {posts,tags}=await response.json();
  originals=posts;
  try {drafts=JSON.parse(localStorage.getItem(storageKey)||'{}');} catch {}
  for(const tag of tags) el('options').append(new Option(tag,tag));
  await openPost(posts.find(p=>p.type==='weekly'));
  if(window.netlifyIdentity?.currentUser()) await refreshBranch();
}
init().catch(error=>{el('week').textContent=error.message;});
