import {variantSettings,contains,parseNetwork} from './ip-route-story-model-current.js';

const connected=(network,out)=>({network,next:null,out});
const route=(network,next,out)=>({network,next,out});
export function workshopScene(variant=1){
  const s=variantSettings(variant);
  const interfaces=[['R1','a',s.aGateway,s.aPrefix],['R2','b',s.bGateway,s.bPrefix],['R3','c',s.cGateway,s.cPrefix],['R1','r2',s.r1to2,30],['R2','r1',s.r2to1,30],['R1','r3',s.r1to3,30],['R3','r1',s.r3to1,30],['R2','r3',s.r2to3,30],['R3','r2',s.r3to2,30]];
  const routes={R1:[connected(s.aNetwork,'a'),connected(s.t12,'r2'),connected(s.t13,'r3')],R2:[connected(s.bNetwork,'b'),connected(s.t12,'r1'),connected(s.t23,'r3')],R3:[connected(s.cNetwork,'c'),connected(s.t13,'r1'),connected(s.t23,'r2')]};
  const neighbors={R1:[{node:'R2',ip:s.r2to1,out:'r2'},{node:'R3',ip:s.r3to1,out:'r3'}],R2:[{node:'R1',ip:s.r1to2,out:'r1'},{node:'R3',ip:s.r3to2,out:'r3'}],R3:[{node:'R1',ip:s.r1to3,out:'r1'},{node:'R2',ip:s.r2to3,out:'r2'}]};
  return {settings:s,interfaces,routes,neighbors,home:{A:'R1',B:'R2',C:'R3'},networks:[s.aNetwork,s.bNetwork,s.cNetwork,'192.168.0.0/16','0.0.0.0/0']};
}
export function packetPath(scene,routes,source,target){
  const address=scene.settings[target.toLowerCase()]??target,path=[source,scene.home[source]];
  let node=scene.home[source];
  const seen=new Set();
  for(let i=0;i<16;i++){
    if(seen.has(node))return {delivered:false,path,reason:'loop'};
    seen.add(node);
    const row=(routes[node]??[]).filter(r=>contains(r.network,address)).sort((a,b)=>parseNetwork(b.network).prefix-parseNetwork(a.network).prefix)[0];
    if(!row)return {delivered:false,path,reason:'no-route'};
    if(!row.next){
      if(scene.home[target]===node){path.push(target);return {delivered:true,path,reason:'delivered'};}
      return {delivered:false,path,reason:'wrong-lan'};
    }
    const neighbor=scene.neighbors[node].find(n=>n.ip===row.next&&n.out===row.out);
    if(!neighbor)return {delivered:false,path,reason:'unreachable-next'};
    node=neighbor.node;path.push(node);
  }
  return {delivered:false,path,reason:'loop'};
}
function exchanges(scene,routes){return ['A','B','C'].flatMap(source=>['A','B','C'].filter(target=>target!==source).map(target=>({source,target,...packetPath(scene,routes,source,target)})));}
const incomplete=()=>({complete:false,ok:false,message:'Сначала составьте всё решение, затем проверьте его целиком.'});
const failure=()=>({complete:true,ok:false,message:'Решение пока не выполняет все условия. Проверьте конфигурацию целиком, включая обратные направления.'});
export const DESIGN_LINKS=[{id:'12',nodes:['R1','R2'],cost:4},{id:'13',nodes:['R1','R3'],cost:5},{id:'23',nodes:['R2','R3'],cost:3}];
export const DESIGN_BUDGET=9;
export const DESIGN_ROUTE_LIMIT=4;
export function designScene(variant=1,links=[]){
  const scene=workshopScene(variant),built=DESIGN_LINKS.filter(link=>links.includes(link.id));
  for(const router of Object.keys(scene.routes)){
    scene.neighbors[router]=scene.neighbors[router].filter(n=>built.some(link=>link.nodes.includes(router)&&link.nodes.includes(n.node)));
    const outputs=scene.neighbors[router].map(n=>n.out);
    scene.routes[router]=scene.routes[router].filter(row=>['a','b','c'].includes(row.out)||outputs.includes(row.out));
  }
  scene.interfaces=scene.interfaces.filter(([router,out])=>['a','b','c'].includes(out)||scene.neighbors[router].some(n=>n.out===out));
  return scene;
}
export function checkDesign(project,variant=1){
  if(!project||!Array.isArray(project.links)||!Array.isArray(project.rows)||!project.links.length||!project.rows.length||project.rows.some(r=>!r?.router||!r?.network||!r?.next))return incomplete();
  const {links,rows}=project;
  if(new Set(links).size!==links.length||links.some(id=>!DESIGN_LINKS.some(link=>link.id===id))||rows.length>DESIGN_ROUTE_LIMIT)return failure();
  const cost=DESIGN_LINKS.filter(link=>links.includes(link.id)).reduce((sum,link)=>sum+link.cost,0);
  if(cost>DESIGN_BUDGET)return failure();
  const scene=designScene(variant,links),routes=structuredClone(scene.routes);
  for(const {router,network,next} of rows){
    if(!Object.hasOwn(routes,router))return failure();
    const neighbor=scene.neighbors[router]?.find(n=>n.ip===next);
    if(!scene.networks.includes(network)||!neighbor||routes[router].some(r=>r.network===network))return failure();
    routes[router].push(route(network,next,neighbor.out));
  }
  const checks=exchanges(scene,routes);
  if(checks.some(r=>!r.delivered))return failure();
  const unknowns=['A','B','C'].flatMap(source=>['203.0.113.9','192.168.250.1'].map(target=>({source,target,...packetPath(scene,routes,source,target)})));
  if(unknowns.some(r=>r.reason!=='no-route'))return failure();
  return {complete:true,ok:true,message:'Проект работает: все компьютеры обмениваются пакетами, контрольные неизвестные назначения отклоняются без циклов. Бюджет соблюдён.',checks,unknowns,cost,routeCount:rows.length};
}
export function faultRows(variant=1,caseNumber=1){
  const s=variantSettings(variant);
  const base=[{router:'R1',...route(s.bNetwork,s.r3to1,'r3')},{router:'R1',...route(s.cNetwork,s.r2to1,'r2')},
    {router:'R2',...route(s.aNetwork,s.r1to2,'r1')},{router:'R2',...route(s.cNetwork,s.r1to2,'r1')},
    {router:'R3',...route(s.aNetwork,s.r1to3,'r1')},{router:'R3',...route(s.bNetwork,s.r1to3,'r1')}];
  if(caseNumber===2){
    // Both broad routes look plausible; the more specific exceptions control the broken flows.
    base[3]= {router:'R2',...route('192.168.0.0/16',s.r3to2,'r3')};
    base[5]= {router:'R3',...route('192.168.0.0/16',s.r2to3,'r2')};
    base.push({router:'R2',...route(s.cNetwork,s.r1to2,'r1')},{router:'R3',...route(s.bNetwork,s.r1to3,'r1')});
  }
  return base;
}
function applyRows(scene,rows){const routes=structuredClone(scene.routes);for(const row of rows)routes[row.router].push({...row});return routes;}
export function faultObservations(variant=1,caseNumber=1){
  const scene=workshopScene(variant),routes=applyRows(scene,faultRows(variant,caseNumber));
  return exchanges(scene,routes).map(({source,target,delivered})=>({source,target,delivered}));
}
export function checkRepair(changes,variant=1,caseNumber=1){
  const scene=workshopScene(variant),rows=faultRows(variant,caseNumber);
  if(!Array.isArray(changes)||changes.length!==2||changes.some(r=>!r?.next))return incomplete();
  if(new Set(changes.map(r=>r.index)).size!==2)return failure();
  for(const {index,next} of changes){
    if(!Number.isInteger(index)||!rows[index]||rows[index].next===next)return failure();
    const neighbor=scene.neighbors[rows[index].router].find(n=>n.ip===next);
    if(!neighbor)return failure();
    rows[index].next=next;rows[index].out=neighbor.out;
  }
  const checks=exchanges(scene,applyRows(scene,rows));
  if(checks.some(r=>!r.delivered))return failure();
  return {complete:true,ok:true,message:'После двух исправлений все шесть направлений работают. Сохранены адреса, подключения и остальные записи.',checks};
}
