import {BuilderSimulation} from './telecom-builder-engine.js?v=6';
import {createProject,addDevice,connectDevices,nodeById,hostPath,edgePhysics} from './telecom-builder-project.js?v=6';

import {devices as catalog,lines,lineCost,antennas,connect,remove} from './equipment-lab-model.js';

export const variants=[
  {id:1,name:'Общий контроль',budget:120,fps:2,error:0.1,ageMs:200,fade:false},
  {id:2,name:'Экономичный пост',budget:40,fps:2,error:0.2,ageMs:450,fade:false},
  {id:3,name:'Пост в непогоду',budget:55,fps:2,error:0.1,ageMs:450,fade:true},
  {id:4,name:'Аварийный датчик',budget:65,fps:2,error:0.02,ageMs:80,fade:true},
  {id:5,name:'Наблюдение за движением',budget:60,fps:5,error:0.2,ageMs:200,fade:false},
  {id:6,name:'Быстрые измерения',budget:90,fps:5,error:0.1,ageMs:90,fade:false},
  {id:7,name:'Видеопост в непогоду',budget:85,fps:5,error:0.2,ageMs:400,fade:true},
  {id:8,name:'Диспетчерский контроль',budget:95,fps:5,error:0.02,ageMs:120,fade:true}
];

export const devices={...catalog,
  radio:{title:'Радиомодем',kind:'radio',ports:1,cost:0},
  optical:{title:'Терминал',kind:'optical',ports:1,cost:0}
};
export const cost=p=>p.nodes.reduce((v,n)=>v+devices[n.type].cost,0)+p.edges.reduce((v,e)=>v+lineCost(e),0);

export function placeKit(p,type,route='object-relay',gain=4){
  const l=lines[type];
  if(!l?.band&&!l?.capacity)throw Error('Выберите комплект.');
  if(l.capacity)route='relay-center';
  if(!['object-relay','object-center','relay-center'].includes(route)||!Object.hasOwn(antennas,gain))
    throw Error('Проверьте участок и антенны.');
  const sites=route.split('-');
  if(p.nodes.length>12||sites.some(s=>p.nodes.filter(n=>n.site===s).length>=6))
    throw Error('Недостаточно места для двух терминалов.');
  const id='l'+p.next++;
  const [a,b]=sites.map(site=>{
    const n={id:'n'+p.next++,site,kit:id,type:l.band?'radio':'optical'};
    p.nodes.push(n);
    return n.id;
  });
  p.edges.push({id,a,b,type,analog:false,gain:l.band?Number(gain):null});
  return id;
}

export function cable(p,a,b){
  const ends=[a,b].map(id=>p.nodes.find(n=>n.id===id));
  if(!ends.some(n=>n?.kit))return connect(p,a,b,'local');
  if(!ends.every(Boolean)||a===b||ends[0].site!==ends[1].site||ends.some(n=>n.type==='sensor'))
    throw Error('Нужны два Ethernet-порта на одной площадке.');
  for(const n of ends){
    const used=p.edges.filter(e=>e.id!==n.kit&&!e.analog&&(e.a===n.id||e.b===n.id)).length;
    if(used>=devices[n.type].ports)throw Error('Нет свободного Ethernet-порта.');
  }
  const seen=new Set([a]);
  for(const id of seen)for(const e of p.edges){
    if(e.a===id)seen.add(e.b);
    if(e.b===id)seen.add(e.a);
  }
  if(seen.has(b))throw Error('Соединение образует петлю.');
  const id='l'+p.next++;
  p.edges.push({id,a,b,type:'local',analog:false,gain:null});
  return id;
}

export function removePart(p,id){
  const kit=p.nodes.find(n=>n.id===id)?.kit??id;
  if(!p.nodes.some(n=>n.kit===kit))return remove(p,id);
  const ids=p.nodes.filter(n=>n.kit===kit).map(n=>n.id);
  p.nodes=p.nodes.filter(n=>n.kit!==kit);
  p.edges=p.edges.filter(e=>!ids.includes(e.a)&&!ids.includes(e.b));
}

// Keep the wiring of the catalog lab, adding probe points on local cables.
function assemble(p){
  const g=createProject(), map=new Map(), spans=[];
  for(const n of p.nodes){
    const d=devices[n.type];
    const v=d.cost||n.kit?addDevice(g,d.kind,n.site):nodeById(g,n.id);
    map.set(n.id,v);
    if(d.bits)Object.assign(v.config,{ip:'10.0.0.'+(10+map.size),sensorHz:p.hz,sensorBits:d.bits,transport:p.sensor});
    if(n.type==='managed')v.config.queuePolicy='priority';
  }
  Object.assign(map.get('camera').config,{ip:'10.0.0.2',fps:p.fps,packetBytes:p.packet,transport:p.video});
  map.get('center').config.ip='10.0.0.1';
  const link=(u,v)=>connectDevices(g,u.id,v.id);
  let number=0;
  for(const e of p.edges){
    const x=map.get(e.a),y=map.get(e.b),l=lines[e.type];
    if(e.type==='local'){
      const wire=connectDevices(g,x.id,y.id,e.analog?'analog':'ethernet');
      if(!e.analog)spans.push({wire,id:e.id,title:'Ethernet'});
      continue;
    }
    const kind=l.band?'radio':'optical';
    const placed=p.nodes.some(n=>n.kit===e.id);
    const a=placed?x:addDevice(g,kind,x.site),b=placed?y:addDevice(g,kind,y.site);
    if(l.band)number++;
    for(const n of [a,b])Object.assign(n.config,l.band?
      {gain:e.gain,power:12,bandwidth:l.band,modulation:l.mod,coding:'1/2',channel:1+(number-1)%3}:
      {capacity:l.capacity});
    if(!placed)link(x,a);
    const wire=connectDevices(g,a.id,b.id,l.band?'radio':'fiber');
    if(!placed)link(b,y);
    spans.push({wire,a,b,id:e.id,title:l.title});
  }
  const adc=p.edges.find(e=>e.analog);
  const io=adc&&map.get(adc.a==='sensor'?adc.b:adc.a);
  const path=n=>n&&hostPath(g,n,'10.0.0.1').path?.steps;
  const sensorPath=path(io);
  // An upstream managed switch marks telemetry. Downstream carriers honor the mark.
  let marked=false;
  for(const step of sensorPath??[]){
    if(nodeById(g,step.from).config.queuePolicy==='priority')marked=true;
    const span=spans.find(s=>s.wire.id===step.edge);
    if(marked && span?.a)span.a.config.queuePolicy=span.b.config.queuePolicy='priority';
  }
  return {g,io,spans};
}


