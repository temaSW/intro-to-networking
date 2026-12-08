import {applyFeedback} from './ip-routing-feedback.js';
import {VARIANT_COUNT,STAGE_COUNT,sceneSettings,checkChange} from './ip-route-story-model.js';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
const names=['Связать A и B','Подключить C','Выбрать другой путь','Восстановить ответ','Разделить потоки','Обойти отказ'];
const key=(v,stage)=>`opisis-route-story-v1-${v}-${stage}`;
function read(v,stage){try{const d=JSON.parse(localStorage.getItem(key(v,stage))??'{}');if(!d||typeof d!=='object'||Array.isArray(d))return {};if(d.result?.ok&&(!Array.isArray(d.result.forward)||!Array.isArray(d.result.reverse)))d.result=null;return d;}catch{return {};}}
function write(v,stage,d){try{localStorage.setItem(key(v,stage),JSON.stringify(d));}catch{/* The page remains usable without local storage. */}}
function button(text,action,cls=''){const b=el('button',text,cls);b.type='button';b.addEventListener('click',action);return b;}
function table(headers,rows){const t=el('table'),head=el('thead'),hr=el('tr'),body=el('tbody');headers.forEach(h=>{const th=el('th',h);th.scope='col';hr.append(th);});head.append(hr);t.append(head);rows.forEach(row=>{const tr=el('tr');row.forEach(value=>tr.append(el('td',String(value))));body.append(tr);});t.append(body);return t;}

