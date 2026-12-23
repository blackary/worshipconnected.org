// Only this preview branch is writable by these clients. Never infer it from a URL.
const Gateway = (() => {
  const branch = 'editor-staging-31';
  const validPath = /^src\/posts\/(daily|weekly)\/([a-zA-Z0-9][a-zA-Z0-9._-]*)\.md$/;
  function check(path) {
    const match = validPath.exec(path);
    if (!match) throw Error('Unsupported post path.');
    return {type:match[1],slug:match[2]};
  }
  async function api(path, method='GET', body) {
    const user = window.netlifyIdentity?.currentUser();
    if (!user) throw Error('Sign in with Netlify Identity to continue.');
    const token = await user.jwt();
    const res = await fetch('/.netlify/git/github/git/'+path, {
      method, cache:'no-store', redirect:'error',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
      body:body && JSON.stringify(body)
    });
    if (!res.ok) {
      if ([409,422].includes(res.status)) throw Error('Commit refused. Refresh and compare your draft with the latest version.');
      throw Error('Git Gateway returned '+res.status+'. Check your sign-in and editor access.');
    }
    return res.json();
  }
  async function snapshot() {
    const ref=await api('refs/heads/'+branch);
    if (ref.ref!=='refs/heads/'+branch) throw Error('Unexpected Git branch.');
    const head=ref.object.sha;
    const tree=await api('trees/'+head+'?recursive=1');
    if(tree.truncated) throw Error('Incomplete repository listing. Cannot verify changes.');
    return {head,tree:tree.sha,files:new Map(tree.tree.filter(f=>f.type==='blob').map(f=>[f.path,f.sha]))};
  }
  async function read(sha) {
    if(!/^[0-9a-f]{40}$/.test(sha)) throw Error('Invalid revision.');
    const blob=await api('blobs/'+sha);
    if(blob.sha!==sha || blob.encoding!=='base64') throw Error('Unexpected file version.');
    const raw=new TextDecoder().decode(Uint8Array.from(atob(blob.content),c=>c.charCodeAt(0)));
    const m=raw.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/);
    if(!m) throw Error('Cannot parse Markdown header.');
    return {...jsyaml.load(m[1]),body:raw.slice(m[0].length)};
  }
  function serialize(data) {
    const {body,...front}=data;
    // Browser JSON serializes dates to strings. Restore a YAML timestamp for Eleventy.
    if(typeof front.date==='string' && /^\d{4}-\d{2}-\d{2}T/.test(front.date) && Number.isFinite(Date.parse(front.date))) {
      front.date=new Date(front.date);
    }
    return '---\n'+jsyaml.dump(front,{lineWidth:-1})+'---\n'+body;
  }
  async function publish(changes) {
    if(!changes.length || changes.length>8) throw Error('Choose one post or a single week.');
    const paths=new Set(changes.map(c=>c.path));
    if(paths.size!==changes.length) throw Error('Duplicate file in selection.');
    const current=await snapshot();
    const tree=changes.map(({path,base,data})=>{
      const {type}=check(path);
      if((current.files.get(path)??null)!==base) throw Error(path+' changed since this draft was opened. Compare it with the latest version before saving.');
      if(type!==data.type||!data.title?.trim()||!data.author?.trim()||!data.description?.trim()||
        !data.body?.trim()||!Array.isArray(data.tags)||!data.tags.length||!Number.isFinite(Date.parse(data.date)))
        throw Error('Complete the title, description, date, author, tags and content for '+path);
      if(type==='daily') {
        const parent='src/posts/weekly/'+data.weekly_post+'.md';
        check(parent);
        if(!paths.has(parent)&&!current.files.has(parent)) throw Error('Save the related weekly overview first.');
      }
      return {path,mode:'100644',type:'blob',content:serialize(data)};
    });
    const next=await api('trees','POST',{base_tree:current.tree,tree});
    if(next.sha===current.tree) throw Error('No changes to commit.');
    const commit=await api('commits','POST',{tree:next.sha,parents:[current.head],
      message:'Update '+(changes.length===1?changes[0].path:changes.length+' worship posts')});
    await api('refs/heads/'+branch,'PATCH',{sha:commit.sha,force:false});
    return commit.sha;
  }
  return {branch,snapshot,read,publish,serialize,check,validPath};
})();
