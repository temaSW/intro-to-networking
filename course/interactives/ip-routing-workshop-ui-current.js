import {workshopScene,DESIGN_LINKS,DESIGN_BUDGET,DESIGN_ROUTE_LIMIT,checkDesign,faultRows,faultObservations,checkRepair} from './ip-routing-workshop-model-current.js';

const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
const act=(text,callback)=>{const b=el('button',text);b.type='button';b.addEventListener('click',callback);return b;};
function save(v,state){try{localStorage.setItem(`opisis-routing-workshop-v1-${v}`,JSON.stringify(state));}catch{/* Optional persistence. */}}
function read(v){try{const d=JSON.parse(localStorage.getItem(`opisis-routing-workshop-v1-${v}`)??'{}');return d&&typeof d==='object'&&!Array.isArray(d)?d:{};}catch{return {};}}
function pick(label,options,value,change){const l=el('label');l.append(el('span',label));const select=el('select');select.setAttribute('aria-label',label);select.append(new Option('Выберите…',''));for(const [v,t] of options)select.append(new Option(t,v));select.value=value??'';select.addEventListener('change',()=>change(select.value));l.append(select);return l;}
function map(scene,links=null){
  const s=scene.settings,pos={A:[70,150],R1:[280,150],R2:[710,150],B:[930,150],R3:[500,370],C:[500,550]};
  let svg='<svg viewBox="0 0 1000 660" role="img" aria-label="A подключён к R1, B к R2, C к R3. Сплошные линии построены, пунктирные -- возможные линии. На схеме указаны зарезервированные адреса интерфейсов.">';
  for(const [a,b] of [['A','R1'],['R1','R2'],['R2','B'],['R1','R3'],['R2','R3'],['R3','C']]){
    const id=DESIGN_LINKS.find(link=>link.nodes.includes(a)&&link.nodes.includes(b))?.id;
    svg+=`<path class="iprs-link${id&&links!==null&&!links.includes(id)?' is-proposed':''}" d="M${pos[a].join(' ')} L${pos[b].join(' ')}"/>`;
  }
  const text=(x,y,t)=>`<text class="iprs-address" x="${x}" y="${y}">${t}</text>`;
  for(const [node,[x,y]] of Object.entries(pos)){
    svg+=`<g class="iprs-device" transform="translate(${x} ${y})">${node.startsWith('R')?'<circle r="31"/>':'<rect x="-28" y="-22" width="56" height="40" rx="4"/><path d="M0 18 V30 M-19 30 H19"/>'}<text class="iprs-name" y="7">${node}</text></g>`;
    if(!node.startsWith('R'))svg+=text(x,y+76,`${s[node.toLowerCase()]}/${s[node.toLowerCase()+'Prefix']}`);
  }
  for(const [x,y,address,prefix] of [[175,190,s.aGateway,s.aPrefix],[820,190,s.bGateway,s.bPrefix],[600,470,s.cGateway,s.cPrefix],[375,115,s.r1to2,30],[615,115,s.r2to1,30],[270,270,s.r1to3,30],[380,360,s.r3to1,30],[720,270,s.r2to3,30],[620,360,s.r3to2,30]])svg+=text(x,y,`${address}/${prefix}`);
  svg+='</svg>';
  const f=el('figure',null,'iprs-figure'),scroll=el('div',null,'iprs-map-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Схема общей сети, прокрутка по горизонтали');scroll.innerHTML=svg;f.append(scroll,el('figcaption',links===null?'A подключён к R1, B к R2, C к R3. У линий -- адреса интерфейсов маршрутизаторов.':'Пунктир -- возможная линия, сплошная линия -- построенная. Подписанные адреса зарезервированы и используются только после постройки линии.'));return f;
}
function results(result){
  if(result?.ok&&!Array.isArray(result.checks))result=null;
  const box=el('div',null,'iprw-results');box.setAttribute('role','status');box.dataset.workshopStatus=result?(result.ok?'correct':result.complete?'incorrect':'incomplete'):'draft';box.append(el('p',result?.message??'Проверка выполняется только после подготовки всего решения.'));
  if(result?.ok){const details=el('details');details.append(el('summary','Проверенные пути'));for(const c of result.checks)details.append(el('p',`${c.source} → ${c.target}: ${c.path.join(' → ')}`));for(const c of result.unknowns??[])details.append(el('p',`${c.source} → ${c.target}: ${c.path.join(' → ')}; нет маршрута.`));box.append(details);}return box;
}
function connectedReference(scene){const d=el('details',null,'iprs-reference');d.append(el('summary','Подключённые сети и исходные настройки'));const t=el('table');t.innerHTML='<thead><tr><th>Узел</th><th>Подключённые сети</th></tr></thead>';const b=el('tbody');for(const [router,rows] of Object.entries(scene.routes)){const tr=el('tr');tr.append(el('th',router),el('td',rows.map(r=>r.network).join(', ')));b.append(tr);}t.append(b);d.append(t,el('p',`Шлюзы: A -- ${scene.settings.aGateway}, B -- ${scene.settings.bGateway}, C -- ${scene.settings.cGateway}. Все линии исправны, TTL достаточен, NAT и фильтрации нет. Подключённые сети не изменяются.`));return d;}