export function mountPractice(root){
  if(!root||root.dataset.mounted)return;root.dataset.mounted='true';
  const parse=(v,max)=>/^\d+$/.test(v??'')&&Number(v)>=1&&Number(v)<=max?Number(v):1;
  const url=new URL(location.href);let variant=parse(url.searchParams.get('variant'),VARIANT_COUNT),stage=parse(url.searchParams.get('stage'),STAGE_COUNT),data=read(variant,stage);
  const picker=document.querySelector('[data-story-variant]');
  if(picker){picker.value=String(variant);picker.addEventListener('change',()=>navigate(parse(picker.value,VARIANT_COUNT),stage));}
  function persist(){write(variant,stage,data);}
  function navigate(v,n){variant=v;stage=n;data=read(v,n);const u=new URL(location.href);u.searchParams.set('variant',String(v));u.searchParams.set('stage',String(n));['task','case','revision','edition'].forEach(k=>u.searchParams.delete(k));history.replaceState(null,'',u);render();}
  function clearResult(){data.result=null;applyFeedback(root,null);persist();root.querySelectorAll('.iprs-verified-wire').forEach(e=>e.remove());const status=root.querySelector('[data-story-status]');status.textContent='Изменение ещё не проверено.';status.dataset.result='draft';root.querySelector('[data-story-paths]').replaceChildren();}
  function graph(scene){
    const s=scene.settings,pos={A:[80,155],R1:[300,155],R2:[620,155],B:[860,155],C:stage===2?[620,350]:[860,350],R3:[460,340]};
    const edges=[['A','R1'],['R1','R2'],['R2','B'],...(scene.hasC?[['R2','C']]:[]),...(scene.hasR3?[['R1','R3'],['R3','R2']]:[])];
    const height=stage===1?290:stage===2?440:470;
    let markup=`<svg viewBox="0 0 1000 ${height}" role="img" aria-labelledby="story-map-title story-map-desc"><title id="story-map-title">${names[stage-1]}</title><desc id="story-map-desc">A ${s.a}/${s.aPrefix} через R1 связан с R2 и B ${s.b}/${s.bPrefix}. Адреса R1 и R2 на соединении: ${s.r1to2}/30 и ${s.r2to1}/30.${scene.hasC?` К R2 подключён C ${s.c}/${s.cPrefix}.`:''}${scene.hasR3?` Дополнительный путь через R3: R1 ${s.r1to3}/30, R3 ${s.r3to1}/30; R3 ${s.r3to2}/30, R2 ${s.r2to3}/30.`:''}${scene.failedDirect?' Прямая линия R1--R2 отключена.':''} Все адреса также доступны в раскрываемой таблице.</desc>`;
    for(const [a,b] of edges){const p=pos[a],q=pos[b];markup+=`<path class="iprs-link${scene.failedDirect&&a==='R1'&&b==='R2'?' is-failed':''}" d="M${p[0]} ${p[1]} L${q[0]} ${q[1]}"/>`;}
    if(data.result?.ok){
      for(const [kind,path] of [['forward',data.result.forward],['reverse',data.result.reverse]])for(let i=1;i<path.length;i++){
        const p=pos[path[i-1]],q=pos[path[i]],offset=kind==='forward'?-4:4;
        markup+=`<path class="iprs-verified-wire ${kind}" d="M${p[0]} ${p[1]+offset} L${q[0]} ${q[1]+offset}"/>`;
      }
    }
    if(scene.failedDirect)markup+='<text class="iprs-failure-label" x="460" y="181">× Линия отключена</text>';
    const text=(x,y,t,cls='iprs-address')=>`<text class="${cls}" x="${x}" y="${y}">${t}</text>`;
    markup+=text(190,110,'Сеть A','iprs-network')+text(735,110,'Сеть B','iprs-network')+text(460,85,'Соединение маршрутизаторов','iprs-network');
    markup+=text(190,195,`${s.aGateway}/${s.aPrefix}`)+text(380,125,`${s.r1to2}/30`)+text(540,125,`${s.r2to1}/30`)+text(735,195,`${s.bGateway}/${s.bPrefix}`);
    if(scene.hasC){markup+=text(stage===2?740:820,stage===2?275:255,`${s.cGateway}/${s.cPrefix}`)+text(stage===2?560:820,stage===2?270:310,'Сеть C','iprs-network');}
    if(scene.hasR3)markup+=text(300,270,`${s.r1to3}/30`)+text(350,395,`${s.r3to1}/30`)+text(560,395,`${s.r3to2}/30`)+text(620,270,`${s.r2to3}/30`);
    for(const node of ['A','R1','R2','B',...(scene.hasC?['C']:[]),...(scene.hasR3?['R3']:[])]){
      const [x,y]=pos[node];markup+=`<g class="iprs-device${(stage===2&&node==='C')||(stage===3&&node==='R3')?' is-new':''}" transform="translate(${x} ${y})">`;
      if(node.startsWith('R'))markup+='<circle r="31"/>';
      else markup+='<rect x="-28" y="-22" width="56" height="40" rx="4"/><path d="M0 18 V30 M-19 30 H19"/>';
      markup+=`<text class="iprs-name" y="${node.startsWith('R')?7:7}">${node}</text></g>`;
      if(!node.startsWith('R'))markup+=text(x,y+78,`${s[node.toLowerCase()]}/${s[node.toLowerCase()+'Prefix']}`);
    }
    markup+='</svg>';
    const figure=el('figure',null,'iprs-figure'),scroll=el('div',null,'iprs-map-scroll');scroll.tabIndex=0;scroll.setAttribute('role','region');scroll.setAttribute('aria-label','Схема сети с адресами интерфейсов; на узком экране прокручивается по горизонтали');scroll.innerHTML=markup;figure.append(scroll,el('figcaption','У компьютеров подписаны их адреса, у концов линий -- адреса интерфейсов маршрутизаторов.'));return figure;
  }
  function render(){
    const active=document.activeElement,focusName=root.contains(active)?active.getAttribute('aria-label'):null;
    const scene=sceneSettings(variant,stage),s=scene.settings;root.replaceChildren();
    const nav=el('nav',null,'iprs-nav');nav.setAttribute('aria-label','Короткие ситуации разминки');names.forEach((name,i)=>{const b=button(`${i+1}. ${name}`,()=>navigate(variant,i+1));b.dataset.storyStage=i+1;b.setAttribute('aria-current',stage===i+1?'step':'false');b.setAttribute('aria-label',`Ситуация ${i+1}: ${name}`);nav.append(b);});root.append(nav);
    const layout=el('div',null,'iprs-layout'),left=el('div',null,'iprs-network-panel');left.append(graph(scene));
    const result=el('div',null,'iprs-paths');result.dataset.storyPaths='';if(data.result?.ok){for(const [title,path,cls] of [['Запрос',data.result.forward,'forward'],['Ответ',data.result.reverse,'reverse']])result.append(el('p',`${title}: ${path.join(' → ')}`,cls));}if(data.result?.ok)for(const exchange of data.result.exchanges??[])result.append(el('p',`Также проверено: A ↔ ${exchange.target}. Запрос: ${exchange.forward.join(' → ')}; ответ: ${exchange.reverse.join(' → ')}.`));left.append(result);layout.append(left);
    const right=el('div',null,'iprs-task');right.append(el('h2',names[stage-1]));
    const paragraphs=stage===1?[
      'A должен связаться с B. Соединения и адреса исправны, но R1 знает только свои подключённые сети и не может отправить пакет в сеть B.',
      'На R2 обратный маршрут к сети A уже настроен. Добавьте на R1 одну запись к сети B, чтобы обмен заработал.'
    ]:stage===2?[
      'Обмен A ↔ B уже работает. К R2 подключили компьютер C в новой локальной сети. На R1 ещё нет маршрута к сети C.',
      'Сохраните существующие настройки. Добавьте на R1 одну запись к сети C, чтобы A и C могли обмениваться пакетами.'
    ]:stage===3?[
      'Обмен между компьютерами работает. Между R1 и R2 появился дополнительный путь через R3; нужные маршруты на R3 уже настроены.',
      'Направьте запрос A → R1 → R3 → R2 → B. Ответ должен вернуться прежним путём B → R2 → R1 → A. Измените следующий узел в записи R1 к сети B.'
    ]:stage===4?[
      'После сброса настроек R2 запрос от A доходит до B, но ответ не возвращается. Маршрут R1 к B по-прежнему проходит через R3.',
      'На R2 остались только подключённые сети. Добавьте запись к сети A, чтобы ответ вернулся напрямую: B → R2 → R1 → A.'
    ]:stage===5?[
      `На R1 вместо отдельных записей к B и C настроена общая: 192.168.0.0/16 через ${s.r2to1}. Сейчас оба потока идут напрямую через R2.`,
      'Добавьте одну запись на R1: запросы к сети B должны идти через R3, а к C -- по прямой линии R1--R2. Общую запись сохраните; обратные маршруты уже готовы.'
    ]:[
      'Прямая линия R1--R2 отключена. Запросы к B уже идут через R3, а связь с C пропала. На R2 обратный маршрут к A заранее переключён на R3.',
      `Измените следующий узел общей записи R1 192.168.0.0/16 (сейчас ${s.r2to1}), чтобы A снова обменивался пакетами и с B, и с C. Остальные записи сохраните.`
    ];paragraphs.forEach(p=>right.append(el('p',p)));
    const f=el('form',null,'iprs-form');f.noValidate=true;f.dataset.storyForm='';f.append(el('h3',`${scene.networkFixed?'Изменяем':'Добавляем'} запись ${scene.editRouter}`));
    const netLabel=el('label');netLabel.append(el('span','Сеть назначения/p'));
    if(scene.networkFixed)netLabel.append(el('code',scene.targetNetwork));else {const network=el('input');network.type='text';network.name='network';network.dataset.feedbackKey='network';network.value=data.network??'';network.autocomplete='off';network.spellcheck=false;network.setAttribute('aria-label','Сеть назначения/p');network.addEventListener('input',()=>{data.network=network.value;clearResult();});netLabel.append(network);}f.append(netLabel);
    const nextLabel=el('label');nextLabel.append(el('span',scene.networkFixed?'Новый IP следующего узла':'IP следующего узла'));const next=el('input');next.type='text';next.name='next';next.dataset.feedbackKey='next';next.value=data.next??'';next.autocomplete='off';next.spellcheck=false;next.setAttribute('aria-label','IP следующего узла');next.addEventListener('input',()=>{data.next=next.value;clearResult();});nextLabel.append(next);f.append(nextLabel);
    const actions=el('div',null,'iprs-actions'),submit=el('button','Проверить изменение');submit.type='submit';submit.dataset.storyCheck='';actions.append(submit,button('Очистить',()=>{data={};persist();render();},'iprs-reset'));f.append(actions);
    const status=el('p',Object.keys(data.result?.errors??{}).length?'Проверьте отмеченные поля.':data.result?.message??'Сначала составьте запись, затем проверьте обмен.','iprs-status');status.dataset.storyStatus='';status.dataset.result=data.result?(data.result.ok?'correct':data.result.complete?'incorrect':'incomplete'):'draft';status.setAttribute('role','status');status.setAttribute('aria-live','polite');f.append(status);
    f.addEventListener('submit',e=>{e.preventDefault();data.result=checkChange(stage,data,variant);persist();render();root.querySelector('[data-story-status]').scrollIntoView({block:'nearest'});});right.append(f);
    const questions=['чем следующий узел отличается от конечного получателя?','нужен ли R2 статический маршрут для обмена B ↔ C?','почему изменение пути запроса не обязано менять путь ответа?','почему исправный путь запроса ещё не гарантирует обмен?','какая из двух записей R1 выбирается для B и почему?','достаточно ли резервной линии без маршрутов в обе стороны?'];
    right.append(el('p',`Обсудите: ${questions[stage-1]}`,'iprs-question'));layout.append(right);root.append(layout);
    const details=el('details',null,'iprs-reference');details.append(el('summary','Что уже настроено'));
    details.append(el('p',`У компьютеров заданы правильные шлюзы: A -- ${s.aGateway}, B -- ${s.bGateway}${scene.hasC?`, C -- ${s.cGateway}`:''}. ${scene.failedDirect?'Линия R1--R2 отключена, остальные исправны':'Все линии исправны'}; NAT, фильтрации и динамической маршрутизации нет. В таблицах ниже только исходные записи задания; ваш проект применяется при общей проверке.`));
    for(const [node,rows] of Object.entries(scene.routes))details.append(el('h3',node),table(['Сеть назначения','Следующий узел'],rows.map(r=>[r.network,r.next??'Непосредственно'])));
    const addresses=el('details');addresses.append(el('summary','Все адреса текстом'),table(['Устройство','Интерфейс','Адрес'],scene.interfaces.map(([n,out,ip,p])=>[n,out,`${ip}/${p}`])));details.append(addresses);root.append(details);
    applyFeedback(f,data.result);
    if(focusName)root.querySelector(`[aria-label="${CSS.escape(focusName)}"]`)?.focus({preventScroll:true});
  }
  render();window.addEventListener('popstate',()=>{const u=new URL(location.href);variant=parse(u.searchParams.get('variant'),8);stage=parse(u.searchParams.get('stage'),STAGE_COUNT);data=read(variant,stage);if(picker){picker.value=String(variant);picker.dispatchEvent(new Event('change',{bubbles:true}));}else render();});
}
document.querySelectorAll('[data-route-story]').forEach(mountPractice);
