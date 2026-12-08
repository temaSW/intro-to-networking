import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const source=fs.readFileSync(new URL('../course/interactives/ip-route-story-model.js',import.meta.url),'utf8');
const {variantSettings,sceneSettings,checkChange,contains,parseNetwork}=await import('data:text/javascript,'+encodeURIComponent(source));
const bNetworks=['192.168.20.0/24','192.168.24.64/26','192.168.28.128/25','192.168.32.128/26','192.168.36.0/24','192.168.40.0/25','192.168.44.192/26','192.168.48.0/24'];
const cNetworks=['192.168.30.0/24','192.168.34.64/26','192.168.38.0/25','192.168.42.64/27','192.168.46.64/26','192.168.50.0/24','192.168.54.0/25','192.168.58.64/27'];
for(let v=1;v<=8;v++){
  test(`Story variant ${v}: independent route keys, complete changes, both directions`,()=>{
    const k=v-1,s=variantSettings(v);
    assert.equal(s.bNetwork,bNetworks[k]);assert.equal(s.cNetwork,cNetworks[k]);
    for(let stage=1;stage<=3;stage++){
      const expected={network:stage===2?cNetworks[k]:bNetworks[k],next:stage===3?`10.${k}.1.2`:`10.${k}.0.2`};
      const r=checkChange(stage,expected,v);assert.equal(r.complete,true);assert.equal(r.ok,true);
      assert.deepEqual(r.forward,stage===3?['A','R1','R3','R2','B']:['A','R1','R2',stage===2?'C':'B']);
      assert.deepEqual(r.reverse,[stage===2?'C':'B','R2','R1','A']);
      assert.equal(checkChange(stage,{network:expected.network,next:''},v).complete,false);
      for(const next of [s.b,s.bGateway,s.r1to2,'bad',`10.${k}.0.3`]){
        const wrong=checkChange(stage,{...expected,next},v);assert.equal(wrong.complete,true);assert.equal(wrong.ok,false);assert.equal('forward' in wrong,false);
      }
      if(stage<3){assert.equal(checkChange(stage,{next:expected.next},v).complete,false);assert.equal(checkChange(stage,{...expected,network:'0.0.0.0/0'},v).ok,false);assert.equal(checkChange(stage,{...expected,network:expected.network.replace('/','/x')},v).ok,false);}
    }
    assert.equal(checkChange(3,{next:s.r2to1},v).ok,false,'old path must not satisfy new path goal');
    assert.equal(checkChange(3,{next:s.r3to1},v).ok,true,'network is fixed in the changed row');
  });
  test(`Story variant ${v}: consistent networks, gateways and stage independence`,()=>{
    const s=variantSettings(v);assert.ok(contains(s.aNetwork,s.a));assert.ok(contains(s.aNetwork,s.aGateway));assert.ok(contains(s.bNetwork,s.bGateway));assert.ok(contains(s.cNetwork,s.cGateway));
    const first=sceneSettings(v,1),second=sceneSettings(v,2),third=sceneSettings(v,3);
    assert.equal(first.routes.R1.some(r=>r.network===s.bNetwork),false);
    assert.equal(second.routes.R1.some(r=>r.network===s.bNetwork),true);
    assert.equal(second.routes.R1.some(r=>r.network===s.cNetwork),false);
    assert.equal('R3' in first.routes,false);assert.equal('R3' in third.routes,true);
    assert.ok(first.routes.R2.some(r=>r.network===s.aNetwork&&r.next===s.r1to2));
    checkChange(1,{network:bNetworks[v-1],next:`10.${v-1}.0.2`},v);assert.equal(first.routes.R1.some(r=>r.network===s.bNetwork),false);
  });
}
test('Network validation and fallback',()=>{
  for(const value of ['bad','192.168.20.10/24','192.168.20.0/33','192.168.20.0/-1','192.168.20.0/24/x'])assert.equal(parseNetwork(value),null);
  assert.ok(parseNetwork('0.0.0.0/0'));assert.equal(variantSettings(99).variant,1);
});

for(let v=1;v<=8;v++)test(`Extended story ${v}: reverse repair, prefix exception and failed link`,()=>{
  const s=variantSettings(v);
  const aNet=`192.168.${10+(v-1)*4}.${v===6?64:0}/${[24,25,26,24,25,26,24,25][v-1]}`;
  const answers=[{network:aNet,next:s.r1to2},{network:bNetworks[v-1],next:s.r3to1},{network:'192.168.0.0/16',next:s.r3to1}];
  for(let stage=4;stage<=6;stage++){
    const answer=answers[stage-4],before=sceneSettings(v,stage);
    const r=checkChange(stage,answer,v);assert.equal(r.ok,true);
    assert.deepEqual(r.forward,['A','R1','R3','R2',stage===6?'C':'B']);
    assert.deepEqual(r.reverse,stage===6?['C','R2','R3','R1','A']:['B','R2','R1','A']);
    assert.equal(checkChange(stage,{...answer,next:''},v).complete,false);
    for(const next of [s.b,s.r2to1,'bad',stage===4?s.r3to2:s.r1to3])assert.equal(checkChange(stage,{...answer,next},v).ok,false);
    assert.deepEqual(sceneSettings(v,stage),before,'checking must not mutate starting tables');
    if(stage>=5){assert.equal(r.exchanges.length,1);assert.deepEqual(r.exchanges[0].forward,stage===5?['A','R1','R2','C']:['A','R1','R3','R2','B']);}
  }
  assert.equal(checkChange(4,{network:s.bNetwork,next:s.r1to2},v).ok,false);
  assert.equal(checkChange(5,{network:'192.168.0.0/16',next:s.r3to1},v).ok,false,'the general route must remain and C must use the direct link');
  assert.equal(checkChange(5,{network:s.b+'/32',next:s.r3to1},v).ok,false,'the exception covers the whole B LAN');
  const failed=sceneSettings(v,6);assert.equal(failed.failedDirect,true);
  assert.equal(failed.routes.R2.find(r=>r.network===s.aNetwork).next,s.r3to2);
});

test('Story feedback identifies malformed fields and failed links without giving answers',()=>{
  const malformed=checkChange(1,{network:'wrong',next:'999.1.1.1'});
  assert.ok(malformed.errors.network);assert.ok(malformed.errors.next);
  assert.equal('forward' in malformed,false);
  const failed=checkChange(6,{next:'10.0.0.2'});
  assert.match(failed.errors.next,/отключена/);
  assert.equal(failed.message,'Проверьте отмеченные поля.');
  assert.notEqual(failed.message,failed.errors.next);
  const wrongPath=checkChange(3,{next:'10.0.0.2'});
  assert.match(wrongPath.errors.next,/через R3/);
});
