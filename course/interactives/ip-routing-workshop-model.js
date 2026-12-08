import {variantSettings,contains,parseNetwork,ipv4} from './ip-route-story-model.js';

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
const incomplete=(message='Сначала составьте всё решение, затем проверьте его целиком.',errors={})=>({complete:false,ok:false,message,errors});
const failure=(message='Решение пока не выполняет все условия. Проверьте конфигурацию целиком, включая обратные направления.',errors={})=>({complete:true,ok:false,message,errors});
function pathHint(c){
  const node=c.path.at(-1),direction=`${c.source} → ${c.target}`;
  if(c.reason==='loop')return `${direction}: пакет возвращается на ${node} и попадает в цикл. Проверьте следующие узлы и наиболее конкретные подходящие записи на этом пути.`;
  if(c.reason==='no-route')return `${direction}: на ${node} нет подходящего маршрута. Проверьте сеть назначения и маршрут в обратную сторону.`;
  return `${direction}: доставка останавливается на ${node}. Проверьте доступность следующего узла по построенной линии.`;
}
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
  if(!project||!Array.isArray(project.links)||!Array.isArray(project.rows))return incomplete();
  const {links,rows}=project,errors={};
  rows.forEach((r,i)=>{if(!r?.network)errors[`${i}:network`]='Выберите сеть назначения.';if(!r?.next)errors[`${i}:next`]='Выберите следующий узел.';});
  if(!links.length)return incomplete('Выберите линии, связывающие все три площадки.');
  if(!rows.length)return incomplete('Добавьте статические маршруты к удалённым сетям.');
  if(Object.keys(errors).length)return incomplete('Заполните отмеченные поля маршрутов.',errors);
  if(new Set(links).size!==links.length||links.some(id=>!DESIGN_LINKS.some(link=>link.id===id)))return failure('Проверьте выбранные линии: каждая линия учитывается один раз.');
  if(rows.length>DESIGN_ROUTE_LIMIT)return failure('Превышено допустимое число статических записей. Сравните отдельные маршруты с маршрутом по умолчанию.');
  const cost=DESIGN_LINKS.filter(link=>links.includes(link.id)).reduce((sum,link)=>sum+link.cost,0);
  if(cost>DESIGN_BUDGET)return failure(`Стоимость линий ${cost} превышает бюджет ${DESIGN_BUDGET}. Для связности трёх площадок достаточно двух линий.`);
  const scene=designScene(variant,links),routes=structuredClone(scene.routes);
  for(const [i,{router,network,next}] of rows.entries()){
    if(!Object.hasOwn(routes,router))return failure('Неизвестный маршрутизатор.');
    const neighbor=scene.neighbors[router]?.find(n=>n.ip===next);
    if(!scene.networks.includes(network))errors[`${i}:network`]='Выберите допустимую сеть назначения.';
    else if(routes[router].some(r=>r.network===network))errors[`${i}:network`]='Эта сеть уже есть в таблице, в том числе среди подключённых. Не дублируйте запись.';
    if(!neighbor)errors[`${i}:next`]='До этого соседа нет построенной линии. Выберите соседа на работающем соединении или измените набор линий.';
    if(Object.keys(errors).length)return failure('Проверьте отмеченные поля маршрута.',errors);
    routes[router].push(route(network,next,neighbor.out));
  }
  const checks=exchanges(scene,routes);
  if(checks.some(r=>!r.delivered))return failure(pathHint(checks.find(r=>!r.delivered)));
  const unknowns=['A','B','C'].flatMap(source=>['203.0.113.9','192.168.250.1'].map(target=>({source,target,...packetPath(scene,routes,source,target)})));
  if(unknowns.some(r=>r.reason!=='no-route'))return failure('Неизвестное назначение не отклоняется без маршрута. Проверьте, не пересылают ли общие маршруты пакет друг другу по кругу.');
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
  if(!Array.isArray(changes)||changes.length!==2||changes.some(r=>!r||typeof r!=='object'))return incomplete('Выберите ровно две записи для исправления.');
  const errors={};
  if(new Set(changes.map(r=>r.index)).size!==2)return failure('Нужно изменить две разные записи.');
  for(const {index,next:rawNext} of changes){
    if(!Number.isInteger(index)||!rows[index])return failure('Выберите существующие записи маршрутизации.');
    const next=String(rawNext??'').trim();
    if(!next)errors[index]='Введите IP нового следующего узла.';
    else if(ipv4(next)===null)errors[index]='Нужен IPv4-адрес из четырёх чисел от 0 до 255, без /префикса.';
    else if(rows[index].next===next)errors[index]='Следующий узел не изменён. Введите новый адрес или выберите другую запись.';
    const neighbor=scene.neighbors[rows[index].router].find(n=>n.ip===next);
    if(!errors[index]&&!neighbor)errors[index]='Укажите адрес соседнего маршрутизатора на общей линии, а не свой интерфейс или адрес компьютера.';
    if(!errors[index]){rows[index].next=next;rows[index].out=neighbor.out;}
  }
  if(Object.keys(errors).length)return {complete:changes.every(r=>String(r.next??'').trim()),ok:false,message:'Проверьте отмеченные поля.',errors};
  const checks=exchanges(scene,applyRows(scene,rows));
  if(checks.some(r=>!r.delivered))return failure(pathHint(checks.find(r=>!r.delivered)));
  return {complete:true,ok:true,message:'После двух исправлений все шесть направлений работают. Сохранены адреса, подключения и остальные записи.',checks};
}
