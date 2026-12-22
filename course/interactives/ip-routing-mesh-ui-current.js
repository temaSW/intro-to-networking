import {MESH_NODES,meshScene,checkMesh,chooseMeshFailure} from './ip-routing-mesh-model-current.js';

const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
const button=(text,action,cls='')=>{const b=el('button',text,cls);b.type='button';b.addEventListener('click',action);return b;};
const key=v=>`opisis-routing-mesh-v1-${v}`;
function read(v){try{const d=JSON.parse(localStorage.getItem(key(v))??'{}');return d&&typeof d==='object'&&!Array.isArray(d)?d:{};}catch{return {};}}
const positions={A:[55,320],R1:[220,320],R2:[440,100],R3:[440,540],R4:[760,100],R5:[940,320],B:[1130,320]};
const captions={'12':[270,185],'13':[270,455],'23':[475,320],'24':[600,55],'25':[710,245],'35':[720,485],'45':[945,170]};

function figure(scene,result){
  const s=scene.settings;
  let svg='<svg viewBox="0 0 1200 660" role="img" aria-label="Частичная mesh-сеть из пяти маршрутизаторов и семи линий. A подключён к R1, B к R5. Подписи линий содержат адреса обоих концов.">';
  for(const [a,b] of [['A','R1'],['R5','B'],...scene.links.map(l=>[l.a,l.b])]){
    const failed=scene.links.some(l=>l.failed&&l.a===a&&l.b===b);svg+=`<path class="iprs-link${failed?' is-failed':''}" d="M${positions[a].join(' ')} L${positions[b].join(' ')}"/>`;
  }
  if(result?.ok&&Array.isArray(result.forward)&&Array.isArray(result.reverse)){
    for(const [type,path] of [['forward',result.forward],['reverse',result.reverse]])for(let i=1;i<path.length;i++){
      const a=positions[path[i-1]],b=positions[path[i]];if(!a||!b)continue;const dy=type==='forward'?-4:4;
      svg+=`<path class="iprs-verified-wire iprm-verified ${type}" d="M${a[0]} ${a[1]+dy} L${b[0]} ${b[1]+dy}"/>`;
    }
  }
  for(const l of scene.links){const [x,y]=captions[l.id];svg+=`<g class="iprm-link-caption${l.failed?' is-failed':''}" transform="translate(${x} ${y})"><rect x="-86" y="-24" width="172" height="48" rx="4"/><text y="-5">${l.a}: ${l.ipA}</text><text y="15">${l.b}: ${l.ipB}</text></g>`;}
  for(const [node,[x,y]] of Object.entries(positions)){
    svg+=`<g class="iprs-device" transform="translate(${x} ${y})">${node.startsWith('R')?'<circle r="30"/>':'<rect x="-25" y="-20" width="50" height="36" rx="4"/><path d="M0 16 V28 M-18 28 H18"/>'}<text class="iprs-name" y="7">${node}</text></g>`;
  }
  svg+=`<text class="iprs-address" x="135" y="390">A: ${s.a}/${s.aPrefix}</text><text class="iprs-address" x="135" y="415">R1: ${s.aGateway}/${s.aPrefix}</text><text class="iprs-address" x="1080" y="390">B: ${s.b}/${s.bPrefix}</text><text class="iprs-address" x="1080" y="415">R5: ${s.bGateway}/${s.bPrefix}</text></svg>`;
  const f=el('figure',null,'iprs-figure'),scroll=el('div',null,'iprs-map-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Схема mesh-сети с адресами, прокрутка по горизонтали');scroll.innerHTML=svg;f.append(scroll,el('figcaption','Все соединения между маршрутизаторами имеют префикс /30. Подписи показывают адреса обоих концов. Сплошная подсветка после проверки -- запрос, пунктирная -- ответ.'));return f;
}

