import {radioBudget, sourceBudget, projectCost} from './remote-system-radio.js?v=20261220-2';
import {DEFAULT_ROUTES, nextHop, endpointError, routeTrace, LINKS} from './remote-system-network.js?v=20261220-2';
export {radioBudget, sourceBudget, projectCost, DEFAULT_ROUTES};
export const CONNECTIONS=['camera','sensor','actuator','radio','core','backup','service'];
export const DEFAULT_CONFIG=Object.freeze({width:320,fps:2,video:true,sensorHz:10,sensorBits:10,sensorBatch:1,
  lineCode:'HDB3',bandwidth:1,modulation:'16-QAM',coding:'3/4',antenna:'panel',power:12,resource:80,
  synchronized:true,matched:true,accessBackup:false,trunkMbps:4,backupMbps:.5,backgroundMbps:1.2,
  protection:'ip',reserveVideo:false,priority:true,packetBytes:1000,videoTransport:'UDP',sensorTransport:'UDP',
  commandTransport:'TCP',tcpWindow:16000,autoCommands:true,objectIP:'192.168.10.10',objectMask:24,
  objectGateway:'192.168.10.1',serverIP:'192.168.20.10',serverMask:24,serverGateway:'192.168.20.1',ttl:16,
  secure:true,identity:'correct',dns:'correct',videoPort:9000});
