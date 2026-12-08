import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const storySource=fs.readFileSync(new URL('../course/interactives/ip-route-story-model.js',import.meta.url),'utf8');
const storyModule='data:text/javascript,'+encodeURIComponent(storySource);
const source=fs.readFileSync(new URL('../course/interactives/ip-routing-mesh-model.js',import.meta.url),'utf8').replace("'./ip-route-story-model.js'",JSON.stringify(storyModule));
const {MESH_NODES,MESH_EDGES,meshScene,meshPath,checkMesh,chooseMeshFailure}=await import('data:text/javascript,'+encodeURIComponent(source));

// Test-only plans; no answer tables are exported by student modules.
function plan(v,failed=null,reverseTies=false){
  const scene=meshScene(v,failed),answers={};
  for(const target of ['A','B']){
    const goal=scene.home[target],distances={[goal]:0},queue=[goal];
    for(let i=0;i<queue.length;i++)for(const n of scene.neighbors[queue[i]])if(distances[n.node]===undefined){distances[n.node]=distances[queue[i]]+1;queue.push(n.node);}
    for(const node of MESH_NODES)if(node!==goal){const choices=scene.neighbors[node].filter(n=>distances[n.node]===distances[node]-1);answers[node]={...(answers[node]??{}),[target]:(reverseTies?choices.at(-1):choices[0]).node};}
  }
  return answers;
}
for(let v=1;v<=8;v++){
  test(`Mesh ${v}: independent paths, partial mesh, used-link failure and restoration`,()=>{
    const scene=meshScene(v);assert.equal(scene.links.length,7);assert.equal(MESH_NODES.length,5);
    assert.equal(new Set(scene.links.flatMap(l=>[l.ipA,l.ipB])).size,14);
    for(const reverse of [false,true]){
      const base=plan(v,null,reverse),before=structuredClone(base),r=checkMesh(base,v);
      assert.equal(r.ok,true);assert.equal(r.checks.length,8);assert.ok(r.checks.every(c=>c.delivered));
      assert.equal(r.forward[0],'A');assert.equal(r.forward.at(-1),'B');assert.equal(r.reverse.at(-1),'A');
      const failed=chooseMeshFailure(base,v);assert.ok(MESH_EDGES.includes(failed));
      assert.equal(checkMesh(base,v,failed).ok,false,'failure must affect the accepted project');
      const repaired=checkMesh(plan(v,failed,reverse),v,failed);assert.equal(repaired.ok,true);
      for(const path of [repaired.forward,repaired.reverse])for(let i=1;i<path.length;i++)assert.notEqual([path[i-1].slice(1),path[i].slice(1)].sort().join(''),failed);
      assert.deepEqual(base,before,'validation and failure selection do not change the student project');
    }
    for(const failed of MESH_EDGES)assert.equal(checkMesh(plan(v,failed),v,failed).ok,true,'every single line has an available bypass');
    const shortBase=plan(v),failure=chooseMeshFailure(shortBase,v),minimal=structuredClone(shortBase);
    if(failure==='12'){minimal.R1.B='R3';minimal.R2.A='R3';}
    else {assert.equal(failure,'25');minimal.R2.B='R3';minimal.R5.A='R3';}
    const minimalResult=checkMesh(minimal,v,failure);assert.equal(minimalResult.ok,true,'two changes may restore delivery without choosing all shortest paths');
    let edits=0;for(const node of MESH_NODES)for(const target of ['A','B'])if(minimal[node]?.[target]!==shortBase[node]?.[target])edits++;assert.equal(edits,2);
    assert.deepEqual(meshScene(v),scene);
  });
  test(`Mesh ${v}: whole-project validation and cycles on transit nodes`,()=>{
    const base=plan(v);assert.equal(checkMesh({},v).complete,false);assert.equal(chooseMeshFailure({},v),null);
    const incomplete=structuredClone(base);delete incomplete.R4.B;assert.equal(checkMesh(incomplete,v).complete,false);
    const invalid=structuredClone(base);invalid.R1.B='R5';assert.equal(checkMesh(invalid,v).ok,false,'only actual adjacent routers are legal');
    const loop=structuredClone(base);loop.R1.B='R3';loop.R3.B='R5';loop.R2.B='R4';loop.R4.B='R2';
    assert.equal(meshPath(loop,'R1','B',v).delivered,true,'end-to-end exchange alone can miss an unused transit loop');
    assert.equal(checkMesh(loop,v).ok,false,'all transit routers must reach both LANs');
    assert.equal(meshPath(loop,'R2','B',v).reason,'loop');assert.equal('checks' in checkMesh(loop,v),false);
    assert.equal(checkMesh(base,v,'99').ok,false);
  });
}

test('Mesh feedback marks missing directions, failed links and only the looping section',()=>{
  const empty=checkMesh({});assert.equal(Object.keys(empty.errors).length,8);
  const base={R1:{B:'R2'},R2:{A:'R1',B:'R5'},R3:{A:'R1',B:'R5'},R4:{A:'R2',B:'R5'},R5:{A:'R2'}};
  const failed=checkMesh(base,1,'12');assert.ok(failed.errors['R1:B']);assert.ok(failed.errors['R2:A']);
  const cycle=structuredClone(base);cycle.R2.B='R1';const r=checkMesh(cycle);
  assert.ok(r.errors['R1:B']);assert.ok(r.errors['R2:B']);assert.equal(r.errors['R3:B'],undefined);
  assert.equal(checkMesh(base).ok,true);
});
