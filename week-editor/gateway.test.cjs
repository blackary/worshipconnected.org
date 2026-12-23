const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path='src/posts/weekly/week.md';
const post={path,base:'previous',data:{title:'Week',tags:['Prayer'],type:'weekly',date:'2026-12-20',author:'Ed',description:'Test',body:'Example'}};
function setup({user=true,conflict=false,truncated=false}={}) {
  const calls=[];
  async function fetch(url,options) {
    assert.ok(url.startsWith('/.netlify/git/github/git/'));
    assert.equal(options.headers.Authorization,'Bearer fake');
    const {method,body}=options;
    calls.push({url,method,data:body&&JSON.parse(body)});
    const response={
      'GET refs/heads/editor-staging-31':{ref:'refs/heads/editor-staging-31',object:{sha:'old'}},
      'GET trees/old?recursive=1':{tree:[{path,sha:'previous',type:'blob'}],sha:'tree',truncated},
      'POST trees':{sha:'next'},'POST commits':{sha:'new'},
      'PATCH refs/heads/editor-staging-31':{object:{sha:'new'}}
    }[method+' '+url.split('/git/github/git/')[1]];
    assert.ok(response);
    return {ok:!(conflict&&method==='PATCH'),status:422,json:()=>response};
  }
  const ctx={location:{origin:'https://editor.test'},window:{netlifyIdentity:{currentUser:()=>user?{jwt:async()=>'fake'}:null}},fetch,jsyaml:{dump:front=>JSON.stringify({timestamp:typeof front.date?.toISOString==='function'})}};
  const gateway=vm.runInNewContext(fs.readFileSync(__dirname+'/gateway.js','utf8')+'\nGateway',ctx);
  return {gateway,calls};
}
test('one non-forced update for the whole week',async()=>{
  const {gateway,calls}=setup();
  const days=Array.from({length:7},(_,i)=>({path:'src/posts/daily/day-'+i+'.md',base:null,data:{...post.data,type:'daily',weekly_post:'week'}}));
  assert.equal(await gateway.publish([post,...days]),'new');
  assert.equal(calls.length,5);
  assert.equal(calls[2].data.tree.length,8);
  assert.deepEqual(calls[3].data.parents,['old']);
  assert.deepEqual(calls[4].data,{sha:'new',force:false});
});
test('reject stale edits, filename collisions, missing parents and unsafe paths before writing',async()=>{
  for(const bad of [{base:'old'},{base:null},{path:'../settings.yml'},{path:'src/posts/daily/day.md',base:null,data:{...post.data,type:'daily',weekly_post:'missing'}}]){
    const {gateway,calls}=setup();
    await assert.rejects(gateway.publish([{...post,...bad}]));
    assert.ok(calls.every(c=>c.method==='GET'));
  }
});
test('no authenticated user, incomplete tree, or concurrent ref change fails closed',async()=>{
  for(const opts of [{user:false},{truncated:true},{conflict:true}]) {
    const {gateway,calls}=setup(opts);
    await assert.rejects(gateway.publish([post]));
    assert.equal(calls.length,opts.conflict?5:opts.truncated?2:0);
  }
});

test('restore the YAML timestamp type without modifying the browser draft',()=>{
  const {gateway}=setup();
  const data={...post.data,date:'2026-12-29T08:00:00.000Z'};
  assert.match(gateway.serialize(data),/"timestamp":true/);
  assert.equal(typeof data.date,'string');
});