const watching=t=>t>=5-1e-8 && t<10-1e-8;
const ageOf=sim=>sim.lastTelemetry?(sim.time-sim.lastTelemetry.born)*1000:null;

class Recorder extends BuilderSimulation {
  application(packet){
    if(packet.kind==='sensor' && this.time>=5 && this.time<=10)this.readAge();
    super.application(packet);
  }
  readAge(){
    const age=ageOf(this);
    if(age===null)this.gap=true;
    else this.peak=Math.max(this.peak,age);
  }
  showFrame(frame){
    if(!frame.shown && watching(frame.time)){
      this.video.push({time:frame.time,delay:(this.time-frame.time)*1000,
        parts:frame.parts,received:frame.received.size});
    }
    super.showFrame(frame);
  }
  // Record entry and service separately, including packets waiting at t = 5 s.
  enqueue(key,packet,to){
    this.entry.set(packet,{time:this.time,key});
    super.enqueue(key,packet,to);
    const port=this.ports.get(key.split('|')[0]);
    if(port && watching(this.time)){
      port.peak=Math.max(port.peak,this.depth(port));
    }
  }
  depth(port){
    return port.keys.reduce((n,k)=>n+(this.links[k]?.queue.length??0),0);
  }
  pumpLink(key){
    const previous=this.links[key]?.active;
    super.pumpLink(key);
    const item=this.links[key]?.active;
    if(!item||item===previous||!watching(this.time))return;
    const port=this.ports.get(key.split('|')[0]);
    if(!port)return;
    const p=item.p, wait=(this.time-this.entry.get(p).time)*1000;
    const kind=p.flags?'control':p.kind;
    const id=kind+'-'+p.protocol+'-'+p.direction;
    const flow=port.flows[id]??={kind,protocol:p.protocol,direction:p.direction,
      count:0,bytes:0,min:item.size,max:0,delay:0,peak:0};
    flow.count++;
    flow.bytes+=item.size;
    flow.min=Math.min(flow.min,item.size);
    flow.max=Math.max(flow.max,item.size);
    flow.delay+=wait;
    flow.peak=Math.max(flow.peak,wait);
  }
  drop(packet,reason){
    const key=this.entry.get(packet)?.key;
    const port=key&&this.ports.get(key.split('|')[0]);
    if(port && watching(this.time)){
      if(reason==='radio')port.errors++;
      if(reason==='queue')port.drops++;
    }
    super.drop(packet,reason);
  }
}

export function record(p,mode='normal'){
  const {g,io,spans}=assemble(p);
  const sim=new Recorder(g);
  sim.peak=0;
  sim.video=[];
  sim.entry=new WeakMap();
  sim.ports=new Map();
  for(const {wire,id,title,a} of spans){
    if(mode==='fade'&&wire.medium==='radio')sim.setEdgeFade(wire.id,true);
    const spec=edgePhysics(g,wire,sim.faultState());
    const keys=spec.radio?[wire.id]:[wire.a,wire.b].map(end=>wire.id+'|'+end.node);
    const rf=spec.radio?{rx:12+2*a.config.gain-spec.loss,noise:spec.noise,snr:spec.snr,
      threshold:spec.threshold,channel:a.config.channel,band:a.config.bandwidth}:null;
    sim.ports.set(wire.id,{keys,id,title,rf,rate:spec.rate/1e6,distance:spec.distance,
      flows:{},errors:0,drops:0,peak:0,queue:[]});
  }
  sim.advance(5);
  sim.readAge();
  const samples=[],playback=[];
  for(let i=0;i<=500;i++){
    if(i)sim.advance(.01);
    // Keep only changes to the receiver display, including the frame held at 5 s.
    const shown=sim.lastFrame;
    if(shown && shown.id!==playback.at(-1)?.id){
      const {received,...snapshot}=shown;
      playback.push({...snapshot,showFan:false});
    }
    for(const port of sim.ports.values()){
      const n=sim.depth(port);
      port.queue.push(n);
      port.peak=Math.max(port.peak,n);
    }
    samples.push([sim.signal(),sim.lastTelemetry?.value??null,ageOf(sim)]);
  }
  sim.readAge();
  const frame=playback.at(-1)??null;
  const age=sim.gap?null:sim.peak;
  sim.advance(1);
  const video=sim.video.sort((a,b)=>a.time-b.time);
  return {mode,price:cost(p),age,samples,frame,video,playback,
    fps:video.filter(f=>f.received/f.parts>=.95).length/5,
    adc:io?{hz:p.hz,bits:io.config.sensorBits,error:50/(2**io.config.sensorBits-1)}:null,
    ports:[...sim.ports.values()].map(({keys,...port})=>port)};
}
