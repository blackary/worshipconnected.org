const connection=document.createElement('p');
connection.setAttribute('role','status');
connection.style.margin='8px 0';
el('sync').parentElement.after(connection);
function access(ready,message) {
  connection.textContent=message;
  for(const id of ['commit','batch']) el(id).disabled=!ready;
}
if(Gateway.branch==='master') document.querySelector('header a').hidden=false;
else {
  document.querySelector('header a').remove();
  el('notice').textContent='Preview only. Commits go to the public test branch.';
  el('commit').textContent='Commit test post';
  el('batch').textContent='Commit test week';
}
access(false,'Sign in to publish. Local drafts work without signing in.');
async function refreshBranch() {
  if(!originals || !selected || !identity?.currentUser()) return;
  if(dirty&&!save()) return;
  const status=el('status');
  const id=key(selected);
  const request=++pending;
  el('form').hidden=true;
  el('workspace').inert=true;
  try {
    access(false,'Signed in. Checking Git Gateway…');
    status.textContent='Checking test branch…';
    const {files,head}=await Gateway.snapshot();
    const next=originals.filter(p=>files.get(p.source)===p.base);
    const known=new Set(next.map(p=>p.source));
    for(const [source,base] of files) {
      if(!Gateway.validPath.test(source)||known.has(source)) continue;
      const data=await Gateway.read(base);
      const meta={...Gateway.check(source),source,base,title:data.title,description:data.description,
        date:new Date(data.date).toISOString().slice(0,10),weekly_post:data.weekly_post};
      next.push(meta);
      cache.set(base,data);
    }
    if(request!==pending) return;
    originals=next.sort((a,b)=>b.date.localeCompare(a.date));
    const target=all().find(p=>key(p)===id)||at(week,'weekly')||make(week,'weekly');
    await openPost(target);
    access(true,'Connected to '+Gateway.branch+' · '+head.slice(0,8)+' · '+next.length+' posts');
    if(drafts[id] && (files.get('src/posts/'+id+'.md')??null)!==(drafts[id].meta.base??null))
      status.textContent='Stale draft. Download it before resetting to the current version.';
  } catch(error) {access(false,"Could not refresh posts. "+error.message);status.textContent=error.message;el('form').hidden=!entry;}
  finally {el('workspace').inert=false;}
}
async function commitDrafts(wholeWeek) {
  if(!save()) return;
  const chosen=wholeWeek?Object.values(drafts).filter(d=>sunday(d.meta.date)===week):[drafts[key(selected)]];
  const changes=chosen.map(({meta,data})=>({path:'src/posts/'+key(meta)+'.md',base:meta.base??null,data}));
  const prompt=Gateway.branch==='master'?'Publish these posts to worshipconnected.org now?':'Commit to the public test branch?';
  if(!confirm(prompt+'\n\n'+changes.map(c=>c.path).join('\n'))) return;
  el('workspace').inert=true;
  el('status').textContent='Committing…';
  try {
    const sha=await Gateway.publish(changes);
    const next={...drafts};
    for (const {meta} of chosen) delete next[key(meta)];
    if(!persist(next)) {el('status').textContent='Committed, but local drafts could not be cleared. Reload before continuing.';return;}
    await refreshBranch();
    el('receipt').textContent='Committed '+changes.length+' file(s) to '+Gateway.branch+' · '+sha.slice(0,8);
  } catch(error){el('status').textContent=error.message;}
  finally {el('workspace').inert=false;}
}
el('sync').onclick=refreshBranch;
el('commit').onclick=()=>commitDrafts(false);
el('batch').onclick=()=>commitDrafts(true);
window.addEventListener('signed-in',refreshBranch);
identity?.on('init',user=>{if(user&&originals&&selected) refreshBranch();});
