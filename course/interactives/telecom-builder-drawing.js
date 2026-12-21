import {EQUIPMENT,nodeById} from './telecom-builder-project.js?v=6';
export const deviceHeight=n=>100;
export function portPosition(n,pid){
 const ports=EQUIPMENT[n.kind].ports,index=ports.findIndex(p=>p.id===pid),h=deviceHeight(n);let right,order;
 if(EQUIPMENT[n.kind].terminal){right=n.kind!=='center';order=0;}
 else if(n.kind==='io'){right=pid==='e1';order=0;}
 else{const half=Math.ceil(ports.length/2);right=index>=half;order=index%half;}
 const count=EQUIPMENT[n.kind].terminal||n.kind==='io'?1:Math.ceil(ports.length/2);
 return{x:n.x+(right?70:-70),y:n.y+(order-(count-1)/2)*16,right};
}
export function deviceGlyph(kind){
 const glyphs={
  camera:'<path class="dg-body" d="M8 12H24L29 17V25H7V14Z"/><path class="dg-shade" d="M9 10H25V14H7Z"/><circle cx="23" cy="19" r="3"/><path d="M10 26V29H19M14 25V29M7 17H3V22H7"/>',
  sensor:'<circle class="dg-body" cx="16" cy="12" r="9"/><path d="M11 16L19 8M16 21V27M12 27H20M8 9L10 10M16 5V7M23 10L21 11"/><circle cx="16" cy="12" r="1.5"/>',
  center:'<rect class="dg-body" x="2" y="7" width="19" height="15" rx="1"/><path d="M4 19H19M11 22V27M6 27H17M6 15L9 12L12 15L16 10"/><path class="dg-shade" d="M25 5H31V27H25Z"/><path d="M27 9H29M27 12H29M27 24H29"/>',
  io:'<rect class="dg-body" x="7" y="5" width="19" height="23" rx="2"/><path class="dg-shade" d="M7 5H26V10H7Z"/><path d="M11 14H22M11 18H16M11 22H22M3 9H7M3 15H7M3 22H7M26 16H30"/><circle cx="21" cy="18" r="1"/>',
  switch:'<path class="dg-body" d="M2 14L7 9H27L31 14V25H2Z"/><path class="dg-shade" d="M2 14H31L27 9H7Z"/><path d="M6 19H9V22H6ZM12 19H15V22H12ZM18 19H21V22H18ZM24 19H27V22H24Z"/>',
  router:'<ellipse class="dg-shade" cx="16" cy="22" rx="13" ry="6"/><path class="dg-body" d="M3 12V22C3 30 29 30 29 22V12"/><ellipse class="dg-body" cx="16" cy="12" rx="13" ry="7"/><path d="M16 7V17M11 10L16 7L21 10M11 14L16 17L21 14M7 12H25"/>',
  radio:'<path class="dg-body" d="M8 5C5 15 11 22 21 23L8 5Z"/><path d="M14 14L24 8M16 22V28M10 28H23M23 4C29 8 31 14 29 19M23 9C26 12 27 15 26 18"/><circle cx="23" cy="9" r="1"/>',
  optical:'<path class="dg-body" d="M3 13L7 9H27L30 13V25H3Z"/><path class="dg-shade" d="M3 13H30L27 9H7Z"/><path d="M8 18V22H13V18ZM19 18V22H24V18ZM9 20H4M24 20H29"/><circle cx="16" cy="18" r=".8"/>',
 };
 return `<g class="device-glyph" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${glyphs[kind==='router4'?'router':kind==='switch8'?'switch':kind]??glyphs.io}</g>`;
}
class Heap{
 constructor(){this.a=[];}
 push(v){const a=this.a;let i=a.length;a.push(v);while(i){const p=(i-1)>>1;if(a[p].f<=v.f)break;a[i]=a[p];i=p;}a[i]=v;}
 pop(){const a=this.a,v=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let j=i*2+1;if(j+1<a.length&&a[j+1].f<a[j].f)j++;if(a[j].f>=last.f)break;a[i]=a[j];i=j;}a[i]=last;}return v;}
 get length(){return this.a.length;}
}
const simplify=points=>points.filter((p,i)=>!i||p.x!==points[i-1].x||p.y!==points[i-1].y).filter((p,i,a)=>i===0||i===a.length-1||!((a[i-1].x===p.x&&p.x===a[i+1].x)||(a[i-1].y===p.y&&p.y===a[i+1].y)));
export function orthogonalWire(project,edge,fast=false,occupied=new Set()){
 const a=portPosition(nodeById(project,edge.a.node),edge.a.port),b=portPosition(nodeById(project,edge.b.node),edge.b.port);
 const start={x:Math.round((a.x+(a.right?20:-20))/10),y:Math.round(a.y/10)},end={x:Math.round((b.x+(b.right?20:-20))/10),y:Math.round(b.y/10)};
 const lead=[a,{x:start.x*10,y:a.y},{x:start.x*10,y:start.y*10}],tail=[{x:end.x*10,y:end.y*10},{x:end.x*10,y:b.y},b];
 if(fast)return simplify([a,{x:start.x*10,y:a.y},{x:start.x*10,y:b.y},b]);
 const boxes=project.nodes.map(n=>({l:n.x-84,r:n.x+84,t:n.y-deviceHeight(n)/2-8,b:n.y+deviceHeight(n)/2+8}));
 const blocked=(x,y)=>(x<1||x>139||y<5||y>76)||boxes.some(r=>x*10>r.l&&x*10<r.r&&y*10>r.t&&y*10<r.b);
 const heap=new Heap(),costs=new Map(),heuristic=(x,y)=>(Math.abs(x-end.x)+Math.abs(y-end.y))*10;
 const first={...start,dir:-1,g:0,f:heuristic(start.x,start.y),parent:null};heap.push(first);let found=null,guard=0;
 while(heap.length&&guard++<30000){const c=heap.pop();if(c.x===end.x&&c.y===end.y){found=c;break;}
  for(const [dir,[dx,dy]]of [[1,0],[0,1],[-1,0],[0,-1]].entries()){
   const x=c.x+dx,y=c.y+dy;if((x!==end.x||y!==end.y)&&blocked(x,y))continue;
   const g=c.g+10+(c.dir!==-1&&c.dir!==dir?18:0)+(occupied.has(`${x},${y}`)?45:0),key=`${x},${y},${dir}`;
   if((costs.get(key)??Infinity)<=g)continue;costs.set(key,g);heap.push({x,y,dir,g,f:g+heuristic(x,y),parent:c});
  }
 }
 if(!found){const lane=Math.min(750,Math.max(a.y,b.y)+80);return simplify([a,{x:start.x*10,y:a.y},{x:start.x*10,y:lane},{x:end.x*10,y:lane},{x:end.x*10,y:b.y},b]);}
 const middle=[];for(let c=found;c;c=c.parent)middle.unshift({x:c.x*10,y:c.y*10});
 return simplify([...lead,...middle,...tail]);
}
export const wirePath=points=>points.map((p,i)=>`${i?'L':'M'}${p.x} ${p.y}`).join('');
export function pointAlong(points,fraction){
 const lengths=points.slice(1).map((p,i)=>Math.abs(p.x-points[i].x)+Math.abs(p.y-points[i].y));let distance=lengths.reduce((a,b)=>a+b,0)*Math.max(0,Math.min(1,fraction));
 for(let i=0;i<lengths.length;i++){if(distance<=lengths[i]||i===lengths.length-1){const f=lengths[i]?distance/lengths[i]:0;return{x:points[i].x+(points[i+1].x-points[i].x)*f,y:points[i].y+(points[i+1].y-points[i].y)*f};}distance-=lengths[i];}
 return points[0];
}
