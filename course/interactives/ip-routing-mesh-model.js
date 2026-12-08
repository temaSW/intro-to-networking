import {variantSettings} from './ip-route-story-model.js';

export const MESH_NODES=['R1','R2','R3','R4','R5'];
export const MESH_EDGES=['12','13','23','24','25','35','45'];

export function meshScene(variant=1,failed=null){
  const s=variantSettings(variant),links=MESH_EDGES.map(id=>({id,a:`R${id[0]}`,b:`R${id[1]}`,network:`10.${s.variant-1}.${id}.0/30`,ipA:`10.${s.variant-1}.${id}.1`,ipB:`10.${s.variant-1}.${id}.2`,failed:id===failed}));
  const neighbors=Object.fromEntries(MESH_NODES.map(n=>[n,[]]));
  for(const link of links)if(!link.failed){neighbors[link.a].push({node:link.b,ip:link.ipB,local:link.ipA});neighbors[link.b].push({node:link.a,ip:link.ipA,local:link.ipB});}
  return {settings:s,links,neighbors,home:{A:'R1',B:'R5'},networks:{A:s.aNetwork,B:s.bNetwork},failed};
}

export function meshPath(answers,source,target,variant=1,failed=null){
  const scene=meshScene(variant,failed),path=[source],seen=new Set();let node=source;
  for(let i=0;i<8;i++){
    if(node===scene.home[target])return {delivered:true,path:[...path,target],reason:'delivered'};
    if(seen.has(node))return {delivered:false,path,reason:'loop'};
    seen.add(node);
    const neighbor=scene.neighbors[node]?.find(n=>n.node===answers?.[node]?.[target]);
    if(!neighbor)return {delivered:false,path,reason:'no-usable-next'};
    node=neighbor.node;path.push(node);
  }
  return {delivered:false,path,reason:'loop'};
}

export function checkMesh(answers,variant=1,failed=null){
  if(failed!==null&&!MESH_EDGES.includes(failed))return {complete:true,ok:false,message:'Неизвестная линия отказа.'};
  const scene=meshScene(variant,failed),needed=MESH_NODES.flatMap(node=>['A','B'].filter(target=>scene.home[target]!==node).map(target=>({node,target})));
  const errors={};let complete=true;
  for(const {node,target} of needed){
    const next=answers?.[node]?.[target],key=`${node}:${target}`;
    if(!next){errors[key]='Выберите соседа для этого направления.';complete=false;}
    else if(!scene.neighbors[node].some(n=>n.node===next))errors[key]='Выбранный сосед недоступен: проверьте, есть ли линия и не отключена ли она.';
  }
  if(Object.keys(errors).length)return {complete,ok:false,message:'Проверьте отмеченные направления.',errors};
  const checks=needed.map(({node,target})=>({node,target,...meshPath(answers,node,target,variant,failed)}));
  for(const c of checks.filter(c=>!c.delivered)){
    const node=c.path.at(-1),start=c.path.indexOf(node);
    for(const n of c.path.slice(start,-1))errors[`${n}:${c.target}`]=`Путь к сети ${c.target} попадает в цикл. Проверьте следующие узлы на замкнутом участке.`;
  }
  if(Object.keys(errors).length)return {complete:true,ok:false,message:'Отмеченные направления образуют цикл. Проследите путь отдельно к каждой LAN, включая обратное направление.',errors};
  const forward=meshPath(answers,'R1','B',variant,failed),reverse=meshPath(answers,'R5','A',variant,failed);
  return {complete:true,ok:true,message:failed?'Обход работает: все маршрутизаторы достигают обеих LAN, обмен A ↔ B восстановлен.':'Проект работает: все маршрутизаторы достигают обеих LAN, A и B обмениваются пакетами.',checks,forward:['A',...forward.path],reverse:['B',...reverse.path]};
}

export function chooseMeshFailure(answers,variant=1){
  const result=checkMesh(answers,variant);if(!result.ok)return null;
  const used=new Set();
  for(const path of [result.forward,result.reverse])for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i];if(MESH_NODES.includes(a)&&MESH_NODES.includes(b))used.add([a.slice(1),b.slice(1)].sort().join(''));
  }
  const candidates=MESH_EDGES.filter(id=>used.has(id));
  return candidates[(meshScene(variant).settings.variant-1)%candidates.length]??null;
}