export function mountMesh(root){
  const fromUrl=()=>{const v=Number(new URL(location.href).searchParams.get('variant'));return Number.isInteger(v)&&v>=1&&v<=8?v:1;};
  let variant=fromUrl(),state=read(variant);
  function persist(){try{localStorage.setItem(key(variant),JSON.stringify(state));}catch{/* Storage is optional. */}}
  function render(){
    const repairing=state.phase==='repair'&&meshScene(variant).links.some(l=>l.id===state.failed),scene=meshScene(variant,repairing?state.failed:null),all=meshScene(variant),field=repairing?'repair':'base',resultField=repairing?'repairResult':'baseResult';
    const answers=state[field]&&typeof state[field]==='object'&&!Array.isArray(state[field])?structuredClone(state[field]):{};
    if(state[resultField]?.ok&&(!Array.isArray(state[resultField].forward)||!Array.isArray(state[resultField].reverse)))state[resultField]=null;
    root.replaceChildren();root.append(el('h2','4. Mesh-сеть: маршруты и обход отказа'));
    root.append(el('p','Mesh -- ячеистая топология с несколькими связями и возможными путями между узлами. Здесь частичная mesh-сеть: пять маршрутизаторов и семь линий. В полной mesh-сети из пяти узлов было бы десять линий.'));
    const toolbar=el('div',null,'iprs-toolbar'),label=el('label');label.append(el('span','Вариант mesh-задания'));const picker=el('select');picker.setAttribute('aria-label','Вариант mesh-задания');for(let i=1;i<=8;i++)picker.append(new Option(`Вариант ${i}`,String(i)));picker.value=String(variant);picker.addEventListener('change',()=>{variant=Number(picker.value);state=read(variant);const url=new URL(location.href);url.searchParams.set('variant',String(variant));history.replaceState(null,'',url);const other=document.querySelector('[data-story-variant]');if(other){other.value=String(variant);other.dispatchEvent(new Event('change'));}render();});label.append(picker);toolbar.append(label);root.append(toolbar);
    const phase=el('div',null,'iprm-phase');phase.append(el('strong',repairing?'Этап Б. Восстановление связи':'Этап А. Рабочий проект'));
    if(repairing){const link=scene.links.find(l=>l.failed);phase.append(el('p',`Отключена линия ${link.a}--${link.b}, которая использовалась вашим проектом. Остальные линии исправны. Измените направления так, чтобы восстановить доступность обеих LAN из каждого маршрутизатора.`));}
    else phase.append(el('p','Выберите следующие узлы к сетям A и B на всех пяти маршрутизаторах. Пути выберите сами: возможны разные рабочие решения. Требуется доступность обеих LAN из каждого узла и обмен A ↔ B. Свои подключённые LAN и шлюзы компьютеров настроены.'));
    root.append(phase);
    const diagram=el('div',null,'iprm-map');diagram.append(figure(scene,state[resultField]));root.append(diagram);
    const form=el('form');form.noValidate=true;form.dataset.meshForm='';const cards=el('div',null,'iprm-router-cards'),verdict=el('div',null,'iprm-verdict');
    function showResult(){
      const r=state[resultField];verdict.replaceChildren();const status=el('p',r?.message??'Составьте все направления, затем проверьте весь проект.');status.setAttribute('role','status');status.dataset.meshStatus=r?(r.ok?'correct':r.complete?'incorrect':'incomplete'):'draft';verdict.append(status);
      if(r?.ok&&Array.isArray(r.forward)&&Array.isArray(r.reverse)){
        verdict.append(el('p',`Запрос: ${r.forward.join(' → ')}`),el('p',`Ответ: ${r.reverse.join(' → ')}`));
        if(!repairing){const fail=button(state.failed?'Продолжить обход отключённой линии':'Отключить одну из используемых линий',()=>{const id=chooseMeshFailure(answers,variant);if(!id)return;state.base=structuredClone(answers);if(state.failed!==id||!state.repair){state.repair=structuredClone(answers);state.repairResult=null;}state.failed=id;state.phase='repair';persist();render();});fail.dataset.meshFail='';const actions=el('div',null,'iprs-actions');actions.append(fail);verdict.append(actions);}
        else {let edits=0;for(const node of MESH_NODES)for(const target of ['A','B'])if(scene.home[target]!==node&&answers[node]?.[target]!==state.base?.[node]?.[target])edits++;verdict.append(el('p',`Изменено направлений по сравнению с исходным проектом: ${edits}.`));}
      }
    }
    function changed(){state[field]=answers;state[resultField]=null;if(!repairing){state.failed=null;state.repairResult=null;state.repair={};}persist();showResult();diagram.querySelectorAll('.iprm-verified').forEach(e=>e.remove());}
    for(const node of MESH_NODES){const card=el('fieldset',null,'iprm-router');card.append(el('legend',node));for(const target of ['A','B']){
      if(scene.home[target]===node){card.append(el('p',`Сеть ${target}: ${scene.networks[target]} подключена непосредственно.`,'iprm-local'));continue;}
      const label=el('label');label.append(el('span',`К сети ${target}`),el('code',scene.networks[target]));const select=el('select');select.setAttribute('aria-label',`${node}: к сети ${target}`);select.dataset.meshNode=node;select.dataset.meshTarget=target;select.append(new Option('Выберите соседа…',''));
      for(const neighbor of all.neighbors[node]){const available=scene.neighbors[node].some(n=>n.node===neighbor.node),option=new Option(`${neighbor.node} · ${neighbor.ip}${available?'':' (отключена)'}`,neighbor.node);option.disabled=!available;select.append(option);}
      select.value=answers[node]?.[target]??'';select.addEventListener('change',()=>{answers[node]={...(answers[node]??{}),[target]:select.value};changed();});label.append(select);card.append(label);
    }cards.append(card);}form.append(cards);
    const actions=el('div',null,'iprs-actions'),submit=el('button','Проверить весь проект');submit.type='submit';submit.dataset.meshCheck='';actions.append(submit);
    const reset=button(repairing?'Вернуть направления исходного проекта':'Очистить направления',()=>{state[field]=repairing?structuredClone(state.base??{}):{};state[resultField]=null;if(!repairing){state.failed=null;state.repair={};state.repairResult=null;}persist();render();},'iprs-reset');actions.append(reset);
    if(repairing)actions.append(button('К исходному проекту',()=>{state.phase='base';persist();render();},'iprs-reset'));form.append(actions,verdict);form.addEventListener('submit',e=>{e.preventDefault();state[field]=answers;state[resultField]=checkMesh(answers,variant,repairing?state.failed:null);persist();showResult();diagram.replaceChildren(figure(scene,state[resultField]));});showResult();root.append(form);
    root.append(el('p',repairing?'Сравните с другим обходом. Можно ли восстановить связь меньшим числом изменений? Почему наличие запасных линий само по себе не изменяет статические маршруты?':'До проверки предскажите пути запроса и ответа. После успешной проверки отключите линию и сохраните связь. Таблицы при отказе не переключаются автоматически.','iprs-question'));
    const reference=el('details',null,'iprs-reference');reference.append(el('summary','Адреса линий текстом'));const table=el('table');table.innerHTML='<thead><tr><th>Линия</th><th>Сеть</th><th>Первый конец</th><th>Второй конец</th></tr></thead>';const body=el('tbody');for(const l of scene.links){const tr=el('tr');for(const v of [`${l.a}--${l.b}${l.failed?' (отказ)':''}`,l.network,`${l.a}: ${l.ipA}`,`${l.b}: ${l.ipB}`])tr.append(el('td',v));body.append(tr);}table.append(body);reference.append(table);root.append(reference);
  }
  render();document.addEventListener('change',event=>{if(event.target.matches('[data-story-variant]')&&Number(event.target.value)!==variant){variant=Number(event.target.value);state=read(variant);render();}});
}
document.querySelectorAll('[data-routing-mesh]').forEach(mountMesh);
