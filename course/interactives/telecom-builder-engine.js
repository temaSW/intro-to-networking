import {RemoteSystem,sourceBudget} from './remote-system-model.js?v=20261220-2';
import {EQUIPMENT,SITES,nodeById,edgePhysics,findIO,hostPath,chooseRoute,traceIP,cost,validateProject} from './telecom-builder-project.js?v=6';

// Reuses only sources, application semantics and the educational TCP engine.
// Every Ethernet frame and IP next hop below follows the student's graph.
export class BuilderSimulation extends RemoteSystem{
 constructor(project){
  super();this.project=validateProject(project);this.offEdges=new Set();this.fadeEdges=new Set();this.radioReady={};
  const camera=nodeById(this.project,'camera').config,io=findIO(this.project,'sensor')?.config??{},center=nodeById(this.project,'center').config;
  this.config={...this.config,width:camera.width,fps:camera.fps,video:true,packetBytes:camera.packetBytes,
   videoTransport:camera.transport,reserveVideo:camera.emergencyVideo,sensorHz:io.sensorHz??10,sensorBits:io.sensorBits??10,sensorBatch:io.sensorBatch??1,
   sensorTransport:io.transport??'UDP',tcpWindow:center.tcpWindow,secure:center.secure,identity:center.identity,autoCommands:false};
  this.connections={camera:true,sensor:false,actuator:false,radio:true,core:true,backup:false,service:true};this.updateIO();this.reset();
 }
 prepareAccess(){this.accessState='Параметры задаются отдельно для каждого радиомодема';}
 get reserve(){return(this.offEdges?.size??0)>0;}
 get videoAllowed(){return !!this.connections.camera&&this.config.video&&(!this.reserve||this.config.reserveVideo);}
 updateIO(){this.sensorIO=findIO(this.project,'sensor',this.offEdges);this.actuatorIO=null;this.connections.sensor=!!this.sensorIO;this.connections.actuator=false;}
 background(){
  if(this.project)for(const e of this.project.edges)if(e.medium==='fiber'&&e.background>0)this.backgroundOn(e.id);
 }
 backgroundOn(id){
  const e=this.project.edges.find(l=>l.id===id);if(!e)return;const b=e.background;
  if(b>0){const p={kind:'background',background:true,payload:1000,protocol:'UDP',direction:'up',hops:[]};const from=SITES[nodeById(this.project,e.a.node).site].km<=SITES[nodeById(this.project,e.b.node).site].km?e.a.node:e.b.node;this.enqueue(`${id}|${from}`,p,{background:true});this.schedule(8000/(b*1e6),()=>this.backgroundOn(id));}
 }
 faultState(){return{off:this.offEdges,fade:this.fadeEdges};}
 linkSpec(key){const e=this.project?.edges.find(e=>e.id===key.split('|')[0]);return e?edgePhysics(this.project,e,this.faultState()):{up:false,rate:1,delay:0,reason:'Линии нет в проекте'};}
 setEdgeFault(id,value){
  if(!this.project.edges.some(e=>e.id===id))throw new Error('Выберите существующую линию.');
  if(value)this.offEdges.add(id);else{this.offEdges.delete(id);this.radioReady[id]=this.time+.2;}
  this.log(`${value?'Отключена':'Восстановлена'} линия ${id}.`);this.reconcileLinks();this.updateIO();this.trimVideo();
 }
 setEdgeFade(id,value){const e=this.project.edges.find(e=>e.id===id);if(e?.medium!=='radio')throw new Error('Выберите радиолинию.');if(value)this.fadeEdges.add(id);else this.fadeEdges.delete(id);this.log(`${value?'Добавлена':'Снята'} помеха 8 дБ на ${id}.`);}
 enqueue(key,p,to){
  const l=this.links[key]??(this.links[key]={queue:[],active:null}),spec=this.linkSpec(key);
  if(!spec.up){this.drop(p,'link');this.log(`${key.split('|')[0]}: ${spec.reason}`,'physical');return;}
  const size=p.payload+(p.protocol==='TCP'?40:28)+24;
  if(l.queue.reduce((sum,i)=>sum+i.size,0)+size>2_000_000){this.drop(p,'queue');return;}
  l.queue.push({p,to,size});this.pumpLink(key);
 }
 pumpLink(key){
  const l=this.links[key],spec=this.linkSpec(key);if(!l||l.active||!l.queue.length||!spec.up)return;
  const edgeId=key.split('|')[0],ready=this.radioReady?.[edgeId]??.2;
  if(spec.radio&&this.time<ready){if(!l.waking){l.waking=true;this.schedule(ready-this.time,()=>{l.waking=false;this.pumpLink(key);});}return;}
  let index=0;
  const priority=p=>p.kind==='command'||p.kind==='receipt'||p.flags?0:p.kind==='sensor'?1:2;
  const e=this.project.edges.find(e=>e.id===edgeId),sender=nodeById(this.project,key.split('|')[1]??e.a.node);
  const prioritized=spec.radio?nodeById(this.project,e.a.node).config.queuePolicy==='priority'&&nodeById(this.project,e.b.node).config.queuePolicy==='priority':sender.config.queuePolicy==='priority';
  if(prioritized)for(let i=1;i<l.queue.length;i++)if(priority(l.queue[i].p)<priority(l.queue[index].p))index=i;
  const[item]=l.queue.splice(index,1);l.active=item;item.start=this.time;item.end=this.time+item.size*8/spec.rate;item.spec=spec;
  this.schedule(item.end-this.time,()=>{
   if(l.active!==item)return;l.active=null;const current=this.linkSpec(key);
   if(spec.radio&&this.random()<1-(1-Math.max(spec.bler,current.bler??0))**Math.ceil(item.size/1024))this.drop(item.p,'radio');
   else{const id=++this.wireId;this.pendingWire.set(id,{...item,link:key});this.schedule(spec.delay,()=>{if(!this.pendingWire.has(id))return;this.pendingWire.delete(id);this.atNode(item.p,item.to);});}
   this.pumpLink(key);
  });
 }
 endpoints(data,direction){
  const flow=data.flow??(data.kind==='receipt'?'command':data.kind),center=nodeById(this.project,'center');
  const device=flow==='video'?nodeById(this.project,'camera'):flow==='sensor'?this.sensorIO:this.actuatorIO;
  return direction==='up'?{from:device,to:center,flow}:{from:center,to:device,flow};
 }
 network(data,direction){
  const{from,to,flow}=this.endpoints(data,direction);
  if(!from||!to){this.drop({...data,error:'Нет контроллера, соединённого с датчиком или исполнителем.'},'route');return;}
  const service=flow==='video'?9000:flow==='sensor'?9001:9002,client=flow==='video'?50000:flow==='sensor'?50001:50002,request=flow==='command'?direction==='down':direction==='up';
  const p={...data,direction,ttl:16,src:from.config.ip,dst:to.config.ip,targetID:to.id,srcPort:request?client:service,dstPort:request?service:client,hops:[]};
  if(p.protocol==='TCP'){this.transportTrace.unshift({time:this.time,flow,flags:p.flags??'DATA',direction,seq:p.seq??null,ack:p.ack??null,payload:p.payload,attempt:p.attempts??null});if(this.transportTrace.length>24)this.transportTrace.pop();}
  if(!to.config.ip){p.error=`${to.name}: адрес получателя не задан`;this.drop(p,'route');return;}
  const initial=hostPath(this.project,from,to.config.ip,this.faultState());
  if(initial.error){p.error=initial.error;this.drop(p,'route');return;}this.sendFrame(p,initial.path,0);
 }
 sendFrame(p,path,index){
  if(index>=path.steps.length){this.arriveIP(p,path.target);return;}
  const step=path.steps[index],edge=this.project.edges.find(e=>e.id===step.edge);
  const key=edge.medium==='radio'?edge.id:`${edge.id}|${step.from}`;
  this.enqueue(key,p,{path,index:index+1});
 }
 atNode(p,context){if(context?.background){this.stats.backgroundBytes+=p.payload;return;}if(context?.path)this.sendFrame(p,context.path,context.index);}
 arriveIP(p,node){
  if(!EQUIPMENT[node.kind].router){if(node.config.ip!==p.dst||node.id!==p.targetID){p.error=`${node.name}: чужое IP-назначение или конфликт адресов`;this.drop(p,'route');return;}p.hops.push({node:node.name,ttl:p.ttl,local:true});this.receive(p);return;}
  if(--p.ttl<=0){p.error='TTL исчерпан: петля маршрутизации';this.drop(p,'route');return;}
  const route=chooseRoute(this.project,node,p.dst,this.faultState());
  if(!route){p.error=`${node.name}: нет маршрута с достижимым следующим узлом к ${p.dst}`;this.drop(p,'route');return;}
  p.hops.push({node:node.name,ttl:p.ttl,mac:`${route.port} → ${route.via}`});this.sendFrame(p,route.path,0);
 }
 paths(){
  if(!this.project)return{};
  const camera=nodeById(this.project,'camera'),center=nodeById(this.project,'center');
  return{up:traceIP(this.project,camera,center,this.faultState()),down:traceIP(this.project,center,camera,this.faultState()),
    sensor:this.sensorIO?traceIP(this.project,this.sensorIO,center,this.faultState()):{ok:false,error:'Датчик не подключён к контроллеру АЦП',nodes:[],edges:[]}};
 }
 snapshot(){
  if(!this.project)return{time:this.time};
  const queues=Object.fromEntries(Object.entries(this.links).map(([id,l])=>[id,{bytes:l.queue.reduce((sum,i)=>sum+i.size,0),active:l.active,rate:this.linkSpec(id).rate}]));
  const recent=this.frameDeliveries.filter(f=>f.time>this.time-3+1e-8),cmds=this.commands.filter(c=>c.born>this.time-3);
  return{time:this.time,source:sourceBudget(this.config),cost:cost(this.project),paths:this.paths(),queues,stats:{...this.stats},
    frameAge:this.lastFrame?this.time-this.lastFrame.time:null,sensorAge:this.lastTelemetry?this.time-this.lastTelemetry.born:null,
    receivedFps:recent.length/3,qualifiedFps:recent.filter(f=>f.qualified).length/3,
    commandMax:cmds.some(c=>c.accepted)?Math.max(...cmds.filter(c=>c.accepted).map(c=>c.delay)):null,
    receiptMax:cmds.some(c=>c.confirmed!==null)?Math.max(...cmds.filter(c=>c.confirmed!==null).map(c=>c.confirmed-c.born)):null,
    queuedBytes:Object.values(queues).reduce((sum,q)=>sum+q.bytes,0),reserve:this.reserve};
 }
}
export function trialProject(project,{mode='normal',edge=null}={}){
 const model=new BuilderSimulation(project);model.advance(3);
 if(mode==='break')model.setEdgeFault(edge,true);else if(mode==='fade')model.setEdgeFade(edge,true);
 model.advance(7);const readings=[];
 for(let i=0;i<5;i++){model.advance(1);const s=model.snapshot();readings.push({fps:s.receivedFps,qualifiedFps:s.qualifiedFps,sensorAge:s.sensorAge,command:s.commandMax,receipt:s.receiptMax,queue:s.queuedBytes});}
 return{mode,edge,time:model.time,cost:cost(project),stats:{...model.stats},readings,paths:model.paths(),events:model.events.slice(0,12)};
}
