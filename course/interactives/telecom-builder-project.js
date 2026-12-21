import {ipv4, prefix, contains} from './remote-system-network.js?v=20261220-2';
import {MODES,CODINGS} from './physical-channel-model.js';
export {ipv4,prefix,contains};
export const SITES={object:{name:'Объект',km:0},relay:{name:'Промежуточная площадка',km:4},center:{name:'Диспетчерский центр',km:10}};
const eth=n=>Array.from({length:n},(_,i)=>({id:`e${i+1}`,type:'ethernet',name:`E${i+1}`}));
export const EQUIPMENT={
 camera:{name:'Камера',ports:eth(1),terminal:true,cost:0},
 sensor:{name:'Аналоговый датчик',ports:[{id:'a',type:'analog',name:'Аналог'}],terminal:true,cost:0},
 center:{name:'Приёмный центр',ports:eth(1),terminal:true,cost:0},
 io:{name:'Контроллер датчика с АЦП',ports:[...eth(1),{id:'a',type:'analog',name:'Аналог'}],cost:6,host:true},
 switch:{name:'Коммутатор Ethernet, 4 порта',ports:eth(4),cost:4,bridge:true},
 switch8:{name:'Коммутатор Ethernet, 8 портов',ports:eth(8),cost:7,bridge:true},
 router:{name:'IP-маршрутизатор, 2 порта',ports:eth(2),cost:8,router:true},
 router4:{name:'IP-маршрутизатор, 4 порта',ports:eth(4),cost:12,router:true},
 radio:{name:'Радиомодем Ethernet / RF',ports:[...eth(1),{id:'rf',type:'radio',name:'RF'}],cost:12,bridge:true},
 optical:{name:'Оптический терминал',ports:[...eth(1),{id:'f',type:'fiber',name:'Оптика'}],cost:6,bridge:true},
};
export function defaults(kind){
 const host={ip:'',prefix:24,gateway:''};
 if(kind==='camera')return{...host,width:320,fps:2,transport:'UDP',packetBytes:1000,emergencyVideo:false};
 if(kind==='center')return{...host,tcpWindow:16000,secure:true,identity:'correct'};
 if(kind==='io')return{...host,sensorHz:10,sensorBits:10,sensorBatch:1,transport:'UDP',queuePolicy:'fifo'};
 if(EQUIPMENT[kind].router)return{interfaces:Object.fromEntries(EQUIPMENT[kind].ports.map(p=>[p.id,{ip:'',prefix:24}])),routes:[],queuePolicy:'fifo'};
 if(kind==='radio')return{bandwidth:1,modulation:'16-QAM',coding:'1/2',power:18,gain:12,channel:1,resource:100,synchronized:true,queuePolicy:'fifo'};
 if(kind==='optical')return{capacity:4,queuePolicy:'fifo'};return EQUIPMENT[kind].bridge?{queuePolicy:'fifo'}:{};
}
export function createProject(){
 const specs=[['camera','object',120,200],['sensor','object',120,480],['center','center',1220,350]];
 return{version:3,nextId:1,nodes:specs.map(([kind,site,x,y])=>({id:kind,kind,name:EQUIPMENT[kind].name,site,x,y,config:defaults(kind)})),edges:[],notes:'',calculations:{load:'',radio:'',backbone:''}};
}
export const nodeById=(p,id)=>p.nodes.find(n=>n.id===id);
export const portById=(n,id)=>EQUIPMENT[n.kind].ports.find(p=>p.id===id);
export function addDevice(p,kind,site='object',position=null){
 if(!EQUIPMENT[kind]||EQUIPMENT[kind].terminal)throw new Error('Выберите оборудование из каталога.');
 if(p.nodes.length>=40)throw new Error('В прототипе доступно до 40 устройств.');
 const number=p.nextId++,height=()=>100;
 const xs=site==='object'?[340,120]:site==='relay'?[700]:[1030,1240],ys=[150,350,550,700,225,435,650,90];let spot=null;
 for(const x of xs){for(const y of ys){if(y-height(kind)/2<30||y+height(kind)/2>760)continue;if(p.nodes.every(n=>Math.abs(n.x-x)>=184||Math.abs(n.y-y)>=(height(n.kind)+height(kind))/2+4)){spot={x,y};break;}}if(spot)break;}
 const short={io:'Контроллер датчика',switch:'Коммутатор',switch8:'Коммутатор',router:'Маршрутизатор',router4:'Маршрутизатор',radio:'Радиомодем',optical:'Оптический терминал'};
 const n={id:`n${number}`,kind,site,name:`${short[kind]} ${number}`,x:position?.x??spot?.x??xs[0],y:position?.y??spot?.y??450,config:defaults(kind)};p.nodes.push(n);return n;
}
export function removeDevice(p,id){const n=nodeById(p,id);if(!n||EQUIPMENT[n.kind].terminal)throw new Error('Исходные оконечные устройства входят в техническое задание.');p.nodes=p.nodes.filter(n=>n.id!==id);p.edges=p.edges.filter(e=>e.a.node!==id&&e.b.node!==id);}
export function connectionOptions(p,fromId,toId){
 const a=nodeById(p,fromId),b=nodeById(p,toId);if(!a||!b||a===b)return[];
 const free=n=>EQUIPMENT[n.kind].ports.filter(port=>!p.edges.some(e=>[e.a,e.b].some(end=>end.node===n.id&&end.port===port.id)));
 const aa=free(a),bb=free(b),seen=new Set(),options=[];
 for(const pa of aa){const pb=bb.find(port=>port.type===pa.type);if(!pb||seen.has(pa.type))continue;if(['ethernet','analog','io'].includes(pa.type)&&a.site!==b.site)continue;seen.add(pa.type);options.push({medium:pa.type,a:{node:a.id,port:pa.id},b:{node:b.id,port:pb.id}});}
 return options;
}
export function connectDevices(p,fromId,toId,medium=null){
 const options=connectionOptions(p,fromId,toId),chosen=medium?options.find(o=>o.medium===medium):options.length===1?options[0]:null;
 if(!chosen){if(options.length>1)throw new Error('Выберите тип связи между устройствами.');throw new Error('У устройств нет свободного совместимого соединения.');}
 return connectPorts(p,chosen.a,chosen.b);
}
export function connectPorts(p,a,b){
 const na=nodeById(p,a.node),nb=nodeById(p,b.node),pa=na&&portById(na,a.port),pb=nb&&portById(nb,b.port);
 if(!pa||!pb||a.node===b.node)throw new Error('Выберите порты двух разных устройств.');
 if(pa.type!==pb.type)throw new Error('Типы портов несовместимы. Нужен соответствующий терминал или контроллер.');
 if(p.edges.some(e=>[e.a,e.b].some(v=>(v.node===a.node&&v.port===a.port)||(v.node===b.node&&v.port===b.port))))throw new Error('Порт уже занят. Сначала удалите существующее соединение.');
 const edge={id:`l${p.nextId++}`,a:{...a},b:{...b},medium:pa.type,background:pa.type==='fiber'?.5:0};p.edges.push(edge);return edge;
}
export function distance(p,e){return Math.max(.05,Math.abs(SITES[nodeById(p,e.a.node).site].km-SITES[nodeById(p,e.b.node).site].km));}
export function equipmentCost(n){const c=n.config;if(n.kind==='radio')return 12+2*c.bandwidth+c.gain/4+c.power/8;if(n.kind==='optical')return 6+c.capacity;return EQUIPMENT[n.kind].cost;}
export function cost(p){return p.nodes.reduce((v,n)=>v+equipmentCost(n),0)+p.edges.reduce((v,e)=>v+(e.medium==='fiber'?2*distance(p,e):e.medium==='ethernet'?.2:0),0);}
export function edgePhysics(p,e,{off=new Set(),fade=new Set()}={}){
 const a=nodeById(p,e.a.node),b=nodeById(p,e.b.node),d=distance(p,e),base={up:!off.has(e.id),rate:100e6,delay:.00001,distance:d,reason:''};
 if(!base.up)return{...base,reason:'Линия отключена'};
 if(['ethernet','analog','io'].includes(e.medium)&&a.site!==b.site)return{...base,up:false,reason:'Медная / аналоговая линия выходит за пределы локальной площадки'};
 if(e.medium==='fiber')return{...base,rate:Math.min(a.config.capacity,b.config.capacity)*1e6*.94,delay:d*.000005,bler:0};
 if(e.medium!=='radio')return{...base,bler:0};
 const ca=a.config,cb=b.config;
 if(['bandwidth','modulation','coding','channel'].some(k=>ca[k]!==cb[k]))return{...base,up:false,reason:'Параметры радиомодемов не согласованы'};
 if(!ca.synchronized||!cb.synchronized)return{...base,up:false,reason:'Синхронизация радиолинии не настроена'};
 if(ca.power+ca.gain>30||cb.power+cb.gain>30)return{...base,up:false,reason:'Превышен учебный предел ЭИИМ 30 дБм'};
 const loss=100+20*Math.log10(d)+(fade.has(e.id)?8:0),noise=-94+10*Math.log10(ca.bandwidth/5),gain=ca.gain+cb.gain;
 const snr=Math.min(ca.power,cb.power)+gain-loss-noise,threshold=MODES[ca.modulation].threshold+CODINGS[ca.coding].thresholdShift;
 const shared=p.edges.filter(l=>l.medium==='radio'&&nodeById(p,l.a.node).config.channel===ca.channel).length;
 const coded=ca.bandwidth*1e6*MODES[ca.modulation].bits,information=coded*CODINGS[ca.coding].rate;
 return{...base,radio:true,loss,noise,snr,threshold,margin:snr-threshold,coded,information,shared,
   rate:information*.8*Math.min(ca.resource,cb.resource)/100/shared,delay:.002+d*.0000034,
   bler:Math.min(.95,Math.max(.00001,.01*10**(-(snr-threshold)/3)))};
}
export function findIO(p,terminal,off=new Set()){
 const edge=p.edges.find(e=>!off.has(e.id)&&(e.a.node===terminal||e.b.node===terminal));if(!edge)return null;
 const n=nodeById(p,edge.a.node===terminal?edge.b.node:edge.a.node);
 return n?.kind==='io'&&edgePhysics(p,edge,{off}).up?n:null;
}
const vertex=(id,port)=>`${id}:${port}`;
export function layer2Path(p,from,port,targetIP,faults={}){
 const start=vertex(from.id,port),queue=[start],seen=new Map([[start,null]]);
 const vertexInfo=v=>{const i=v.lastIndexOf(':');return{node:nodeById(p,v.slice(0,i)),port:v.slice(i+1)};};
 const target=v=>{const{node,port}=vertexInfo(v);if(EQUIPMENT[node.kind].router)return node.config.interfaces[port]?.ip===targetIP;return ['camera','center','io'].includes(node.kind)&&node.config.ip===targetIP;};
 let end=null;
 for(let i=0;i<queue.length;i++){
  const v=queue[i];if(v!==start&&target(v)){end=v;break;}
  const{node,port:pid}=vertexInfo(v),neighbors=[];
  for(const e of p.edges){let next=null;if(vertex(e.a.node,e.a.port)===v)next=vertex(e.b.node,e.b.port);else if(vertex(e.b.node,e.b.port)===v)next=vertex(e.a.node,e.a.port);if(next&&edgePhysics(p,e,faults).up)neighbors.push({v:next,edge:e.id});}
  if(EQUIPMENT[node.kind].bridge)for(const other of EQUIPMENT[node.kind].ports)if(other.id!==pid)neighbors.push({v:vertex(node.id,other.id),edge:null});
  for(const next of neighbors)if(!seen.has(next.v)){seen.set(next.v,{previous:v,edge:next.edge});queue.push(next.v);}
 }
 if(!end)return null;
 const steps=[];let current=end;
 while(seen.get(current)){const part=seen.get(current);if(part.edge){const a=vertexInfo(part.previous),b=vertexInfo(current);steps.unshift({edge:part.edge,from:a.node.id,to:b.node.id});}current=part.previous;}
 return{steps,target:vertexInfo(end).node,targetPort:vertexInfo(end).port};
}
export function chooseRoute(p,node,destination,faults={}){
 const candidates=[];
 for(const [port,iface]of Object.entries(node.config.interfaces)){
  const cidr=prefix(`${iface.ip}/${iface.prefix}`);if(!cidr)continue;
  if(contains(`${iface.ip}/${iface.prefix}`,destination))candidates.push({length:cidr.length,metric:0,port,via:destination});
  for(const r of node.config.routes){const rp=prefix(r.prefix);if(rp&&contains(r.prefix,destination)&&contains(`${iface.ip}/${iface.prefix}`,r.via))candidates.push({length:rp.length,metric:Number(r.metric)||10,port,via:r.via});}
 }
 candidates.sort((a,b)=>b.length-a.length||a.metric-b.metric);
 for(const r of candidates){const path=layer2Path(p,node,r.port,r.via,faults);if(path)return{...r,path};}
 return null;
}
export function hostPath(p,host,destination,faults={}){
 const c=host.config,local=prefix(`${c.ip}/${c.prefix}`),ip=ipv4(c.ip);
 if(!local||ip===local.network||ip===((local.network|(~local.mask))>>>0))return{error:`${host.name}: не задан допустимый адрес интерфейса`};
 if(c.ip===destination)return{error:`${host.name}: адрес получателя совпадает с собственным IP; проверьте адресный план`};
 const direct=contains(`${c.ip}/${c.prefix}`,destination),via=direct?destination:c.gateway;
 if(!via||!contains(`${c.ip}/${c.prefix}`,via))return{error:`${host.name}: шлюз отсутствует или находится вне локальной подсети`};
 const path=layer2Path(p,host,'e1',via,faults);
 return path?{path}:{error:`${host.name}: ARP не находит ${via} в собранном канальном сегменте`};
}
export function traceIP(p,from,to,faults={}){
 if(!from||!to||ipv4(to.config.ip)===null)return{ok:false,error:'Не задан адрес получателя',nodes:[],edges:[]};
 const first=hostPath(p,from,to.config.ip,faults);if(first.error)return{ok:false,error:first.error,nodes:[from.id],edges:[]};
 const nodes=[from.id],edges=[];let path=first.path,ttl=16;
 while(path){edges.push(...path.steps.map(s=>s.edge));nodes.push(...path.steps.map(s=>s.to));const n=path.target;
  if(n.id===to.id)return{ok:true,nodes,edges};
  if(!EQUIPMENT[n.kind].router)return{ok:false,error:`${n.name}: IP-пакет пришёл чужому конечному узлу`,nodes,edges};
  if(--ttl<=0)return{ok:false,error:'TTL исчерпан: петля маршрутизации',nodes,edges};
  const r=chooseRoute(p,n,to.config.ip,faults);if(!r)return{ok:false,error:`${n.name}: нет маршрута с достижимым следующим узлом к ${to.config.ip}`,nodes,edges};path=r.path;
 }
}
export function validateProject(raw){
 if(!raw||raw.version!==3||!Array.isArray(raw.nodes)||raw.nodes.length>40||!Array.isArray(raw.edges)||raw.edges.length>100)throw new Error('Нужен проект конструктора версии 3.');
 const p=createProject(),ids=new Set();p.nodes=[];
 for(const original of raw.nodes){if(!original||!EQUIPMENT[original.kind]||typeof original.id!=='string'||!/^[a-zA-Z0-9_-]{1,32}$/.test(original.id)||ids.has(original.id)||!SITES[original.site])throw new Error('Некорректное устройство.');
  if(EQUIPMENT[original.kind].terminal&&(original.id!==original.kind||original.site!==(original.kind==='center'?'center':'object')))throw new Error('Оконечные устройства технического задания должны оставаться на своих площадках.');ids.add(original.id);
  const n={...original,name:String(original.name).slice(0,100),x:Math.max(90,Math.min(1310,Number(original.x)||90)),y:Math.max(60,Math.min(710,Number(original.y)||60)),config:{...defaults(original.kind),...original.config}};
  if(EQUIPMENT[n.kind].router){if(!n.config.interfaces||!Array.isArray(n.config.routes)||n.config.routes.length>24)throw new Error('Некорректная таблица маршрутов.');n.config.interfaces=Object.fromEntries(EQUIPMENT[n.kind].ports.map(port=>[port.id,{ip:String(n.config.interfaces[port.id]?.ip??''),prefix:Number(n.config.interfaces[port.id]?.prefix??24)}]));n.config.routes=n.config.routes.map(r=>({prefix:String(r.prefix??''),via:String(r.via??''),metric:Number(r.metric)||10}));}
  for(const [key,value]of Object.entries(defaults(n.kind))){if(typeof value==='number'){if(!Number.isFinite(Number(n.config[key])))throw new Error('Некорректное числовое значение.');n.config[key]=Number(n.config[key]);}else if(typeof value==='string')n.config[key]=String(n.config[key]).slice(0,100);else if(typeof value==='boolean')n.config[key]=Boolean(n.config[key]);}
  const allowed={width:[160,320],fps:[1,2,5],sensorHz:[2,10,20],sensorBits:[8,10,12],sensorBatch:[1,5],transport:['UDP','TCP'],commandTransport:['UDP','TCP'],packetBytes:[200,1000,1400],tcpWindow:[4000,16000,64000],identity:['correct','wrong'],queuePolicy:['fifo','priority']};
  for(const [key,values]of Object.entries(allowed))if(Object.hasOwn(n.config,key)&&!values.includes(n.config[key]))throw new Error('Параметр отсутствует в паспорте оборудования.');
  if(n.kind==='radio'&&(!MODES[n.config.modulation]||!CODINGS[n.config.coding]||![.1,.5,1,2].includes(n.config.bandwidth)||![8,12,16,18,20].includes(n.config.power)||![0,4,12,18].includes(n.config.gain)||![1,2,3].includes(n.config.channel)||![50,80,100].includes(n.config.resource)))throw new Error('Некорректный паспорт радиомодема.');
  if(n.kind==='optical'&&![2,4,8].includes(n.config.capacity))throw new Error('Некорректный оптический терминал.');p.nodes.push(n);
 }
 for(const id of ['camera','sensor','center'])if(!p.nodes.some(n=>n.id===id&&n.kind===id))throw new Error('Отсутствует устройство технического задания.');
 p.nextId=Math.max(Number(raw.nextId)||1,...p.nodes.map(n=>Number(n.id.slice(1))||0),...raw.edges.map(e=>Number(String(e?.id).slice(1))||0))+1;
 for(const e of raw.edges){if(!e?.a||!e.b)throw new Error('Некорректная линия.');const added=connectPorts(p,e.a,e.b);if(typeof e.id!=='string'||!/^[a-zA-Z0-9_-]{1,32}$/.test(e.id)||p.edges.slice(0,-1).some(l=>l.id===e.id))throw new Error('Некорректная линия.');added.id=e.id;added.background=[0,.5,1.2].includes(Number(e.background))?Number(e.background):0;}
 p.notes=String(raw.notes??'').slice(0,20000);p.calculations={load:String(raw.calculations?.load??'').slice(0,1000),radio:String(raw.calculations?.radio??'').slice(0,1000),backbone:String(raw.calculations?.backbone??'').slice(0,1000)};return p;
}