const EPS=1e-8,BUFFER=2_000_000,RTO=.3;
export function normalizeConfig(input={}){
  const c={...DEFAULT_CONFIG,...input};
  const options={width:[160,320],fps:[1,2,5],sensorHz:[2,10,20],sensorBits:[8,10,12],sensorBatch:[1,5],
    lineCode:['NRZ','Manchester','HDB3'],bandwidth:[.5,1,2],modulation:['QPSK','16-QAM','64-QAM'],
    coding:['1/2','2/3','3/4','5/6'],antenna:['omni','panel','dish'],power:[8,12,16,20],resource:[50,80,100],
    trunkMbps:[2,4,8],backupMbps:[.5,1,2],backgroundMbps:[0,.5,1.2,2.4],protection:['none','ip','optical'],
    packetBytes:[200,1000,1400],videoTransport:['TCP','UDP'],sensorTransport:['TCP','UDP'],commandTransport:['TCP','UDP'],
    tcpWindow:[4000,16000,64000],objectMask:[16,24,28],serverMask:[16,24,28],ttl:[2,4,16],identity:['correct','wrong'],dns:['correct','stale','unavailable'],videoPort:[9000,9003]};
  for(const [key,values]of Object.entries(options))if(!values.includes(c[key]))c[key]=DEFAULT_CONFIG[key];
  for(const key of ['video','synchronized','matched','accessBackup','reserveVideo','priority','autoCommands','secure'])c[key]=Boolean(c[key]);
  for(const key of ['objectIP','objectGateway','serverIP','serverGateway'])c[key]=String(c[key]).slice(0,40);
  return c;
}
// Deterministic discrete-event heap, time in seconds and sizes in bytes.
class Events{
  constructor(){this.items=[];this.serial=0;}
  less(a,b){return a.time<b.time||(a.time===b.time&&a.id<b.id);}
  add(time,fn){const item={time,fn,id:++this.serial},a=this.items;let i=a.length;a.push(item);while(i){const p=(i-1)>>1;if(!this.less(item,a[p]))break;a[i]=a[p];i=p;}a[i]=item;}
  pop(){const a=this.items,first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&this.less(a[j+1],a[j]))j++;if(!this.less(a[j],last))break;a[i]=a[j];i=j;}a[i]=last;}return first;}
  get time(){return this.items[0]?.time??Infinity;}
}
export class RemoteSystem{
  constructor(config={},routes=DEFAULT_ROUTES){this.config=normalizeConfig(config);this.routes=structuredClone(routes);this.connections=Object.fromEntries(CONNECTIONS.map(k=>[k,false]));this.faults={degraded:false,core:false,radio:false};this.revision=1;this.reset();}
  reset(){
    this.time=0;this.calendar=new Events();this.randomState=20261220;this.events=[];this.throttled={};this.links={};this.pendingWire=new Map();this.wireId=0;
    this.frames=new Map();this.frameId=0;this.lastFrame=null;this.frameDeliveries=[];this.lastTelemetry=null;this.lastCommand=null;
    this.commands=[];this.commandId=0;this.fan=false;this.desiredFan=false;this.streams=new Map();this.sessions=new Map();this.videoEpoch=0;this.trace=[];this.transportTrace=[];this.history=[];this.sensorSamples=[];
    this.stats={frames:0,partialFrames:0,framesLost:0,sensors:0,commands:0,executed:0,confirmed:0,rejected:0,late:0,retransmissions:0,tcpAcks:0,tcpHandshakes:0,radioLost:0,udpLost:0,routeLost:0,queueLost:0,linkLost:0,serviceRejected:0,bytes:0,backgroundBytes:0};
    this.accessState='Выключен';this.accessToken=0;this.lastCommandDelay=null;this.log('Новый опыт. Конфигурация проекта сохранена.');
    this.schedule(0,()=>this.generateVideo());this.schedule(0,()=>this.generateSensor());this.schedule(.537,()=>this.autoCommand());this.schedule(0,()=>this.background());this.schedule(0,()=>this.sample());this.prepareAccess();
  }
  schedule(delay,fn){this.calendar.add(this.time+Math.max(0,delay),fn);}
  random(){this.randomState=(Math.imul(this.randomState,1664525)+1013904223)>>>0;return this.randomState/4294967296;}
  log(message,key=null){if(key&&(this.throttled[key]??-Infinity)>this.time-.5)return;if(key)this.throttled[key]=this.time;this.events.unshift({time:this.time,message});if(this.events.length>50)this.events.pop();}
  get radio(){return radioBudget(this.config,this.faults.degraded,this.faults.radio&&this.config.accessBackup);}
  get reserve(){return(this.faults.radio&&this.config.accessBackup)||(this.faults.core&&this.connections.backup&&this.config.protection!=='none');}
  get videoAllowed(){return this.connections.camera&&this.config.video&&(!this.reserve||this.config.reserveVideo);}
  available(name){if(name==='main')return this.connections.core&&(!this.faults.core||(this.config.protection==='optical'&&this.connections.backup));return this.connections.backup&&this.config.protection==='ip';}
  connect(key,value){if(!CONNECTIONS.includes(key))throw new Error('Unknown connection');this.connections[key]=!!value;this.changed();}
  setConfig(patch){const old=this.config;this.config=normalizeConfig({...old,...patch});this.changed(['bandwidth','modulation','coding','antenna','power','synchronized','matched','lineCode'].some(k=>old[k]!==this.config[k]));}
  setRoutes(routes){this.routes=routes.slice(0,24).map(r=>({node:String(r.node),prefix:String(r.prefix).slice(0,40),via:String(r.via).slice(0,40),metric:Math.max(0,Number(r.metric)||0)}));this.revision++;this.log('Таблицы IP-маршрутизации изменены.');}
  setFault(key,value){if(!Object.hasOwn(this.faults,key))throw new Error('Unknown fault');this.faults[key]=!!value;this.log(`${value?'Включено':'Снято'}: ${{degraded:'ухудшение радиоканала на 8 дБ',core:'отказ основного транспортного тракта',radio:'отказ основного радиодоступа'}[key]}.`);this.reconcileLinks();if(key==='radio')this.prepareAccess();this.trimVideo();}
  changed(restart=false){this.revision++;this.reconcileLinks();if(restart||this.accessState!=='Готов')this.prepareAccess();this.trimVideo();}
  prepareAccess(){
    const token=++this.accessToken,c=this.config;
    if(!this.connections.radio){this.accessState='Нет подключения';return;}
    if(this.faults.radio&&!c.accessBackup){this.accessState='Радиолиния недоступна';return;}
    if(!c.synchronized){this.accessState='Нет синхронизации';return;}
    if(!c.matched){this.accessState='Параметры сторон различаются';return;}
    if(c.lineCode==='NRZ'){this.accessState='Стык: DC и тактовая синхронизация не обеспечены';return;}
    if(!this.radio.legal){this.accessState='Превышен учебный предел ЭИИМ';return;}
    this.accessState='Обнаружение';this.schedule(.05,()=>{if(token===this.accessToken)this.accessState='Синхронизация';});
    this.schedule(.1,()=>{if(token===this.accessToken)this.accessState='Служебное согласование';});
    this.schedule(.2,()=>{if(token===this.accessToken){this.accessState='Готов';this.log('Доступ подготовлен: синхронизация, параметры и ресурс согласованы.');this.pumpLink('radio');}});
  }
  trimVideo(){if(this.videoAllowed)return;this.videoEpoch++;for(const[key,s]of this.streams)if(s.kind==='video'){s.failed=true;this.streams.delete(key);}this.sessions.delete('video');for(const l of Object.values(this.links))l.queue=l.queue.filter(item=>item.p.kind!=='video');for(const[id,f]of this.frames){if(!f.shown)this.stats.framesLost++;this.frames.delete(id);}}
  linkSpec(key){if(key==='radio')return{up:this.connections.radio&&(!this.faults.radio||this.config.accessBackup),rate:this.radio.rate,delay:.002};const[name]=key.split(':');return{up:this.available(name),rate:(name==='main'&&!this.faults.core?this.config.trunkMbps:this.config.backupMbps)*1e6*.94,delay:name==='main'?(this.faults.core?.025:.006):.012};}
  reconcileLinks(){for(const[key,l]of Object.entries(this.links)){if(this.linkSpec(key).up)continue;if(l.active){const item=l.active;l.active=null;this.drop(item.p,'link');}for(const item of l.queue)this.drop(item.p,'link');l.queue=[];}for(const[id,item]of this.pendingWire)if(!this.linkSpec(item.link).up){this.pendingWire.delete(id);this.drop(item.p,'link');}}
  enqueue(key,p,to){const l=this.links[key]??(this.links[key]={queue:[],active:null});if(!this.linkSpec(key).up){this.drop(p,'link');return;}const size=p.payload+(p.protocol==='TCP'?40:28)+24;if(l.queue.reduce((sum,item)=>sum+item.size,0)+size>BUFFER){this.drop(p,'queue');return;}l.queue.push({p,to,size});this.pumpLink(key);}
  pumpLink(key){
    const l=this.links[key],spec=this.linkSpec(key);if(!l||l.active||!l.queue.length||!spec.up||(key==='radio'&&this.accessState!=='Готов'))return;
    let index=0;if(this.config.priority){const rank=p=>p.kind==='command'||p.kind==='receipt'||p.flags?0:p.kind==='sensor'?1:2;for(let i=1;i<l.queue.length;i++)if(rank(l.queue[i].p)<rank(l.queue[index].p))index=i;}
    const[item]=l.queue.splice(index,1);l.active=item;const duration=item.size*8/spec.rate;item.start=this.time;item.end=this.time+duration;item.radio=key==='radio'?this.radio:null;
    this.schedule(duration,()=>{if(l.active!==item)return;l.active=null;const radio=key==='radio'?this.radio:null;
      if(radio&&this.random()<1-(1-Math.max(radio.bler,item.radio.bler))**Math.ceil(item.size/1024))this.drop(item.p,'radio');
      else{const id=++this.wireId;this.pendingWire.set(id,{...item,link:key});this.schedule(spec.delay,()=>{if(!this.pendingWire.has(id))return;this.pendingWire.delete(id);this.atNode(item.p,item.to);});}this.pumpLink(key);});
  }
  drop(p,reason){const counter={radio:'radioLost',route:'routeLost',queue:'queueLost',link:'linkLost'}[reason];if(counter)this.stats[counter]++;if(p.protocol==='UDP'&&!p.background)this.stats.udpLost++;if(reason==='route')this.log(p.error??'IP: пакет не доставлен.','route');}
  network(data,direction){const error=endpointError(this.config,direction),flow=data.flow??(data.kind==='receipt'?'command':data.kind),service=flow==='video'?this.config.videoPort:flow==='sensor'?9001:9002,client=flow==='video'?50000:flow==='sensor'?50001:50002,request=flow==='command'?direction==='down':direction==='up';
    const p={...data,direction,ttl:this.config.ttl,src:direction==='up'?this.config.objectIP:this.config.serverIP,dst:direction==='up'?(this.config.dns==='stale'?'192.168.30.10':this.config.serverIP):this.config.objectIP,srcPort:request?client:service,dstPort:request?service:client,hops:[]};
    if(p.protocol==='TCP'){this.transportTrace.unshift({time:this.time,flow,flags:p.flags??'DATA',direction,seq:p.seq??null,ack:p.ack??null,payload:p.payload,attempt:p.attempts??null});if(this.transportTrace.length>24)this.transportTrace.pop();}
    if(error){p.error=error;this.drop(p,'route');return;}if(direction==='up')this.enqueue('radio',p,'R1');else this.atNode(p,'R3');}
  atNode(p,node){
    if(node==='object'){this.receive(p);return;}if(--p.ttl<=0){p.error=`${node}: TTL исчерпан`;this.drop(p,'route');return;}
    if((p.direction==='up'&&node==='R3')||(p.direction==='down'&&node==='R1')){p.hops.push({node,ttl:p.ttl,local:true});if(p.direction==='down')this.enqueue('radio',p,'object');else this.receive(p);return;}
    const next=nextHop(node,p.dst,this.routes,name=>this.available(name));if(!next){p.error=`${node}: нет доступного маршрута к ${p.dst}`;this.drop(p,'route');return;}
    p.hops.push({node,next:next.neighbor,ttl:p.ttl,mac:`${node} → ${next.neighbor}`,link:next.link});const edge=LINKS[next.link],direction=node===edge.a?'ab':'ba';this.enqueue(`${next.link}:${direction}`,p,next.neighbor);
  }
  receive(p){
    this.stats.bytes+=p.payload;if(p.background){this.stats.backgroundBytes+=p.payload;return;}if(p.kind==='video'&&p.epoch!==this.videoEpoch)return;
    if(p.flags==='SYN'){if(p.flow==='video'&&this.config.videoPort!==9000){this.log('TCP: на выбранном порту нет видеослужбы.','port');return;}this.network({...p,flags:'SYNACK',payload:0,hops:[]},p.direction==='up'?'down':'up');return;}
    if(p.flags==='SYNACK'){const session=this.sessions.get(p.flow);if(!session||session.state==='established')return;session.state='established';this.stats.tcpHandshakes++;this.network({...p,flags:'ESTACK',payload:0},p.direction==='up'?'down':'up');for(const s of this.streams.values())if(s.flow===p.flow)this.pumpStream(s);return;}
    if(p.flags==='ESTACK')return;
    if(p.flags==='ACK'){this.stats.tcpAcks++;const s=this.streams.get(p.stream);if(!s||s.failed)return;for(const[seq,r]of s.unacked)if(seq+r.payload<=p.ack)s.unacked.delete(seq);this.pumpStream(s);return;}
    if(p.protocol==='TCP'){const s=this.streams.get(p.stream);if(!s||s.failed)return;if(p.seq>=s.expected&&!s.received.has(p.seq))s.received.set(p.seq,p);const ready=[];while(s.received.has(s.expected)){const item=s.received.get(s.expected);s.received.delete(s.expected);s.expected+=item.payload;ready.push(item);}this.network({kind:'ack',protocol:'TCP',flags:'ACK',flow:p.flow,stream:p.stream,ack:s.expected,payload:0},p.direction==='up'?'down':'up');for(const item of ready)this.application(item);}else this.application(p);
  }
  session(flow,direction){let s=this.sessions.get(flow);if(!s){s={state:'connecting',attempts:0,direction};this.sessions.set(flow,s);const handshake=()=>{if(this.sessions.get(flow)!==s||s.state==='established')return;if(++s.attempts>8){s.state='failed';this.log(`TCP ${flow}: соединение не установлено.`);return;}this.network({kind:'handshake',flow,protocol:'TCP',flags:'SYN',payload:0},direction);this.schedule(RTO,handshake);};handshake();}return s;}
  submit(kind,direction,parts,protocol){
    if(this.config.dns==='unavailable'){this.stats.serviceRejected++;this.log('DNS: адрес службы не получен.','dns');return;}
    if(this.config.secure&&this.config.identity!=='correct'){this.stats.serviceRejected++;this.log('Служба: имя сервера не прошло проверку; данные не отправлены.','identity');return;}
    const flow=kind==='receipt'?'command':kind;if(protocol==='UDP'){for(const part of parts)this.network({...part,kind,protocol},direction);return;}
    const key=`${flow}:${direction}:${flow==='video'?this.videoEpoch:0}`;let s=this.streams.get(key);
    if(!s){s={key,kind,flow,direction,queue:[],unacked:new Map(),received:new Map(),next:1,expected:1,failed:false};this.streams.set(key,s);}if(s.failed)return;
    if(s.queue.reduce((sum,p)=>sum+p.payload,0)+parts.reduce((sum,p)=>sum+p.payload,0)>BUFFER){this.stats.queueLost++;return;}
    for(const part of parts){s.queue.push({...part,kind,protocol,flow,stream:key,seq:s.next,attempts:0});s.next+=part.payload;}this.session(flow,direction);this.pumpStream(s);
  }
  pumpStream(s){if(s.failed||this.sessions.get(s.flow)?.state!=='established')return;let inFlight=[...s.unacked.values()].reduce((sum,r)=>sum+r.payload,0);while(s.queue.length&&inFlight+s.queue[0].payload<=this.config.tcpWindow){const r=s.queue.shift();s.unacked.set(r.seq,r);inFlight+=r.payload;this.transmitRecord(s,r);}}
  transmitRecord(s,r){if(s.failed||s.unacked.get(r.seq)!==r)return;if(++r.attempts>8){s.failed=true;s.unacked.clear();s.queue=[];this.log(`TCP ${s.flow}: предел повторов, требуется новое соединение.`);return;}if(r.attempts>1)this.stats.retransmissions++;this.network({...r},s.direction);this.schedule(RTO,()=>this.transmitRecord(s,r));}
  application(p){
    if(!this.connections.service){this.stats.serviceRejected++;this.log('Сервер услуги не подключён.','service');return;}
    if(p.kind==='video'&&p.dstPort!==9000){this.stats.serviceRejected++;this.log('UDP: на выбранном порту нет видеослужбы.','port');return;}
    if(p.kind!=='receipt')this.trace=[`${p.src}:${p.srcPort} → ${p.dst}:${p.dstPort} · ${p.protocol} · ${p.payload} байт`,...p.hops.map(h=>`${h.node}: TTL ${h.ttl}${h.mac?`, кадр ${h.mac}`:', локальная доставка'}`)];
    if(p.kind==='video'){const f=this.frames.get(p.frame);if(!f)return;f.received.add(p.part);if(f.received.size===f.parts)this.showFrame(f);}
    else if(p.kind==='sensor'){this.stats.sensors++;if(!this.lastTelemetry||p.born>=this.lastTelemetry.born)this.lastTelemetry={...p,arrived:this.time};}
    else if(p.kind==='command'){
      const command=this.commands.find(cmd=>cmd.id===p.command);if(!command||command.executed!==null)return;if(!this.connections.actuator){this.log('Команда дошла, но исполнитель не подключён.','actuator');return;}
      const age=this.time-command.born,accepted=age<=.5;command.executed=this.time;command.accepted=accepted;command.delay=age;
      if(accepted){this.fan=command.value;this.stats.executed++;if(age>.1+EPS)this.stats.late++;this.lastCommand=command;this.lastCommandDelay=age;}else{this.stats.rejected++;this.log(`Команда ${command.id} отклонена как устаревшая.`);}
      this.submit('receipt','up',[{payload:24,command:command.id,born:this.time,accepted}],p.protocol);
    }else if(p.kind==='receipt'){const command=this.commands.find(cmd=>cmd.id===p.command);if(command&&command.confirmed===null){command.confirmed=this.time;this.stats.confirmed++;this.log(`Команда ${command.id}: оператор получил ${p.accepted?'подтверждение исполнения':'отказ'} за ${((this.time-command.born)*1000).toFixed(0)} мс.`);}}
  }
  signal(t=this.time){return 50+(this.fan?-5:5)+10*Math.sin(2*Math.PI*3*t)+5*Math.sin(2*Math.PI*4*t);}
  generateSensor(){const c=this.config;if(this.connections.sensor){const raw=this.signal(),levels=2**c.sensorBits-1,value=Math.round(raw/100*levels)/levels*100;this.sensorSamples.push({time:this.time,raw,value});if(this.sensorSamples.length>=c.sensorBatch){const batch=this.sensorSamples.splice(0),last=batch.at(-1);this.submit('sensor','up',[{payload:12+Math.ceil(c.sensorBits/8)*batch.length,born:last.time,first:batch[0].time,value:last.value,raw:last.raw,fan:this.fan}],c.sensorTransport);}}this.schedule(1/c.sensorHz,()=>this.generateSensor());}
  generateVideo(){const c=this.config;if(this.videoAllowed){const bytes=sourceBudget(c).frameBytes,id=++this.frameId,parts=Math.ceil(bytes/c.packetBytes),f={id,time:this.time,width:c.width,height:c.width===320?240:120,fan:this.fan,parts,received:new Set(),shown:false,protocol:c.videoTransport,epoch:this.videoEpoch};this.frames.set(id,f);const packets=[];for(let offset=0,i=0;offset<bytes;offset+=c.packetBytes,i++)packets.push({payload:Math.min(c.packetBytes,bytes-offset),frame:id,part:i,epoch:this.videoEpoch,born:this.time});this.submit('video','up',packets,c.videoTransport);this.schedule(.7,()=>{if(this.frames.get(id)===f&&f.protocol==='UDP'&&f.received.size)this.showFrame(f);});this.schedule(8,()=>{if(this.frames.get(id)===f){if(!f.shown)this.stats.framesLost++;this.frames.delete(id);}});}this.schedule(1/c.fps,()=>this.generateVideo());}
  showFrame(f){if(f.shown)return;f.shown=true;const fraction=f.received.size/f.parts;if(!this.lastFrame||f.time>this.lastFrame.time)this.lastFrame={...f,fraction,missing:Array.from({length:f.parts},(_,i)=>i).filter(i=>!f.received.has(i)),arrived:this.time};this.stats.frames++;if(fraction<1)this.stats.partialFrames++;this.frameDeliveries.push({time:this.time,qualified:f.width>=320&&fraction>=.95});this.frameDeliveries=this.frameDeliveries.filter(item=>item.time>this.time-10);}
  sendCommand(value=!this.desiredFan){this.desiredFan=!!value;const cmd={id:++this.commandId,born:this.time,value:!!value,executed:null,confirmed:null,accepted:false};this.commands.push(cmd);if(this.commands.length>500)this.commands.shift();this.stats.commands++;this.submit('command','down',[{payload:24,command:cmd.id,born:this.time,value:cmd.value}],this.config.commandTransport);}
  autoCommand(){if(this.config.autoCommands)this.sendCommand();this.schedule(1,()=>this.autoCommand());}
  background(){const b=this.config.backgroundMbps*(this.faults.core?.125:1);if(b>0&&this.connections.core)this.atNode({kind:'background',background:true,payload:1000,protocol:'UDP',direction:'up',ttl:16,src:'192.0.2.10',dst:this.config.serverIP,hops:[]},'R1');this.schedule(b>0?8000/(b*1e6):.1,()=>this.background());}
  sample(){const queue=Object.values(this.links).reduce((sum,l)=>sum+l.queue.reduce((n,item)=>n+item.size,0),0);this.history.push({time:this.time,queue,delay:this.lastCommandDelay,snr:this.radio.snr,sensorRaw:this.signal(),sensorValue:this.lastTelemetry?.value??null});if(this.history.length>300)this.history.shift();this.schedule(.1,()=>this.sample());}
  advance(duration){if(!Number.isFinite(duration)||duration<0||duration>120)throw new RangeError('Advance: 0..120 s');const target=this.time+duration;let count=0;while(this.calendar.time<=target+EPS){const e=this.calendar.pop();this.time=Math.max(this.time,e.time);e.fn();if(++count>1_000_000)throw new Error('Event limit');}this.time=target;return this;}
  stepEvent(){if(this.calendar.time<Infinity)this.advance(Math.max(0,this.calendar.time-this.time));}
  paths(){return{up:routeTrace(this.config,this.routes,'up',n=>this.available(n)),down:routeTrace(this.config,this.routes,'down',n=>this.available(n))};}
  snapshot(){
    const queues=Object.fromEntries(Object.entries(this.links).map(([key,l])=>[key,{bytes:l.queue.reduce((n,item)=>n+item.size,0),count:l.queue.length,active:l.active,rate:this.linkSpec(key).rate}]));
    const recent=this.frameDeliveries.filter(f=>f.time>this.time-3+EPS),sensorAge=this.lastTelemetry?this.time-this.lastTelemetry.born:null;
    const paths=this.paths(),c=this.config,source=sourceBudget(c),radio=this.radio,recentCommands=this.commands.filter(cmd=>cmd.born>this.time-3&&cmd.born<this.time-.25);
    const command=recentCommands.length>0&&recentCommands.every(cmd=>cmd.accepted&&cmd.delay<=.1+EPS&&cmd.confirmed!==null&&cmd.confirmed-cmd.born<=.25+EPS),cost=projectCost(c,this.connections);
    const checks={sources:source.samplingOK&&source.quantization<=.1,access:this.accessState==='Готов'&&radio.legal&&radio.margin>=0,ip:paths.up.ok&&paths.down.ok,
      video:this.reserve||(!c.video?false:this.time>=3&&recent.filter(f=>f.qualified).length/3>=2-EPS),sensor:sensorAge!==null&&sensorAge<=.2+EPS,command,security:c.secure&&c.identity==='correct'&&c.dns==='correct',budget:cost<=46};
    return{time:this.time,queues,radio,source,cost,paths,checks,reserve:this.reserve,frameAge:this.lastFrame?this.time-this.lastFrame.time:null,sensorAge,receivedFps:recent.length/3,queuedBytes:Object.values(queues).reduce((n,l)=>n+l.bytes,0),stats:{...this.stats}};
  }
  exportProject(){return{version:2,config:{...this.config},routes:structuredClone(this.routes),connections:{...this.connections}};}
}
export const SCENARIOS={normal:'Штатный режим',fade:'Ухудшение радиоканала',core:'Отказ магистрального тракта',radio:'Отказ радиодоступа'};
export function runTrial(project,scenario='normal'){
  if(!Object.hasOwn(SCENARIOS,scenario))throw new Error('Unknown scenario');const m=new RemoteSystem(project.config,project.routes);for(const key of CONNECTIONS)m.connect(key,project.connections[key]);
  const checkpoints=[];m.advance(3);if(scenario!=='normal')m.setFault(scenario==='fade'?'degraded':scenario,true);m.advance(5);
  for(let i=0;i<5;i++){m.advance(1);checkpoints.push({...m.snapshot().checks});}
  const final=m.snapshot(),checks=Object.fromEntries(Object.keys(final.checks).map(key=>[key,checkpoints.every(p=>p[key])])),accepted=m.commands.filter(cmd=>cmd.born>=6&&cmd.accepted);
  return{scenario,name:SCENARIOS[scenario],passed:Object.values(checks).every(Boolean),checks,stats:final.stats,radio:final.radio,cost:final.cost,paths:final.paths,frames:m.stats.frames,events:m.events,
    commandMax:accepted.length?Math.max(...accepted.map(cmd=>cmd.delay)):null,confirmed:m.commands.filter(cmd=>cmd.born>=6&&cmd.confirmed!==null).length};
}
