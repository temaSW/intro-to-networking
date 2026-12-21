import test from 'node:test';
import assert from 'node:assert/strict';
import {initial,add,connect,testNetwork} from '../course/interactives/equipment-lab-model.js';
import {variants,record,placeKit,cable,removePart,cost} from '../course/interactives/network-instruments-model.js';

test('Kits can be placed before cabling, linked at the relay and removed as a pair',()=>{
  const p=initial();
  const optical=placeKit(p,'f4'),radio=placeKit(p,'b','object-relay',12);
  const [f,r]=p.edges;
  assert.equal(p.nodes.length,7);
  assert.equal(cost(p),46);
  assert.equal(record(p).fps,0);
  assert.throws(()=>cable(p,r.a,f.a));
  cable(p,r.b,f.a);
  cable(p,'camera',r.a);
  cable(p,f.b,'center');
  assert.throws(()=>cable(p,'camera',r.a));
  assert.equal(record(p).fps,2);
  removePart(p,optical);
  assert.equal(cost(p),29);
  assert.equal(record(p).fps,0);
  removePart(p,r.b);
  assert.equal(p.nodes.length,3);
  assert.equal(p.edges.length,0);
  assert.ok(radio);
});
test('Direct radio uses the chosen sites and preserves the local ports',()=>{
  const p=initial();
  placeKit(p,'b','object-center',18);
  const [r]=p.edges;
  cable(p,'camera',r.a);
  cable(p,r.b,'center');
  assert.equal(record(p).ports[0].distance,10);
  assert.equal(record(p).fps,2);
});

function setup(type='basic',relay=false){
  const p=initial(),io=add(p,'adc10','object'),sw=add(p,type,'object');
  connect(p,'sensor',io,'local');
  connect(p,io,sw,'local');
  connect(p,'camera',sw,'local');
  const end=relay?add(p,'basic','relay'):'center';
  connect(p,sw,end,'b',12);
  if(relay)connect(p,end,'center','f4');
  return p;
}
test('An empty project yields no readings or diagnostic text',()=>{
  const r=record(initial());
  assert.equal(r.age,null);
  assert.equal(r.frame,null);
  assert.equal(r.adc,null);
  assert.equal(r.fps,0);
  assert.deepEqual(r.ports,[]);
  assert.ok(r.samples.every(v=>v[1]===null));
  assert.ok(!('issues' in r));
});
test('Flow meters distinguish source cables from shared link',()=>{
  const r=record(setup());
  const [adc,camera,radio]=r.ports;
  assert.equal(adc.rf,null);
  assert.equal(adc.flows['sensor-UDP-up'].count,50);
  assert.equal(Object.keys(adc.flows).length,1);
  assert.equal(camera.flows['video-UDP-up'].count,770);
  assert.equal(camera.flows['video-UDP-up'].min,852);
  assert.equal(camera.flows['video-UDP-up'].max,1052);
  assert.equal(radio.flows['video-UDP-up'].bytes,808040);
  assert.equal(radio.flows['sensor-UDP-up'].bytes,3300);
  assert.equal(radio.rf.rx,-84);
  assert.equal(radio.rf.snr,radio.rf.rx-radio.rf.noise);
  assert.equal(radio.errors,3);
  assert.equal(radio.queue.length,501);
  assert.equal(r.samples.length,501);
  assert.equal(r.video.length,10);
  assert.ok(r.video.every(f=>f.delay>0 && f.received<=f.parts));
  assert.deepEqual(JSON.parse(JSON.stringify(r)).ports,r.ports);
});
test('Packet waiting time and queue depth are separate measurements',()=>{
  const a=record(setup()),b=record(setup('managed'));
  const x=a.ports.at(-1),y=b.ports.at(-1);
  assert.equal(x.peak,y.peak);
  assert.ok(x.flows['sensor-UDP-up'].peak>300);
  assert.ok(y.flows['sensor-UDP-up'].peak<2);
  assert.ok(a.age>400&&b.age<110);
});
test('Observers do not alter delivery or loss statistics, including for TCP',()=>{
  for(const mode of ['normal','fade','fast']){
    const p=setup('managed',true);
    if(mode==='fast'){p.fps=5;p.sensor='TCP';}
    const expected=testNetwork(p,mode),r=record(p,mode);
    assert.equal(r.age,expected.age);
    assert.equal(r.fps,expected.fps);
    assert.equal(r.ports[2].errors,expected.lost);
    assert.ok(Math.abs(r.ports[2].rf.rx-(12+24-100-20*Math.log10(4)-(mode==='fade'?8:0)))<1e-8);
    assert.ok(r.ports[3].flows['background-UDP-up'].count>0);
    if(mode==='fast')assert.ok(r.ports[2].flows['control-TCP-down'].count>0);
  }
});

test('All eight assignments have a feasible design with the same equipment in every required mode',()=>{
  const designs=[
    ['adc10','managed','b',12,10],
    ['adc8','basic','b',12,10],
    ['adc10','basic','b',18,10],
    ['adc12','managed','b',18,20],
    ['adc8','basic','d',18,10],
    ['adc10','managed','d',18,20,'f4'],
    ['adc8','basic','d',18,10,'f4'],
    ['adc12','managed','d',18,10,'f4']
  ];
  assert.deepEqual(variants.map(v=>v.id),[1,2,3,4,5,6,7,8]);
  for(const v of variants){
    const [adc,model,radio,gain,hz,fiber]=designs[v.id-1];
    const p={...initial(),fps:v.fps,hz,packet:v.id===6?1400:1000};
    const io=add(p,adc,'object'),sw=add(p,model,'object');
    placeKit(p,radio,fiber?'object-relay':'object-center',gain);
    if(fiber)placeKit(p,fiber);
    const [r,f]=p.edges;
    cable(p,'sensor',io);
    cable(p,io,sw);
    cable(p,'camera',sw);
    cable(p,sw,r.a);
    if(fiber)cable(p,r.b,f.a);
    cable(p,(f??r).b,'center');
    for(const mode of v.fade?['normal','fade']:['normal']){
      const m=record(p,mode);
      const label='Variant '+v.id+' '+mode;
      assert.ok(m.price<=v.budget,label+' price '+m.price);
      assert.ok(m.fps>=v.fps,label+' fps '+m.fps);
      assert.ok(m.adc.hz>8 && m.adc.error<=v.error,label+' ADC');
      assert.ok(Number.isFinite(m.age)&&m.age<=v.ageMs,label+' age '+m.age);
    }
  }
});
test('Camera replay holds the initial display and preserves missing packets through 10 s',()=>{
  assert.deepEqual(record(initial()).playback,[]);
  const {playback,frame}=record(setup());
  assert.ok(playback.length>1 && playback[0].arrived<=5);
  assert.ok(playback.some(f=>f.missing.length>0));
  for(const [i,f] of playback.entries()){
    assert.ok(f.time<=f.arrived && f.arrived<=10);
    if(i)assert.ok(f.arrived>playback[i-1].arrived && f.time>playback[i-1].time);
    assert.ok(!('received' in f));
  }
  assert.deepEqual(playback.at(-1),frame);
});
