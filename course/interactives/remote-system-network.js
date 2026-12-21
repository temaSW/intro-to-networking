export const DEFAULT_ROUTES = Object.freeze([
  {node:'R1',prefix:'192.168.20.0/24',via:'10.0.13.2',metric:10},
  {node:'R1',prefix:'192.168.20.0/24',via:'10.0.12.2',metric:20},
  {node:'R2',prefix:'192.168.10.0/24',via:'10.0.12.1',metric:10},
  {node:'R2',prefix:'192.168.20.0/24',via:'10.0.23.2',metric:10},
  {node:'R3',prefix:'192.168.10.0/24',via:'10.0.13.1',metric:10},
  {node:'R3',prefix:'192.168.10.0/24',via:'10.0.23.1',metric:20},
]);
export const LINKS = Object.freeze({
  main:{a:'R1',b:'R3',ipA:'10.0.13.1',ipB:'10.0.13.2'},
  west:{a:'R1',b:'R2',ipA:'10.0.12.1',ipB:'10.0.12.2'},
  east:{a:'R2',b:'R3',ipA:'10.0.23.1',ipB:'10.0.23.2'},
});
export function ipv4(text) {
  if(typeof text!=='string' || !/^\d{1,3}(\.\d{1,3}){3}$/.test(text)) return null;
  const parts=text.split('.').map(Number);
  if(parts.some(n=>n>255)) return null;
  return parts.reduce((value,n)=>value*256+n,0)>>>0;
}
export function prefix(text) {
  if(typeof text!=='string') return null;
  const [address,bits,...extra]=text.split('/'), ip=ipv4(address), length=Number(bits);
  if(extra.length || bits===undefined || !/^\d{1,2}$/.test(bits) || ip===null || length<0 || length>32) return null;
  const mask=length===0?0:(0xffffffff<<(32-length))>>>0;
  return {ip,length,mask,network:(ip&mask)>>>0};
}
export function contains(cidr,address) {
  const p=prefix(cidr),ip=ipv4(address);
  return !!p && ip!==null && ((ip&p.mask)>>>0)===p.network;
}
export function hostValid(address,bits,network) {
  const p=prefix(`${address}/${bits}`),ip=ipv4(address);
  return !!p && contains(network,address) && ip!==p.network && ip!==((p.network|(~p.mask))>>>0);
}
export function endpointError(c,direction) {
  const up=direction==='up',address=up?c.objectIP:c.serverIP,other=up?c.serverIP:c.objectIP;
  const bits=up?c.objectMask:c.serverMask,gw=up?c.objectGateway:c.serverGateway;
  if(!hostValid(address,bits,up?'192.168.10.0/24':'192.168.20.0/24')) return 'Неверный адрес узла или адрес сети/broadcast';
  if(contains(`${address}/${bits}`,other)) return 'ARP: удалённый адрес ошибочно считается локальным';
  if(gw!==(up?'192.168.10.1':'192.168.20.1') || !contains(`${address}/${bits}`,gw)) return 'ARP: шлюз недоступен в локальной сети';
  return null;
}
export function nextHop(node,destination,routes,available) {
  const candidates=[];
  for(const [index,r] of routes.entries()) {
    const p=prefix(r.prefix);
    if(r.node!==node || !p || !contains(r.prefix,destination)) continue;
    for(const [link,edge] of Object.entries(LINKS)) {
      const neighbor=edge.a===node?edge.b:edge.b===node?edge.a:null;
      const neighborIP=edge.a===node?edge.ipB:edge.ipA;
      if(neighbor && r.via===neighborIP && available(link)) candidates.push({link,neighbor,via:r.via,length:p.length,metric:Number(r.metric)||0,index});
    }
  }
  candidates.sort((a,b)=>b.length-a.length||a.metric-b.metric||a.index-b.index);
  return candidates[0]??null;
}
export function routeTrace(c,routes,direction,available) {
  const error=endpointError(c,direction);
  if(error) return {ok:false,error,hops:[]};
  const target=direction==='up'?'R3':'R1',dst=direction==='up'?c.serverIP:c.objectIP;
  let node=direction==='up'?'R1':'R3',ttl=c.ttl;
  const hops=[];
  while(true) {
    if(--ttl<=0) return {ok:false,error:'TTL исчерпан',hops};
    if(node===target) return {ok:true,hops:[...hops,{node,local:true,ttl}],dst};
    const next=nextHop(node,dst,routes,available);
    if(!next) return {ok:false,error:`${node}: нет доступного маршрута к ${dst}`,hops};
    hops.push({node,...next,ttl});node=next.neighbor;
  }
}
