import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

// Exercise the real navigation/storage controller with small form/URL fixtures.
// Field construction and validation are covered by the model tests and browser QA.
const source=readFileSync(new URL('../course/interactives/ip-addressing-ui.js',import.meta.url),'utf8');
const controller=source.slice(source.indexOf('export function mountPractice')).replace('export function','function');
function page(storage,href='https://example.org/practice/ip-addressing.html?variant=3#reference'){
  const events={},windowEvents={},picker={dataset:{},value:'',addEventListener:(n,f)=>{events['picker:'+n]=f;}};
  let builds=0;
  const roots=['subnets','delivery','plan'].map(kind=>({dataset:{},forms:[],replaceChildren(){this.forms=[];}}));
  const links=[{href:'https://example.org/practice/ip-addressing.html?variant=3#subnets'}, {href:'https://example.org/lectures/ip.html#reference'}].map(a=>({...a,getAttribute(){return this.href;},setAttribute(k,v){this[k]=v;}}));
  const scope={querySelector:s=>s==='[data-ipv4-variant]'?picker:{textContent:''},
    querySelectorAll:s=>s==='[data-ipv4-answers]'?roots:s==='a[href]'?links:roots.flatMap(r=>r.forms),
    addEventListener:(n,f)=>{events[n]=f;}};
  const win={location:{href,pathname:'/practice/ip-addressing.html'},localStorage:storage,
    history:{replaceState(a,b,url){win.location.href=String(url);}},addEventListener:(n,f)=>{windowEvents[n]=f;}};
  const settings=v=>({variant:v,cases:['stable conditions']});
  const context={window:win,document:scope,URL,queueMicrotask,VARIANT_COUNT:8,variantSettings:settings,renderConditions(){},
    mountAddressing(root){builds++;const controls=[{name:'answer',value:'',tagName:'INPUT'}];root.forms=[{querySelectorAll:()=>controls}];}};
  vm.runInNewContext(controller,context);
  const control=i=>roots[i].forms[0].querySelectorAll()[0];
  return {links,picker,win,control,get builds(){return builds;},
    variant(v){picker.value=String(v);events['picker:change']();},
    input(i,value){control(i).value=value;events.input({target:{closest:()=>roots[i]}});},
    navigate(url){win.location.href=url;windowEvents.popstate();},
    async reset(i){events.reset({target:{closest:()=>roots[i]}});control(i).value='';await Promise.resolve();},
    click(){events.click({target:{closest:()=>links[0]}});}};
}
const memory=()=>{const data=new Map();return{getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};};
test('hash navigation retains form identity; links follow variant; drafts survive switches/reload/reset',async()=>{
  const storage=memory(),p=page(storage);p.input(0,'variant three');p.input(1,'delivery three');
  const original=p.control(0),builds=p.builds;
  p.navigate('https://example.org/practice/ip-addressing.html?variant=3#subnets');
  assert.equal(p.control(0),original);assert.equal(p.builds,builds);
  p.variant(4);assert.equal(p.control(0).value,'');p.input(0,'variant four');
  assert(new URL(p.links[0].href).searchParams.get('variant')==='4');
  assert.equal(p.links[1].href,'https://example.org/lectures/ip.html#reference');
  p.links[0].href='https://example.org/practice/ip-addressing.html?variant=3#subnets';p.click();
  assert.equal(new URL(p.links[0].href).searchParams.get('variant'),'4');
  const reloaded=page(storage,p.win.location.href);assert.equal(reloaded.control(0).value,'variant four');
  reloaded.variant(3);assert.equal(reloaded.control(0).value,'variant three');assert.equal(reloaded.control(1).value,'delivery three');
  await reloaded.reset(0);
  const again=page(storage,reloaded.win.location.href);assert.equal(again.control(0).value,'');assert.equal(again.control(1).value,'delivery three');
  assert.equal(page(storage,'https://example.org/practice/ip-addressing.html').picker.value,'3');
});
test('unavailable or malformed storage does not break navigation or in-memory drafts',()=>{
  for(const storage of [{getItem(){throw Error('blocked');},setItem(){throw Error('blocked');}}, {getItem:()=>'{broken',setItem(){}}]){
    const p=page(storage);p.input(0,'draft');p.variant(4);p.variant(3);assert.equal(p.control(0).value,'draft');
  }
});
