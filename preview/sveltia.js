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
      if(confirm('Saved locally. Review this post for a public commit to the test branch?')) location.assign('../review/');
    } catch(error) {alert('Local copy saved only. '+error.message);}
  }
});
