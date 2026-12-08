import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const storySource=fs.readFileSync(new URL('../course/interactives/ip-route-story-model.js',import.meta.url),'utf8');
const storyModule='data:text/javascript,'+encodeURIComponent(storySource);
const source=fs.readFileSync(new URL('../course/interactives/ip-routing-workshop-model.js',import.meta.url),'utf8').replace("'./ip-route-story-model.js'",JSON.stringify(storyModule));
const {workshopScene,packetPath,checkDesign,faultRows,faultObservations,checkRepair}=await import('data:text/javascript,'+encodeURIComponent(source));

// Test fixtures are outside course/ and are not shipped with the student page.
function designExample(variant,hub='R2'){
  const s=workshopScene(variant).settings;
  if(hub==='R1')return {links:['12','13'],rows:[{router:'R2',network:'0.0.0.0/0',next:s.r1to2},{router:'R3',network:'0.0.0.0/0',next:s.r1to3},{router:'R1',network:s.bNetwork,next:s.r2to1},{router:'R1',network:s.cNetwork,next:s.r3to1}]};
  if(hub==='R3')return {links:['13','23'],rows:[{router:'R1',network:'0.0.0.0/0',next:s.r3to1},{router:'R2',network:'0.0.0.0/0',next:s.r3to2},{router:'R3',network:s.aNetwork,next:s.r1to3},{router:'R3',network:s.bNetwork,next:s.r2to3}]};
  return {links:['12','23'],rows:[{router:'R1',network:'0.0.0.0/0',next:s.r2to1},{router:'R3',network:'0.0.0.0/0',next:s.r2to3},{router:'R2',network:s.aNetwork,next:s.r1to2},{router:'R2',network:s.cNetwork,next:s.r3to2}]};
}
function repairExample(variant,caseNumber){const s=workshopScene(variant).settings;return [{index:caseNumber===2?6:3,next:s.r3to2},{index:caseNumber===2?7:5,next:s.r2to3}];}

