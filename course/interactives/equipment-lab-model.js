import {BuilderSimulation} from './telecom-builder-engine.js?v=6';
import {SITES,createProject,addDevice,connectDevices,nodeById,hostPath,edgePhysics} from './telecom-builder-project.js?v=6';
import {MODES} from './physical-channel-model.js';

export const sites={object:'Объект · 0 км',relay:'Узел · 4 км',center:'Центр · 10 км'};
export const devices={
  camera:{title:'Камера',kind:'camera',ports:1,cost:0},
  sensor:{title:'Датчик',kind:'sensor',ports:1,cost:0},
  center:{title:'Приёмник',kind:'center',ports:1,cost:0},
  adc8:{title:'АЦП-8',kind:'io',bits:8,ports:1,cost:4},
  adc10:{title:'АЦП-10',kind:'io',bits:10,ports:1,cost:7},
  adc12:{title:'АЦП-12',kind:'io',bits:12,ports:1,cost:10},
  basic:{title:'Коммутатор К4',kind:'switch',ports:4,cost:5},
  managed:{title:'Коммутатор К4П',kind:'switch',ports:4,cost:10}
};
export const lines={
  local:{title:'Местный кабель',cost:0},
  a:{title:'Радио А',band:1,mod:'QPSK',cost:14},
  b:{title:'Радио Б',band:2,mod:'QPSK',cost:22},
  c:{title:'Радио В',band:2,mod:'16-QAM',cost:28},
  d:{title:'Радио Г',band:2,mod:'64-QAM',cost:34},
  f2:{title:'Оптика 2',capacity:2,cost:12},
  f4:{title:'Оптика 4',capacity:4,cost:17},
  f8:{title:'Оптика 8',capacity:8,cost:25}
};
export const antennas={4:0,12:7,18:16};
export const modes={normal:'Штатный режим',fade:'Затухание +8 дБ',fast:'Требуется 5 кадров/с'};
export const radioRate=l=>.8*l.band*MODES[l.mod].bits/2;
export const threshold=l=>MODES[l.mod].threshold-3;
export const lineCost=e=>lines[e.type].cost+(lines[e.type].band?antennas[e.gain]:0);
export const cost=p=>p.nodes.reduce((v,n)=>v+devices[n.type].cost,0)+p.edges.reduce((v,e)=>v+lineCost(e),0);
export const initial=()=>({
  next:1,nodes:['camera','sensor','center'].map(type=>({type,id:type,site:type==='center'?'center':'object'})),
  edges:[],hz:10,fps:2,packet:1000,video:'UDP',sensor:'UDP'
});
export function add(p,type,site){
  const item=devices[type];
  if(!item?.cost || !Object.hasOwn(sites,site)) throw Error('Выберите прибор и площадку.');
  if(item.bits && site!=='object') throw Error('Аналоговый вход работает только на объекте.');
  if(p.nodes.length>=14)throw Error('На поле помещается 14 устройств вместе с оконечными.');
  if(p.nodes.filter(n=>n.site===site).length>=6) throw Error('На этой площадке заняты все шесть мест.');
  const node={id:'n'+p.next++,site,type};
  p.nodes.push(node);
  return node.id;
}
export function remove(p,id){
  const n=p.nodes.find(n=>n.id===id);
  if(n && !devices[n.type].cost)throw Error('Это оконечное устройство входит в задание.');
  p.nodes=p.nodes.filter(n=>n.id!==id);
  p.edges=p.edges.filter(e=>e.id!==id && e.a!==id && e.b!==id);
}
export function replaceDevice(p,id,type){
  const n=p.nodes.find(n=>n.id===id);
  if(!n || !devices[type]?.cost || devices[n.type].kind!==devices[type].kind)
    throw Error('У замены должны быть те же разъёмы.');
  n.type=type;
}
export function replaceLine(p,id,type,gain){
  const copy=structuredClone(p);
  const e=copy.edges.find(e=>e.id===id);
  if(!e)throw Error('Выберите линию.');
  remove(copy,id);
  connect(copy,e.a,e.b,type,gain);
  Object.assign(p.edges.find(v=>v.id===id),copy.edges.at(-1),{id});
}
export function connect(p,a,b,type,gain=4){
  const x=p.nodes.find(n=>n.id===a),y=p.nodes.find(n=>n.id===b),l=lines[type];
  if(!x||!y||!l||a===b)throw Error('Выберите два разных устройства.');
  const analog=a==='sensor'||b==='sensor';
  if(analog && (!devices[x.type].bits&&!devices[y.type].bits || type!=='local'))
    throw Error('У датчика аналоговый выход. Для него нужен аналоговый вход на той же площадке.');
  if((x.site===y.site)!==(type==='local'))throw Error('Кабель работает внутри площадки, комплекты линий соединяют разные площадки.');
  if(l.capacity && [x.site,y.site].includes('object'))throw Error('Оптика проложена только между узлом и центром.');
  if(l.band&&!Object.hasOwn(antennas,gain))throw Error('Выберите антенны.');
  for(const node of [x,y]){
    const count=p.edges.filter(e=>(e.a===node.id||e.b===node.id)&&e.analog===analog).length;
    if(count>=(analog?1:devices[node.type].ports))
      throw Error(devices[node.type].title+' уже использует все доступные разъёмы этого типа.');
  }
  const seen=new Set([a]);
  for(const id of seen)for(const e of p.edges){
    if(e.a===id)seen.add(e.b);
    if(e.b===id)seen.add(e.a);
  }
  if(seen.has(b))throw Error('Получится петля. В этой работе используются сети без петель.');
  const edge={id:'l'+p.next++,a,b,type,analog,gain:l.band?Number(gain):null};
  p.edges.push(edge);
  return edge.id;
}

