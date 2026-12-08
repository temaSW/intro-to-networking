export const VARIANT_COUNT=8;
export const STAGE_COUNT=6;
export function ipv4(text){const p=String(text).split('.');return p.length===4&&p.every(x=>/^\d{1,3}$/.test(x)&&Number(x)<=255)?p.reduce((n,x)=>n*256+Number(x),0):null;}
export function parseNetwork(text){const pieces=String(text).split('/');if(pieces.length!==2||!/^\d+$/.test(pieces[1]))return null;const address=ipv4(pieces[0]),prefix=Number(pieces[1]);if(address===null||prefix>32)return null;const size=2**(32-prefix);if(address%size!==0)return null;return {address,prefix,size};}
export function contains(network,address){const n=parseNetwork(network),a=ipv4(address);return !!n&&a!==null&&Math.floor(a/n.size)===n.address/n.size;}
function networkOf(address,prefix){const n=ipv4(address),size=2**(32-prefix),base=Math.floor(n/size)*size;return [24,16,8,0].map(shift=>Math.floor(base/2**shift)%256).join('.')+'/'+prefix;}
function firstAddress(network){const n=parseNetwork(network).address+1;return [24,16,8,0].map(shift=>Math.floor(n/2**shift)%256).join('.');}
export function variantSettings(number=1){
  const parsed=Number(number),v=Number.isInteger(parsed)&&parsed>=1&&parsed<=8?parsed:1,k=v-1;
  const aPrefix=[24,25,26,24,25,26,24,25][k],bPrefix=[24,26,25,26,24,25,26,24][k],cPrefix=[24,26,25,27,26,24,25,27][k];
  const a=`192.168.${10+k*4}.${[10,20,40,50,70,80,100,110][k]}`,b=`192.168.${20+k*4}.${[10,70,130,150,180,90,200,40][k]}`,c=`192.168.${30+k*4}.70`;
  const aNetwork=networkOf(a,aPrefix),bNetwork=networkOf(b,bPrefix),cNetwork=networkOf(c,cPrefix);
  return {variant:v,a,b,c,aPrefix,bPrefix,cPrefix,aNetwork,bNetwork,cNetwork,aGateway:firstAddress(aNetwork),bGateway:firstAddress(bNetwork),cGateway:`192.168.${30+k*4}.65`,r1to2:`10.${k}.0.1`,r2to1:`10.${k}.0.2`,r1to3:`10.${k}.1.1`,r3to1:`10.${k}.1.2`,r3to2:`10.${k}.2.1`,r2to3:`10.${k}.2.2`,t12:`10.${k}.0.0/30`,t13:`10.${k}.1.0/30`,t23:`10.${k}.2.0/30`};
}
export function sceneSettings(variant=1,step=1){
  const s=variantSettings(variant),stage=Number.isInteger(Number(step))&&Number(step)>=1&&Number(step)<=STAGE_COUNT?Number(step):1;
  const connected=(network,out)=>({network,next:null,out}),route=(network,next,out)=>({network,next,out});
  const routes={R1:[connected(s.aNetwork,'a'),connected(s.t12,'r2')],R2:[connected(s.bNetwork,'b'),connected(s.t12,'r1'),route(s.aNetwork,s.r1to2,'r1')]};
  const interfaces=[['A','a',s.a,s.aPrefix],['R1','a',s.aGateway,s.aPrefix],['R1','r2',s.r1to2,30],['R2','r1',s.r2to1,30],['R2','b',s.bGateway,s.bPrefix],['B','b',s.b,s.bPrefix]];
  if(stage>=2){routes.R1.push(route(s.bNetwork,s.r2to1,'r2'));routes.R2.unshift(connected(s.cNetwork,'c'));interfaces.push(['R2','c',s.cGateway,s.cPrefix],['C','c',s.c,s.cPrefix]);}
  if(stage>=3){
    routes.R1.push(route(s.cNetwork,s.r2to1,'r2'),connected(s.t13,'r3'));routes.R2.unshift(connected(s.t23,'r3'));
    routes.R3=[connected(s.t13,'r1'),connected(s.t23,'r2'),route(s.bNetwork,s.r2to3,'r2'),route(s.cNetwork,s.r2to3,'r2'),route(s.aNetwork,s.r1to3,'r1')];
    interfaces.push(['R1','r3',s.r1to3,30],['R3','r1',s.r3to1,30],['R3','r2',s.r3to2,30],['R2','r3',s.r2to3,30]);
  }
  if(stage===4){
    routes.R1.find(r=>r.network===s.bNetwork).next=s.r3to1;
    routes.R1.find(r=>r.network===s.bNetwork).out='r3';
    routes.R2=routes.R2.filter(r=>r.network!==s.aNetwork);
  }
  if(stage>=5){
    routes.R1=routes.R1.filter(r=>![s.bNetwork,s.cNetwork].includes(r.network));
    routes.R1.push(route('192.168.0.0/16',s.r2to1,'r2'));
  }
  if(stage===6){
    routes.R1.push(route(s.bNetwork,s.r3to1,'r3'));
    const back=routes.R2.find(r=>r.network===s.aNetwork);back.next=s.r3to2;back.out='r3';
  }
  const target=stage===2||stage===6?'C':'B';
  return {settings:s,stage,routes,interfaces,target,hasC:stage>=2,hasR3:stage>=3,failedDirect:stage===6,
    editRouter:stage===4?'R2':'R1',networkFixed:stage===3||stage===6,
    targetNetwork:stage===4?s.aNetwork:stage===6?'192.168.0.0/16':target==='C'?s.cNetwork:s.bNetwork};
}
function trace(scene,source,target,routes){
  const s=scene.settings,destination=s[target.toLowerCase()],owners=Object.fromEntries(scene.interfaces.map(([node,,ip])=>[ip,node]));
  let node=source,ttl=12;const path=[node];
  for(let i=0;i<16;i++){
    if(node===target)return {delivered:true,path};
    if(node==='A'||node==='B'||node==='C'){
      if(node!==source)return {delivered:false,path};
      node=node==='A'?'R1':'R2';path.push(node);continue;
    }
    if(ttl--<=1)return {delivered:false,path};
    const row=(routes[node]??[]).filter(r=>contains(r.network,destination)).sort((a,b)=>parseNetwork(b.network).prefix-parseNetwork(a.network).prefix)[0];
    if(!row)return {delivered:false,path};
    if(!row.next)node=target;
    else {
      const local=scene.interfaces.find(([n,out])=>n===node&&out===row.out);
      if(!local||!contains(networkOf(local[2],local[3]),row.next)||owners[row.next]===node||!owners[row.next])return {delivered:false,path};
      const neighbor=owners[row.next];
      if(scene.failedDirect&&[node,neighbor].sort().join(' ')==='R1 R2')return {delivered:false,path};
      node=neighbor;
    }
    path.push(node);
  }
  return {delivered:false,path};
}
export function checkChange(step,answers,variant=1){
  const scene=sceneSettings(variant,step),s=scene.settings,network=scene.networkFixed?scene.targetNetwork:String(answers.network??'').trim(),next=String(answers.next??'').trim();
  const errors={};
  if(!network)errors.network='Введите сеть назначения в формате адрес/префикс.';
  else if(!parseNetwork(network))errors.network=/^\d{1,3}(?:\.\d{1,3}){3}\/\d+$/.test(network)&&ipv4(network.split('/')[0])!==null&&Number(network.split('/')[1])<=32?'Укажите адрес начала блока: биты узла после префикса должны быть нулевыми.':'Нужны IPv4-адрес и префикс от 0 до 32 через /.';
  else if(network!==scene.targetNetwork)errors.network='Укажите адрес начала сети назначения с её префиксом. Адрес компьютера и общая запись не заменяют требуемую сеть.';
  if(!next)errors.next='Введите IP следующего узла.';
  else if(ipv4(next)===null)errors.next='Нужен IPv4-адрес из четырёх чисел от 0 до 255, без /префикса.';
  const failure=(message,field='next')=>({complete:Boolean(network&&next),ok:false,message:'Проверьте отмеченные поля.',errors:{[field]:message}});
  if(Object.keys(errors).length)return {complete:Boolean(network&&next),ok:false,message:'Проверьте отмеченные поля.',errors};
  const neighbors=scene.editRouter==='R2'?[{ip:s.r1to2,out:'r1'},{ip:s.r3to2,out:'r3'}]:[{ip:s.r2to1,out:'r2'},...(scene.hasR3?[{ip:s.r3to1,out:'r3'}]:[])],neighbor=neighbors.find(n=>n.ip===next);
  if(!neighbor)return failure('Следующий узел — адрес соседнего маршрутизатора на общей линии. Не указывайте свой интерфейс или конечный компьютер.');
  if(scene.failedDirect&&neighbor.out==='r2')return failure('Прямая линия R1–R2 отключена. Выберите соседа на работающей резервной линии.');
  const routes=structuredClone(scene.routes);
  if(scene.networkFixed){const row=routes[scene.editRouter].find(r=>r.network===scene.targetNetwork);row.next=next;row.out=neighbor.out;}
  else routes[scene.editRouter].push({network,next,out:neighbor.out});
  const forward=trace(scene,'A',scene.target,routes),reverse=trace(scene,scene.target,'A',routes);
  if(!forward.delivered||!reverse.delivered)return failure('Проверьте путь запроса и обратный маршрут: пакет должен достигать получателя и возвращаться к A.');
  if(scene.stage>=3&&forward.path.join(' ')!==`A R1 R3 R2 ${scene.target}`)return failure('Связь есть, но путь запроса не соответствует условию: он должен проходить через R3.');
  if(scene.stage===4&&reverse.path.join(' ')!=='B R2 R1 A')return failure('Ответ должен идти от R2 напрямую к R1. Проверьте следующий узел обратного маршрута.');
  const exchanges=[];
  if(scene.stage>=5){
    const other=scene.stage===5?'C':'B',f=trace(scene,'A',other,routes),r=trace(scene,other,'A',routes);
    if(!f.delivered||!r.delivered||f.path.join(' ')!==(scene.stage===5?'A R1 R2 C':'A R1 R3 R2 B'))return failure('Проверьте второй поток: более конкретная запись должна направлять B через R3, а общая — сохранять требуемый путь к C.');
    exchanges.push({target:other,forward:f.path,reverse:r.path});
  }
  return {complete:true,ok:true,message:scene.stage>=5?'Обмен с B и C проверен в обе стороны.':'Компьютеры обмениваются пакетами в обе стороны.',forward:forward.path,reverse:reverse.path,exchanges};
}