for(let v=1;v<=8;v++){
  test(`Workshop ${v}: independently chosen topologies, routes and joint constraints`,()=>{
    const scene=workshopScene(v),s=scene.settings;
    for(const hub of ['R1','R2','R3']){
      const answer=designExample(v,hub),r=checkDesign(answer,v);
      assert.equal(r.ok,true);assert.equal(r.checks.length,6);assert.ok(r.checks.every(c=>c.delivered));
      assert.equal(r.routeCount,4);assert.equal(r.cost,{R1:9,R2:7,R3:8}[hub]);
      assert.equal(r.unknowns.length,6);assert.ok(r.unknowns.every(c=>c.reason==='no-route'));
      const otherPair={R1:['B','C'],R2:['A','C'],R3:['A','B']}[hub];
      assert.equal(r.checks.find(c=>c.source===otherPair[0]&&c.target===otherPair[1]).path.includes(hub),true);
      const missing=structuredClone(answer);missing.rows.pop();assert.equal(checkDesign(missing,v).ok,false,'reverse delivery must not be assumed');
      const disconnected=structuredClone(answer);disconnected.links.pop();assert.equal(checkDesign(disconnected,v).ok,false,'routes cannot use unbuilt links');
      const overspend=structuredClone(answer);overspend.links=['12','13','23'];assert.equal(checkDesign(overspend,v).ok,false,'triangle exceeds budget');
      const duplicate=structuredClone(answer);duplicate.rows[3]={...duplicate.rows[2]};assert.equal(checkDesign(duplicate,v).ok,false);
      const extra=structuredClone(answer);extra.rows.push({router:'R1',network:s.cNetwork,next:s.r2to1});assert.equal(checkDesign(extra,v).ok,false,'total route limit applies across all routers');
      const reordered=structuredClone(answer);reordered.rows.reverse();assert.equal(checkDesign(reordered,v).ok,true,'no fixed route slots or order');
      const broadLeaf=structuredClone(answer);broadLeaf.rows[0].network='192.168.0.0/16';assert.equal(checkDesign(broadLeaf,v).ok,true,'valid aggregate is accepted');
      for(const next of [s.aGateway,s.b,'bad']){const invalid=structuredClone(answer);invalid.rows[0].next=next;assert.equal(checkDesign(invalid,v).ok,false);}
      assert.equal('checks' in checkDesign(missing,v),false,'failure does not disclose paths');
    }
    const loop=designExample(v);loop.rows[2].network='0.0.0.0/0';assert.equal(checkDesign(loop,v).ok,false,'unknown addresses must not loop through defaults');
    const broadLoop=designExample(v);broadLoop.rows[2].network='192.168.0.0/16';assert.equal(checkDesign(broadLoop,v).ok,false,'unknown address inside /16 also detects a cycle');
    const malformed=designExample(v);malformed.links.push('99');assert.equal(checkDesign(malformed,v).ok,false);
    for(const router of ['R9','__proto__']){const invalid=designExample(v);invalid.rows[0].router=router;assert.equal(checkDesign(invalid,v).ok,false);}
    for(const project of [null,[],{links:[],rows:[]},{links:['12'],rows:[{}]}])assert.equal(checkDesign(project,v).complete,false);
    assert.deepEqual(workshopScene(v),scene,'checking does not change the diagnosis topology');
  });
  for(const c of [1,2])test(`Workshop ${v}, fault set ${c}: all directions, two repairs and alternatives`,()=>{
    const s=workshopScene(v).settings,rows=faultRows(v,c),before=structuredClone(rows),observed=faultObservations(v,c);
    assert.deepEqual(observed.filter(o=>o.delivered).map(o=>o.source+o.target),['BA','CA']);
    assert.equal(checkRepair(repairExample(v,c),v,c).ok,true);
    assert.equal(checkRepair([{index:0,next:s.r2to1},{index:1,next:s.r3to1}],v,c).ok,true,'repair at R1 is also valid');
    for(const answer of [[],repairExample(v,c).slice(0,1),[...repairExample(v,c),{index:0,next:s.r2to1}]])assert.equal(checkRepair(answer,v,c).ok,false);
    assert.equal(checkRepair([{index:0,next:s.r2to1},{index:0,next:s.r3to1}],v,c).ok,false);
    assert.equal(checkRepair([{index:99,next:s.r2to1},{index:1,next:s.r3to1}],v,c).ok,false);
    assert.equal(checkRepair([{index:0,next:rows[0].next},{index:1,next:s.r3to1}],v,c).ok,false,'unchanged row cannot count as a repair');
    if(c===2)assert.equal(checkRepair([{index:3,next:s.r1to2},{index:5,next:s.r1to3}],v,c).ok,false,'changing broad routes does not remove wrong specific exceptions');
    assert.deepEqual(faultRows(v,c),before);
    const scene=workshopScene(v),tables=structuredClone(scene.routes);for(const row of rows)tables[row.router].push(row);
    const broken=packetPath(scene,tables,'A','C');assert.equal(broken.reason,'loop');assert.deepEqual(broken.path,['A','R1','R2','R1']);
    assert.equal('checks' in checkRepair([{index:0,next:'bad'},{index:1,next:'bad'}],v,c),false,'no paths or correct fields leak on failure');
  });
}

test('Workshop feedback distinguishes incomplete rows, unavailable links and invalid repairs',()=>{
  const missing=checkDesign({links:['12'],rows:[{router:'R1',network:'',next:''}]});
  assert.equal(missing.complete,false);assert.ok(missing.errors['0:network']);assert.ok(missing.errors['0:next']);
  const unavailable=checkDesign({links:['12'],rows:[{router:'R1',network:'0.0.0.0/0',next:'10.0.1.2'}]});
  assert.match(unavailable.errors['0:next'],/линии/);
  assert.equal(checkRepair([null,{}]).complete,false);
  const invalid=checkRepair([{index:0,next:'999.1.1.1'},{index:3,next:''}]);
  assert.ok(invalid.errors[0]);assert.ok(invalid.errors[3]);assert.equal(invalid.complete,false);
  const unchanged=checkRepair([{index:0,next:'10.0.1.2'},{index:3,next:'10.0.0.1'}]);
  assert.match(unchanged.errors[0],/не изменён/);assert.match(unchanged.errors[3],/не изменён/);
});
