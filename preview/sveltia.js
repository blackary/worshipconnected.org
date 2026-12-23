// A test-repo save is local. Only an explicit second action can commit it.
CMS.registerEventListener({
  name:'postSave',
  handler:({entry})=>{
    const {path,data,collection,mediaFiles}=entry.toJS();
    try {
      if(mediaFiles?.length) throw Error('Asset uploads are not supported in staging.');
      if(!['daily','weekly'].includes(collection)||!path?.startsWith('src/posts/'+collection+'/')) throw Error('Unsupported collection.');
      const {staging_revision, ...post}=data;
      const change={path,base:staging_revision||null,data:{...post,type:collection}};
      sessionStorage.setItem('sveltia-review',JSON.stringify(change));
      const dialog=document.createElement('dialog');
      dialog.style.cssText='max-width:min(380px,86vw);padding:24px;border:1px solid #aac1bb;border-radius:12px;color:#173f37;background:white;font:16px/1.55 system-ui';
      const note=document.createElement('p');
      note.textContent='Saved locally. Review '+path+' before committing to the public test branch.';
      const link=document.createElement('button');
      link.onclick=()=>location.assign('../review/');
      link.textContent='Review draft →';
      link.style.cssText='cursor:pointer;display:inline-block;color:white;background:#205747;padding:10px;border-radius:6px';
      const cancel=document.createElement('button');
      cancel.textContent='Keep local';
      cancel.style.cssText='padding:10px;margin-left:12px;cursor:pointer';
      cancel.onclick=()=>dialog.close();
      dialog.onclose=()=>dialog.remove();
      dialog.append(note,link,cancel);
      document.body.append(dialog);
      dialog.showModal();
    } catch(error) {alert('Local copy saved only. '+error.message);}
  }
});