export function mountWorkshop(root){
  const number=Number(new URL(location.href).searchParams.get('variant'));let variant=Number.isInteger(number)&&number>=1&&number<=8?number:1,state=read(variant);
  function persist(){save(variant,state);}
  function render(){
    const scene=workshopScene(variant);root.replaceChildren();
    const toolbar=el('div',null,'iprs-toolbar');toolbar.append(pick('Вариант основных заданий',Array.from({length:8},(_,i)=>[String(i+1),`Вариант ${i+1}`]),String(variant),v=>{variant=Number(v);state=read(variant);const url=new URL(location.href);url.searchParams.set('variant',v);history.replaceState(null,'',url);const old=document.querySelector('[data-story-variant]');if(old){old.value=v;old.dispatchEvent(new Event('change'));}render();}));root.append(toolbar);
    const note=el('aside',null,'iprw-default-note');note.append(el('h3','Что означает 0.0.0.0/0'),el('p','Это маршрут по умолчанию: он подходит для любого IPv4-адреса, но уступает более конкретной подходящей записи. Если адрес подходит и под /24, и под /0, выбирается /24. Адрес реального соседнего маршрутизатора указывается отдельно, в поле «Следующий узел».'),el('p','В /0 не закреплён ни один бит назначения, поэтому совпадает любой адрес. Здесь 0.0.0.0/0 обозначает все назначения, а не адрес отдельного компьютера. Он не гарантирует доставку: у последующих узлов тоже должны быть подходящие маршруты.'));root.append(note);
    const design=el('section');design.dataset.workshopDesign='';design.append(el('h2','2. Спроектируйте сеть трёх площадок'));
    design.append(el('p','Локальные сети A, B и C уже работают каждая на своей площадке. Между маршрутизаторами линий пока нет. Выберите, какие линии построить, и самостоятельно настройте маршрутизацию. Пути пакетов и распределение записей по узлам не заданы.'));
    const saved=state.freeDesign??{},project={links:Array.isArray(saved.links)?[...saved.links]:[],rows:Array.isArray(saved.rows)?saved.rows.map(row=>({...row})):[]};
    const layout=el('div',null,'iprw-layout'),brief=el('div',null,'iprs-network-panel');brief.append(map(scene,project.links));
    const goals=el('div',null,'iprw-brief'),list=el('ul');
    for(const g of [`На линии выделено ${DESIGN_BUDGET} условных единиц. Стоимости указаны под схемой.`,`Все три компьютера должны обмениваться пакетами в обе стороны. Статических записей -- не более ${DESIGN_ROUTE_LIMIT} на всю сеть.`,`Пакеты к 203.0.113.9 и 192.168.250.1 от любого компьютера должны останавливаться без маршрута, не попадая в цикл.`])list.append(el('li',g));
    goals.append(list,el('p','Подключения к своим LAN и адреса интерфейсов менять не нужно. Обоснуйте выбор линий и маршрутов. Затем сравните с другим допустимым проектом: что изменится в стоимости и числе пересылок?','iprs-question'));brief.append(goals);
    const linkChoices=el('fieldset',null,'iprw-link-choices');linkChoices.append(el('legend','Какие линии строим'));
    const cost=DESIGN_LINKS.filter(link=>project.links.includes(link.id)).reduce((sum,link)=>sum+link.cost,0);
    linkChoices.append(el('p',`Стоимость: ${cost} из ${DESIGN_BUDGET}`, 'iprw-budget'));
    for(const link of DESIGN_LINKS){const label=el('label',null,'iprw-link-choice'),input=el('input');input.type='checkbox';input.dataset.designLink=link.id;input.checked=project.links.includes(link.id);label.append(input,el('span',`${link.nodes.join('--')} · ${link.cost} ед.`));input.addEventListener('change',()=>{project.links=input.checked?[...project.links,link.id]:project.links.filter(id=>id!==link.id);state.freeDesign=project;state.freeDesignResult=null;persist();render();});linkChoices.append(label);}brief.append(linkChoices);layout.append(brief);
    const form=el('form',null,'iprw-editor');form.noValidate=true;
    const verdict=el('div');function updateResult(r){state.freeDesign=project;state.freeDesignResult=r;verdict.replaceChildren(results(r));persist();}verdict.append(results(state.freeDesignResult));
    form.append(el('p',`Статические записи: ${project.rows.length} из ${DESIGN_ROUTE_LIMIT}. Добавляйте их на выбранных вами маршрутизаторах.`,'iprw-budget'));
    for(const router of ['R1','R2','R3']){
      const card=el('fieldset',null,'iprw-router');card.append(el('legend',router));
      if(!project.rows.some(row=>row.router===router))card.append(el('p','Статических записей пока нет.','iprw-empty'));
      project.rows.forEach((entry,i)=>{if(entry.router!==router)return;const row=el('div',null,'iprw-route-row');row.dataset.designRow=String(i);row.dataset.router=router;
        row.append(pick('Назначение/p',scene.networks.map(n=>[n,n]),entry.network,v=>{entry.network=v;updateResult(null);}),pick('Следующий узел',scene.neighbors[router].map(n=>[n.ip,n.ip]),entry.next,v=>{entry.next=v;updateResult(null);}));
        const remove=act('Удалить запись',()=>{project.rows.splice(i,1);state.freeDesign=project;state.freeDesignResult=null;persist();render();});remove.className='iprw-remove';row.append(remove);card.append(row);
      });
      const add=act('Добавить маршрут',()=>{project.rows.push({router,network:'',next:''});state.freeDesign=project;state.freeDesignResult=null;persist();render();});add.dataset.addRoute=router;add.className='iprw-add-route';add.disabled=project.rows.length>=DESIGN_ROUTE_LIMIT;card.append(add);form.append(card);
    }
    const actions=el('div',null,'iprs-actions'),submit=el('button','Проверить весь проект'),reset=act('Очистить проект',()=>{delete state.freeDesign;delete state.freeDesignResult;persist();render();});submit.type='submit';submit.dataset.checkDesign='';reset.className='iprs-reset';actions.append(submit,reset);form.append(actions,verdict);form.addEventListener('submit',e=>{e.preventDefault();updateResult(checkDesign(project,variant));});layout.append(form);design.append(layout);root.append(design);

    const repair=el('section');repair.dataset.workshopRepair='';repair.append(el('h2','3. Найдите и исправьте неисправности'));
    repair.append(el('p','Здесь все три линии между маршрутизаторами уже построены, соединения и адреса исправны. Ниже -- результаты проверки до ремонта. Найдите причины отказов и исправьте ровно две записи; добавлять или удалять их нельзя. Допустим любой путь, обеспечивающий обмен всех трёх компьютеров.'));
    const caseNumber=state.caseNumber===2?2:1,caseTabs=el('div',null,'iprw-case-tabs');caseTabs.setAttribute('role','group');caseTabs.setAttribute('aria-label','Набор неисправностей');for(const n of [1,2]){const b=act(n===1?'1. Неудачная настройка':'2. Перекрывающиеся маршруты',()=>{state.caseNumber=n;persist();render();});b.dataset.faultCase=String(n);b.setAttribute('aria-pressed',String(n===caseNumber));caseTabs.append(b);}repair.append(caseTabs);
    const overview=el('div',null,'iprw-diagnosis-overview'),diagram=el('div',null,'iprw-repair-map');diagram.append(map(scene));overview.append(diagram);
    const observations=el('div',null,'iprw-observation-panel');observations.append(el('h3','До исправлений'));const badges=el('div',null,'iprw-observations');for(const o of faultObservations(variant,caseNumber))badges.append(el('span',`${o.source} → ${o.target}: ${o.delivered?'доставлено':'не доставлено'}`,o.delivered?'is-delivered':'is-lost'));observations.append(badges);overview.append(observations);repair.append(overview);
    const rows=faultRows(variant,caseNumber),changes={...(state[`repair${caseNumber}`]??{})},repairForm=el('form',null,'iprw-repair-form');repairForm.noValidate=true;const repairVerdict=el('div');repairVerdict.append(results(state[`repairResult${caseNumber}`]));
    const count=el('p',`Выбрано записей: ${Object.keys(changes).length} из 2`,'iprw-selection-count');count.setAttribute('aria-live','polite');
    function changed(){count.textContent=`Выбрано записей: ${Object.keys(changes).length} из 2`;state[`repair${caseNumber}`]=changes;state[`repairResult${caseNumber}`]=null;repairVerdict.replaceChildren(results(null));persist();}
    const cards=el('div',null,'iprw-repair-cards');
    for(const router of ['R1','R2','R3']){
      const card=el('section',null,'iprw-repair-router');card.dataset.repairRouter=router;card.append(el('h3',router));
      rows.forEach((row,i)=>{
        if(row.router!==router)return;
        const entry=el('div',null,'iprw-repair-entry'),heading=el('div',null,'iprw-entry-heading'),title=el('h4');title.append(el('code',row.network));
        const label=el('label',null,'iprw-edit-toggle'),checkbox=el('input');checkbox.type='checkbox';checkbox.checked=Object.hasOwn(changes,i);checkbox.setAttribute('aria-label',`Исправить ${row.router}, ${row.network}`);checkbox.dataset.repairRow=String(i);label.append(checkbox,el('span','Изменить'));heading.append(title,label);
        const current=el('p',null,'iprw-current-hop');current.append(el('span','Следующий узел'),el('code',row.next));entry.append(heading,current);
        const editor=el('div',null,'iprw-fix-editor'),nextLabel=el('label'),input=el('input');nextLabel.append(el('span','Новый следующий узел'));input.type='text';input.value=changes[i]??'';input.disabled=!checkbox.checked;input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label',`Новый сосед ${row.router}, ${row.network}`);input.dataset.repairNext=String(i);nextLabel.append(input);editor.append(nextLabel);editor.hidden=!checkbox.checked;entry.classList.toggle('is-selected',checkbox.checked);
        checkbox.addEventListener('change',()=>{editor.hidden=!checkbox.checked;input.disabled=!checkbox.checked;entry.classList.toggle('is-selected',checkbox.checked);if(checkbox.checked){changes[i]=input.value;input.focus({preventScroll:true});}else delete changes[i];changed();});input.addEventListener('input',()=>{changes[i]=input.value;changed();});entry.append(editor);card.append(entry);
      });cards.append(card);
    }repairForm.append(count,cards);
    const repairActions=el('div',null,'iprs-actions'),repairSubmit=el('button','Проверить оба исправления'),repairReset=act('Очистить исправления',()=>{delete state[`repair${caseNumber}`];delete state[`repairResult${caseNumber}`];persist();render();});repairSubmit.type='submit';repairSubmit.dataset.checkRepair='';repairReset.className='iprs-reset';repairActions.append(repairSubmit,repairReset);repairForm.append(repairActions,repairVerdict);repairForm.addEventListener('submit',e=>{e.preventDefault();const result=checkRepair(Object.entries(changes).map(([index,next])=>({index:Number(index),next})),variant,caseNumber);state[`repairResult${caseNumber}`]=result;repairVerdict.replaceChildren(results(result));persist();});repair.append(repairForm,el('p','До проверки объясните, как выбранные записи вызывают наблюдаемые отказы. После ремонта найдите другое решение с двумя изменениями. Для второго набора дополнительно объясните, почему работающая общая запись не спасает от неверной более конкретной.','iprs-question'),connectedReference(scene));root.append(repair);
  }
  render();
  document.addEventListener('change',event=>{if(event.target.matches('[data-story-variant]')&&Number(event.target.value)!==variant){variant=Number(event.target.value);state=read(variant);render();}});
}
document.querySelectorAll('[data-routing-workshop]').forEach(mountWorkshop);