// Each purchased span expands to two matching terminals. No inferred connections.
function assemble(p){
  const g=createProject(), map=new Map(), spans=[];
  for(const n of p.nodes){
    const d=devices[n.type];
    const v=d.cost?addDevice(g,d.kind,n.site):nodeById(g,n.id);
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
    if(e.type==='local'){link(x,y);continue;}
    const kind=l.band?'radio':'optical';
    const a=addDevice(g,kind,x.site),b=addDevice(g,kind,y.site);
    if(l.band)number++;
    for(const n of [a,b])Object.assign(n.config,l.band?
      {gain:e.gain,power:12,bandwidth:l.band,modulation:l.mod,coding:'1/2',channel:1+(number-1)%3}:
      {capacity:l.capacity});
    link(x,a);
    const wire=link(a,b);
    link(b,y);
    spans.push({wire,a,b,id:e.id,title:l.title});
  }
  const adc=p.edges.find(e=>e.analog);
  const io=adc&&map.get(adc.a==='sensor'?adc.b:adc.a);
  const path=n=>n&&hostPath(g,n,'10.0.0.1').path?.steps;
  const sensorPath=path(io),videoPath=path(map.get('camera'));
  // An upstream managed switch marks telemetry. Downstream carriers honor the mark.
  let marked=false;
  for(const step of sensorPath??[]){
    if(nodeById(g,step.from).config.queuePolicy==='priority')marked=true;
    const span=spans.find(s=>s.wire.id===step.edge);
    if(marked && span)span.a.config.queuePolicy=span.b.config.queuePolicy='priority';
  }
  return {g,io,spans,sensorPath,videoPath};
}

class Trial extends BuilderSimulation {
  application(packet){
    if(packet.kind==='sensor' && this.time>=5)this.measure();
    super.application(packet);
  }
  measure(){
    this.peak=Math.max(this.peak,this.lastTelemetry?this.time-this.lastTelemetry.born:Infinity);
  }
  showFrame(frame){
    if(!frame.shown && frame.time>=5-1e-8 && frame.time<10-1e-8){
      this.received++;
      if(frame.received.size/frame.parts>=.95)this.good++;
    }
    super.showFrame(frame);
  }
  enqueue(key,packet,to){
    super.enqueue(key,packet,to);
    if(this.time<5||this.time>=10)return;
    const stat=this.usage.get(key.split('|')[0]);
    if(!stat)return;
    stat.queue=Math.max(stat.queue,this.links[key].queue.length);
    stat.packets++;
  }
}
export function testNetwork(p,mode='normal'){
  const {g,io,spans,sensorPath,videoPath}=assemble(p);
  const issues=[];
  if(!io)issues.push('Аналоговый сигнал не поступает на АЦП.');
  else if(!sensorPath)issues.push('От АЦП нет пути к приёмнику.');
  if(!videoPath)issues.push('От камеры нет пути к приёмнику.');
  const sim=new Trial(g);
  sim.peak=sim.good=sim.received=0;
  sim.usage=new Map();
  for(const {wire,title,id} of spans){
    if(mode==='fade'&&wire.medium==='radio')sim.setEdgeFade(wire.id,true);
    const spec=edgePhysics(g,wire,sim.faultState());
    sim.usage.set(wire.id,{title,id,distance:spec.distance,rate:spec.rate/1e6,snr:spec.snr,
      threshold:spec.threshold,queue:0,packets:0});
  }
  sim.advance(5);
  sim.measure();
  const before={...sim.stats},samples=[];
  for(let i=0;i<500;i++){
    sim.advance(.01);
    if(i>=300)samples.push([sim.signal(),sim.lastTelemetry?.value??null]);
  }
  sim.measure();
  const age=Number.isFinite(sim.peak)?sim.peak*1000:null;
  const frame=sim.lastFrame, lost=sim.stats.radioLost-before.radioLost;
  const retries=sim.stats.retransmissions-before.retransmissions;
  sim.advance(1);
  const fps=sim.good/5,required=mode==='fast'?5:2;
  const error=io?50/(2**io.config.sensorBits-1):null;
  if(error!==null && error>.1)issues.push('Превышена погрешность АЦП.');
  if(p.hz<=8)issues.push('Частота дискретизации недостаточна.');
  if(videoPath&&fps<required)issues.push('Мало пригодных кадров.');
  if(sensorPath&&(age===null||age>200.000001))issues.push('Измерения отсутствуют или устарели.');
  if(cost(p)>120)issues.push('Превышен бюджет.');
  return {issues,age,error,fps,received:sim.received/5,required,price:cost(p),mode,
    samples,frame,lost,retries,spans:[...sim.usage.values()]};
}
