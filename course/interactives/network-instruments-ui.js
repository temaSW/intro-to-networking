import {sites,lines,antennas,modes as labModes,initial,add,replaceDevice,lineCost,radioRate,threshold} from './equipment-lab-model.js';
import {deviceGlyph,orthogonalWire,wirePath,pointAlong} from './telecom-builder-drawing.js?v=6';
import {drawScene} from './remote-system-visuals.js?v=20261220-2';
import {variants,record,devices,cost,placeKit,cable,removePart} from './network-instruments-model.js?v=camera1';

const root=document.querySelector('[data-equipment-lab]');
const $=s=>root.querySelector(s);
const fmt=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('ru-RU',{maximumFractionDigits:d}):'нет данных';
const icon=kind=>'<svg aria-hidden="true" viewBox="0 0 32 32">'+deviceGlyph(kind)+'</svg>';
const options=values=>Object.entries(values).map(([v,t])=>`<option value="${v}">${t}</option>`).join('');
const pick=(label,id,values)=>`<label>${label}<select id="el-${id}">${options(values)}</select></label>`;
const button=(key,title,main=false)=>`<button type="button" data-do="${key}" class="${main?'main':''}">${title}</button>`;
const note=(id,title)=>`<label>${title}<textarea id="el-${id}" rows="2" maxlength="1800"></textarea></label>`;
const passport=l=>l.band?`${l.mod} · ${l.band} МГц · ${fmt(radioRate(l))} Мбит/с · порог ${threshold(l)} дБ`:
  l.capacity?`${l.capacity} Мбит/с · узел ↔ центр`:'Аналоговый или Ethernet';
const card=(action,kind,title,desc,price)=>`<button type="button" data-do="${action}">${icon(kind)}<span>${title}<small>${desc}</small></span><b>${price}</b></button>`;
const product=(id,d)=>card('add:'+id,d.kind,d.title,d.bits?d.bits+' бит · аналог → Ethernet':
  id==='managed'?'4 порта · метка приоритета':'4 порта · общая очередь',d.cost);
const kit=(id,l)=>card((id==='local'?'line:':'kit:')+id,l.band?'radio':l.capacity?'optical':'io',id==='local'?l.title:'＋ '+l.title,passport(l),l.cost);
const modes={normal:labModes.normal,fade:labModes.fade};
const tabs=['Сборка','Справочник','Испытания и приборы','Сравнение'];
root.innerHTML=`
<div class="sd-note ni-task">
${pick('Вариант задания','variant',Object.fromEntries(variants.map(v=>[v.id,'№'+v.id+' · '+v.name])))}
<div id="ni-requirements" aria-live="polite"></div>
</div>
<nav class="sd-row" aria-label="Рабочее место">${tabs.map((t,i)=>button('tab:'+i,t)).join('')}<strong id="el-total"></strong></nav>
<section data-section="0">
<section class="sd-note">
<h3>Настройки источников</h3>
<div class="sd-fields">${pick('Кадров/с','fps',{2:2,5:5})}${pick('Видео в пакете, байт','packet',{200:200,1000:1000,1400:1400})}${pick('Видео','video',{UDP:'UDP',TCP:'TCP'})}${pick('Частота АЦП, Гц','hz',{2:2,10:10,20:20})}${pick('Измерения','sensor',{UDP:'UDP',TCP:'TCP'})}</div>
</section>
<section class="sd-note">
<h3>Паспорта и правила монтажа</h3>
<div class="ni-rules">
<p><strong>Приборы.</strong> У камеры и приёмника по одному Ethernet-порту, у датчика один аналоговый выход. Контроллер с АЦП ставят на объекте, коммутаторы -- на любой площадке. К4П помечает измерения для приоритетной передачи по следующим линиям.</p>
<p><strong>Радио.</strong> Выберите участок и нажмите на комплект. В цену входят два модема по 12 дБм и две антенны по 4 дБи. Пара антенн по 12 дБи стоит ещё 7 единиц, по 18 дБи -- ещё 16. Порог SNR соответствует 1% ошибок блока. Паспортная скорость учитывает кодирование и служебные расходы радиоканала.</p>
<p><strong>Оптика.</strong> Линия связывает узел и центр. Доступно 94% номинальной скорости. Фоновый поток к центру занимает 0,5 Мбит/с без учёта заголовков. Аренда и оба терминала входят в цену.</p>
</div>
<p>При выборе комплекта оба устройства сразу появляются на схеме. Чтобы соединить устройства на одной площадке, нажмите «Подключить» и выберите их по очереди. Тип соединения определяется по разъёмам. Адреса назначаются автоматически.</p>
</section>
<div class="el-work">
<div class="el-menu" role="region" aria-label="Каталог оборудования">
<h3>Приборы · цена за штуку</h3>
${pick('Куда добавить','site',sites)}
<div class="el-products">${Object.entries(devices).filter(([,d])=>d.cost).map(([id,d])=>product(id,d)).join('')}</div>
<h3>Радио · два модема</h3>
${pick('Участок радио','route',{'object-relay':'Объект ↔ узел · 4 км','object-center':'Объект ↔ центр · 10 км','relay-center':'Узел ↔ центр · 6 км'})}
${pick('Пара антенн','gain',Object.fromEntries(Object.entries(antennas).map(([g,v])=>[g,g+' дБи каждая · +'+v+' ед.'])))}
<div class="el-products">${Object.entries(lines).filter(([,l])=>l.band).map(([id,l])=>kit(id,l)).join('')}</div>
<h3>Оптика · два терминала</h3>
<small>Узел ↔ центр · 6 км</small>
<div class="el-products">${Object.entries(lines).filter(([,l])=>l.capacity).map(([id,l])=>kit(id,l)).join('')}</div>
</div>
<div class="el-stage">
<div class="sd-row">${button('line:local','Подключить',true)}${button('cancel','Выбор прибора') }${button('undo','Отменить действие')}${button('tab:2','К испытаниям →',true)}</div>
<div class="sd-note" role="status" id="el-status"></div>
<div id="ni-connect" hidden class="sd-fields">
  <label>Первый прибор<select id="ni-a"></select></label>
  <label>Второй прибор<select id="ni-b"></select></label>
  ${button('join','Соединить',true)}
</div>
<div class="el-scroll"><svg id="el-map" viewBox="0 0 1400 620" role="group" aria-label="Схема сети"></svg></div>
<div id="el-selection"></div>
<div id="el-edges"></div>
</div></div></section>
<section data-section="1" hidden>
<h2>Инженерный справочник</h2>
<p>Примеры используют другие исходные данные. Для своего проекта возьмите значения из технического задания и паспортов приборов. Один Мбит/с равен 10⁶ бит/с.</p>
<details open><summary>Поток камеры и расходы на пакеты</summary>
<p><strong>R = W × H × b × f.</strong> Ширина W и высота H заданы в пикселях, b -- число бит на пиксель, f -- кадров в секунду. Разделите объём кадра в байтах на полезную нагрузку пакета. Округлите число пакетов вверх отдельно для каждого кадра.</p>
<p>К каждому пакету добавьте 24 байта канального уровня, 20 байт IP и 8 байт UDP либо 20 байт TCP. Подтверждения и повторы учитывайте отдельно.</p>
<p><b>Пример.</b> Для 200 × 150, 8 бит и 3 кадров/с получаем 30 000 байт на кадр и 720 000 бит/с. При 1200 байтах в пакете нужно 25 пакетов на кадр. С UDP поток равен (30 000 + 25 × 52) × 8 × 3 = 751 200 бит/с.</p></details>
<details><summary>АЦП и поток измерений</summary>
<p>Для сигнала с верхней частотой F выберите частоту дискретизации выше 2F. При b битах и ширине диапазона D предел ошибки равномерного квантования равен <strong>D / [2(2ᵇ − 1)]</strong>. При передаче каждый отсчёт занимает целое число байтов, к нему добавляются 12 байт описания и заголовки.</p>
<p><b>Пример.</b> Для сигнала до 6 Гц можно взять 16 Гц. При D = 50 и b = 9 получаем ошибку до 50 / 1022 ≈ 0,049. Отсчёт занимает 2 байта, поэтому UDP даст (2 + 12 + 52) × 8 × 16 = 8448 бит/с.</p></details>
<details><summary>Энергетический бюджет радиолинии</summary>
<p>Длина d в км, полоса B в МГц, дополнительное затухание A в дБ. В учебной модели потери <strong>L = 100 + 20 lg(d) + A</strong>, мощность шума <strong>N = −94 + 10 lg(B/5)</strong> дБм. Здесь lg -- десятичный логарифм.</p>
<p>К мощности передатчика в дБм прибавьте усиления обеих антенн в дБи и вычтите потери. SNR в дБ равен разности мощностей приёма и шума в дБм. Запас равен SNR за вычетом паспортного порога. Порог соответствует вероятности ошибки блока 1%. Один пакет может содержать несколько блоков.</p>
<p><b>Пример.</b> При 5 км и A = 0 потери составят 113,98 дБ. Передатчик 14 дБм с двумя антеннами по 10 дБи даёт −79,98 дБм на входе. При 5 МГц шум равен −94 дБм, SNR равен 14,02 дБ. При пороге 12 дБ запас составит 2,02 дБ.</p></details>
<details><summary>Пропускная способность, загрузка и очередь</summary>
<p>Для радио <strong>C = 0,8 B log₂(M) r</strong> Мбит/с, где M -- число точек созвездия (4 для QPSK), r -- кодовая скорость. В каталоге уже указан этот ресурс. Для оптики используйте 94% номинала. Фон идёт в UDP по 1000 байт данных, поэтому каждый Мбит/с фона занимает 1,052 Мбит/с линии.</p>
<p>Загрузка равна отношению потока с заголовками к доступной скорости. Время передачи пачки из V байт через канал C бит/с равно <strong>8V / C</strong> секунд. Это оценка без повторов и других пакетов.</p>
<p><b>Пример.</b> Пачка из 45 000 байт на 3 Мбит/с занимает 120 мс. При трёх пачках в секунду средняя загрузка равна 36%. Длина очереди измеряется в пакетах, ожидание отдельного пакета -- от поступления в очередь до начала его передачи.</p></details>
<details><summary>Возраст измерения и задержка кадра</summary>
<p>Возраст показания -- время с момента снятия последнего доступного в центре отсчёта. Задержка кадра -- время от съёмки до первого показа. Доля принятых пакетов считается отдельно для каждого кадра.</p>
<p><b>Пример.</b> Отсчёт снят в 1,20 с и принят в 1,23 с. Задержка доставки равна 30 мс. В 1,29 с при отсутствии нового показания возраст этого отсчёта уже 90 мс.</p></details>
${button('tab:0','Вернуться к сборке')}</section>
<section data-section="2" hidden>
<h2>Испытание проекта</h2><div id="el-bill"></div>
${pick('Условия опыта','mode',modes)}
<div class="sd-row">${button('tab:0','К схеме')}${button('run','Провести испытание',true)}</div>
<div id="el-warning" role="alert"></div><div id="el-result"></div>
</section>
<section data-section="3" hidden><h2>Сравнение решений</h2>
<p>Испытайте более дешёвую замену в тех же условиях. Если она работает, продолжите поиск. Сверьте результаты с требованиями своего задания. Каждая строка хранит схему и показания приборов.</p>
<div id="el-history"></div>
${note('conclusion','Какую схему вы рекомендуете? Сопоставьте показания приборов с заданием. Укажите номера опытов и разницу в цене.')}
<div class="sd-row">${button('tab:0','К схеме')}${button('save','Скачать протокол JSON',true)}</div><div id="el-save-info" role="status"></div>
</section>`;

let p,undo,history,variant,selected=null,tool=null,first=null;
const workspaces=new Map();
function openVariant(v){
  if(variant)workspaces.set(variant.id,{p,undo,history,mode:$('#el-mode').value,conclusion:$('#el-conclusion').value});
  variant=v;
  const saved=workspaces.get(v.id);
  p=saved?.p??initial();
  undo=saved?.undo??[];
  history=saved?.history??[];
  clear();
  $('#el-variant').value=v.id;
  $('#el-mode').value=saved?.mode??'normal';
  $('#el-conclusion').value=saved?.conclusion??'';
  for(const id of ['el-warning','el-result','el-save-info','el-history','el-bill'])$('#'+id).replaceChildren();
  $('#ni-requirements').innerHTML=`<strong>Бюджет до ${v.budget} ед.</strong> · Камера 320 × 240, 8 бит/пиксель. Частота пригодных кадров ≥ <b>${v.fps} кадр/с</b>.<br>
    Диапазон датчика от 0 до 100, полоса до 4 Гц. Ошибка квантования ≤ <b>${fmt(v.error)}</b>. Возраст измерений ≤ <b>${v.ageMs} мс</b>.<br>
    ${v.fade?'Проверьте одну и ту же схему в штатном режиме и при затухании +8 дБ. Требования действуют в обоих режимах.':'Требования действуют в штатном режиме. Для проверки запаса можно добавить затухание +8 дБ.'}`;
  message('Нажмите на радио или оптику в каталоге, чтобы поставить пару на схему. Соединяйте приборы кнопкой «Подключить».');
  render();
  bill();
  compare();
}
const node=id=>p.nodes.find(n=>n.id===id);
const label=n=>n.kit?devices[n.type].title+' №'+n.id.slice(1):devices[n.type].title+(devices[n.type].cost?' №'+n.id.slice(1):'');
const describe=e=>`${label(node(e.a))} ↔ ${label(node(e.b))} · ${e.analog?'Аналог':e.type==='local'?'Ethernet':lines[e.type].title}${e.gain?' · '+e.gain+' дБи':''}`;
const settings=['fps','packet','video','hz','sensor'];
function message(text){$('#el-status').textContent=text;}
function navigate(i){
  root.querySelectorAll('[data-section]').forEach(s=>s.hidden=+s.dataset.section!==i);
  root.querySelectorAll('nav button').forEach((b,j)=>b.setAttribute('aria-current',j===i?'step':'false'));
  if(i===2)bill();
  if(i===3)compare();
  $('nav').scrollIntoView({block:'start'});
}
function geometry(){
  const slots={
    object:[[105,160],[105,450],[300,160],[300,450],[490,305],[105,305]],
    relay:[[690,305],[890,305],[690,150],[890,150],[690,460],[890,460]],
    center:[[1290,305],[1090,305],[1290,150],[1090,150],[1290,460],[1090,460]]
  };
  return p.nodes.map(n=>{
    const list=slots[n.site];
    const i=n.kit&&n.site==='object'?list.findIndex(([x])=>x===490):devices[n.type].bits?list.findIndex(([x,y])=>x===300&&y===450):0;
    const [x,y]=list.splice(Math.max(0,i),1)[0];
    return {...n,x,y,kind:devices[n.type].kind,ports:new Set()};
  });
}
function diagram(){
  const nodes=geometry(),byId=id=>nodes.find(n=>n.id===id);
  const end=(n,other,e)=>{
    let port=e.analog?'a':'e1';
    if(n.kit){
      const pair=p.edges.find(v=>v.id===n.kit);
      const right=(pair.a===n.id)===(e.id===n.kit);
      port=right?(n.kind==='radio'?'rf':'f'):'e1';
    }
    if(n.kind==='switch'){
      const order=n.x<=other.x?[3,4,1,2]:[1,2,3,4];
      port='e'+order.find(i=>!n.ports.has(i));
      n.ports.add(+port.slice(1));
    }
    return {node:n.id,port};
  };
  const occupied=new Set();
  const wires=p.edges.map(e=>{
    const a=byId(e.a),b=byId(e.b),l=lines[e.type];
    const path=orthogonalWire({nodes},{a:end(a,b,e),b:end(b,a,e)},false,occupied);
    const length=path.slice(1).reduce((s,q,i)=>s+Math.hypot(q.x-path[i].x,q.y-path[i].y),0);
    for(let d=0;d<length;d+=8){
      const q=pointAlong(path,d/length);
      occupied.add(Math.round(q.x/10)+','+Math.round(q.y/10));
    }
    const mid=pointAlong(path,.5);
    return `<g><title>${describe(e)}</title><path class="el-wire ${l.band?'el-rf':l.capacity?'el-opt':''}" d="${wirePath(path)}"/>
    <circle cx="${mid.x}" cy="${mid.y}" r="16" fill="var(--panel)" stroke="currentColor"/><text text-anchor="middle" x="${mid.x}" y="${mid.y+6}" class="el-sub">${e.id.slice(1)}</text></g>`;
  });
  $('#el-map').innerHTML=`
  <path d="M590 20V600M990 20V600" stroke="var(--edge)" stroke-dasharray="6 5"/>
  ${Object.values(sites).map((s,i)=>`<text class="el-zone" x="${[32,615,1010][i]}" y="45">${s}</text>`).join('')}
  ${wires.join('')}
  ${nodes.map(n=>`<g transform="translate(${n.x} ${n.y})" role="button" tabindex="0" aria-label="${label(n)}" aria-pressed="${n.id===(first??selected)}" data-node="${n.id}">
    <rect class="el-box" x="-70" y="-50" width="140" height="100" rx="10"/>
    <g transform="translate(-23 -44) scale(1.45)">${deviceGlyph(n.kind)}</g>
    <text text-anchor="middle" y="30">${label(n).replace('Коммутатор ','').replace('Радиомодем','Модем')}</text></g>`).join('')}`;
}

function render(){
  const price=cost(p);
  $('#el-total').textContent=price+' / '+variant.budget+' ед.';

  $('[data-do=undo]').disabled=!undo.length;
  for(const k of settings)$('#el-'+k).value=p[k];
  root.querySelectorAll('[data-do^="line:"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.do==='line:'+tool));
  for(const [id,l] of Object.entries(lines))if(l.band)
    $('[data-do="kit:'+id+'"] b').textContent=lineCost({type:id,gain:$('#el-gain').value});
  $('#ni-connect').hidden=!tool;
  if(tool){
    const choices='<option value="">Выберите на схеме или здесь</option>'+p.nodes.map(n=>
      '<option value="'+n.id+'">'+label(n)+' · '+sites[n.site]+'</option>').join('');
    $('#ni-a').innerHTML=$('#ni-b').innerHTML=choices;
    $('#ni-a').value=first??'';

  }
  diagram();
  const n=node(selected);
  const pair=n?.kit&&p.edges.find(e=>e.id===n.kit);
  $('#el-selection').innerHTML=pair?`<div class="sd-row"><b>${lines[pair.type].title} · ${lineCost(pair)} ед.</b>
    ${pick('Модель','model',Object.fromEntries(Object.entries(lines).filter(([,l])=>l.band?pair.gain:l.capacity&&!pair.gain).map(([id,l])=>[id,l.title+' · '+l.cost+' ед.'])))}
    ${pair.gain?pick('Антенны комплекта','pairgain',Object.fromEntries(Object.entries(antennas).map(([g,v])=>[g,g+' дБи · +'+v+' ед.']))):''}
    ${button('replace:'+pair.id,'Заменить комплект')}${button('remove:'+pair.id,'Снять комплект')}</div>`:
    n?`<div class="sd-row"><b>${label(n)}</b> · ${sites[n.site]} · ${devices[n.type].cost} ед.
    ${devices[n.type].cost?Object.entries(devices).filter(([k,d])=>d.kind===devices[n.type].kind&&k!==n.type)
      .map(([k,d])=>button('swap:'+k,'Заменить на '+d.title+' · '+d.cost+' ед.')).join('')+button('remove:'+n.id,'Убрать с линиями'):''}</div>`:'';
  if(pair){
    $('#el-model').value=pair.type;
    if(pair.gain)$('#el-pairgain').value=pair.gain;
  }
  $('#el-edges').innerHTML=p.edges.map(e=>`<div class="el-link"><b>${e.id.slice(1)}</b><span>${describe(e)}</span>${lineCost(e)} ед.
    ${button('remove:'+e.id,(e.type==='local'?'Отключить ':'Снять комплект ')+e.id.slice(1))}</div>`).join('');
}
function clear(){first=selected=tool=null;}
function edit(fn){
  const before=structuredClone(p);
  fn();
  undo.push(before);
  if(undo.length>60)undo.shift();
  clear();
  $('#el-result').replaceChildren();
  $('#el-warning').textContent='';
}
function select(id){
  if(!tool){
    selected=id;
    message(label(node(id))+'. Чтобы соединить устройства, нажмите «Подключить», затем нажмите два прибора.');
  }else if(!first){
    first=id;
    message(label(node(id))+'. Выберите второй прибор. Повторное нажатие отменит выбор первого.');
  }else if(first===id){
    first=null;
    message('Выберите два устройства.');
  }else{
    edit(()=>cable(p,first,id));
    message('Подключено. '+describe(p.edges.at(-1))+'. Для следующего соединения нажмите «Подключить».');
  }
  render();
}
function bill(){
  $('#el-bill').innerHTML=`<div class="sd-note"><strong>Смета · ${cost(p)} ед.</strong>
    <p>${p.nodes.filter(n=>devices[n.type].cost).map(n=>label(n)+' ('+devices[n.type].cost+')').join(' · ')||'Приборы не добавлены'}</p>
    ${p.edges.map(e=>'<small>'+describe(e)+' · '+lineCost(e)+' ед.</small>').join('')||'Соединений нет'}
    <small>Камера ${p.fps} кадр/с · ${p.packet} байт · ${p.video}. АЦП ${p.hz} Гц · ${p.sensor}.</small></div>`;
}
const table=(head,rows)=>'<div class="sd-scroll"><table><thead><tr>'+head.map(t=>'<th>'+t+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const age=r=>r.age===null?'нет данных':fmt(r.age,3)+' мс';
const flowNames={video:'Видео',sensor:'Измерения',background:'Фон',control:'Служебные'};
function cameraPlayback(screen,frames,fps){
  const [source,target]=screen.querySelectorAll('canvas');
  const slider=screen.querySelector('input'),toggle=screen.querySelector('button');
  const clock=screen.querySelector('output');
  let request=null,start;
  function paint(ms){
    const time=ms/1000;
    slider.value=ms;
    clock.value=time.toFixed(2).replace('.',',')+' с';
    drawScene(source,{time:Math.floor(time*fps)/fps,showFan:false});
    const frame=frames.findLast(f=>f.arrived<=time+1e-8);
    drawScene(target,frame,'Нет кадра',{ink:'#253443',bg:'#e0ebed'});
  }
  function pause(){
    cancelAnimationFrame(request);
    request=null;
    toggle.textContent=slider.valueAsNumber===10000?'Повторить':'Продолжить';
  }
  function tick(now){
    if(!source.isConnected||source.closest('[hidden]'))return pause();
    const ms=Math.min(10000,Math.round((now-start)/10)*10);
    paint(ms);
    if(ms===10000)return pause();
    request=requestAnimationFrame(tick);
  }
  function play(){
    if(slider.valueAsNumber===10000)paint(5000);
    start=performance.now()-slider.valueAsNumber;
    toggle.textContent='Пауза';
    request=requestAnimationFrame(tick);
  }
  toggle.onclick=()=>request===null?play():pause();
  slider.oninput=()=>{pause();paint(slider.valueAsNumber);};
  paint(5000);
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
}

function instruments(el,entry,number){
  const {metrics:r,project}=entry;
  const name=id=>label(project.nodes.find(n=>n.id===id));
  const ports=r.ports;
  function title(port){
    const e=project.edges.find(e=>e.id===port.id);
    return '№'+e.id.slice(1)+' · '+name(e.a)+' ↔ '+name(e.b)+' · '+port.title;
  }
  const modes={normal:labModes.normal,fade:labModes.fade};
const tabs=['Камера','Осциллограф','Анализатор трафика','Радиолиния','Очередь'];
  el.innerHTML=`<h2>Вариант №${variant.id} · Опыт №${number} · ${modes[r.mode]} · ${r.price} ед.</h2>
    <div class="sd-row ni-buttons">${tabs.map((t,i)=>`<button type="button" data-meter="${i}">${t}</button>`).join('')}</div>
    <label class="ni-point">Точка измерения<select></select></label>
    <div class="ni-screen"></div>
    <div class="sd-row">${button('tab:0','К схеме') }${button('tab:3','Сравнить опыты')}</div>`;
  const screen=el.querySelector('.ni-screen'),point=el.querySelector('.ni-point'),select=point.querySelector('select');
  let meter=0,chosen='';
  function draw(){
    const port=ports.find(v=>v.id===select.value);
    const flows=port?Object.values(port.flows):[];
    const flowName=f=>flowNames[f.kind]+' · '+f.protocol+(f.direction==='down'?' ←':' →');
    if(meter===0){
      const frames=r.video;
      screen.innerHTML=`<div class="el-grid">
      <figure><canvas></canvas><figcaption>Источник · камера</figcaption></figure>
      <figure><canvas></canvas><figcaption>Центр · последний принятый кадр</figcaption></figure></div>
      <div class="ni-playback">
        <button type="button">Смотреть</button>
        <input type="range" min="5000" max="10000" step="10" aria-label="Время опыта, мс">
        <output></output>
      </div>
      <p>Снято ${project.fps} кадр/с. Показано ${fmt(frames.length/5)} кадр/с. Пригодных ${fmt(r.fps)} кадр/с.
      Задержка последнего кадра к 10 с · ${r.frame?fmt((r.frame.arrived-r.frame.time)*1000,2)+' мс':'нет данных'}.</p>
      <details><summary>Покадровый журнал · съёмка с 5 до 10 с</summary>
      ${table(['Съёмка, с','Принято пакетов','Доля, %','До показа, мс'],
        Array.from({length:5*project.fps},(_,i)=>{
          const time=5+i/project.fps,f=frames.find(v=>Math.abs(v.time-time)<1e-6);
          return [fmt(time),...(f?[f.received+' / '+f.parts,fmt(100*f.received/f.parts),fmt(f.delay)]:['нет показа','—','—'])];
        }))}</details>`;
      cameraPlayback(screen,r.playback,project.fps);
      return;
    }
    if(meter===1){
      screen.innerHTML=`<p>АЦП · ${r.adc?fmt(r.adc.hz)+' Гц · '+r.adc.bits+' бит · предел ошибки '+fmt(r.adc.error,5):'нет данных'}.
      Максимальный возраст в центре · ${age(r)}.</p><div class="ni-trace"></div>`;
      plot(screen.querySelector('.ni-trace'),r.samples.map(v=>v[0]),r.samples.map(v=>v[1]),100,
        'Сигнал датчика и показание в центре',i=>`Источник ${fmt(r.samples[i][0])} · центр ${fmt(r.samples[i][1])} · возраст, мс ${fmt(r.samples[i][2])}`);
      return;
    }
    if(!port){screen.textContent='Нет точек измерения для этого прибора.';return;}
    if(meter===2){
      screen.innerHTML=`<p>Интервал 5–10 с · скорость линии ${fmt(port.rate)} Мбит/с. Стрелка вправо обозначает движение к центру, влево -- обратное направление.</p>
        ${table(['Поток','Пакетов','Пакетов/с','Размер, байт','Мбит/с'],flows.map(f=>[
          flowName(f),f.count,fmt(f.count/5),f.min===f.max?f.min:f.min+'–'+f.max,fmt(f.bytes*8/5e6,6)]))}
        <p>Начали передачу ${flows.reduce((n,f)=>n+f.count,0)} пакетов. Объём с заголовками за секунду в обоих направлениях · ${fmt(flows.reduce((n,f)=>n+f.bytes,0)*8/5e6,6)} Мбит/с.</p>`;
    }else if(meter===3){
      const rf=port.rf;
      screen.innerHTML=`<p>Канал ${rf.channel} · ${port.distance} км · ${rf.band} МГц · ${fmt(port.rate)} Мбит/с</p>
        ${table(['Приём, дБм','Шум, дБм','SNR, дБ','Порог, дБ','Ошибок пакетов за 5 с'],
        [[fmt(rf.rx),fmt(rf.noise),fmt(rf.snr),fmt(rf.threshold),port.errors]])}`;
    }else{
      screen.innerHTML=`<p>Пик очереди · ${port.peak} пакетов. Отброшено на входе за 5 с · ${port.drops}.</p><div class="ni-trace"></div>
        ${table(['Поток','Пакетов','Среднее ожидание, мс','Максимум, мс'],
        flows.map(f=>[flowName(f),f.count,fmt(f.delay/f.count,4),fmt(f.peak,4)]))}`;
      plot(screen.querySelector('.ni-trace'),port.queue,null,Math.max(1,port.peak),
        'Пакетов в ожидании',i=>'В очереди · '+port.queue[i]);
    }
  }
  function change(index){
    meter=index;
    el.querySelectorAll('[data-meter]').forEach((b,i)=>b.setAttribute('aria-pressed',i===meter));
    const list=ports.filter(v=>meter!==3||v.rf);
    point.hidden=meter<2||!list.length;
    select.innerHTML=list.map(v=>`<option value="${v.id}">${title(v)}</option>`).join('');
    if(list.some(v=>v.id===chosen))select.value=chosen;
    draw();
  }
  select.onchange=()=>{chosen=select.value;draw();};
  el.querySelectorAll('[data-meter]').forEach((b,i)=>b.onclick=()=>change(i));
  change(0);
}
function plot(el,a,b,max,title,reading){
  const path=values=>values.map((v,i)=>v===null?'':((!i||values[i-1]===null?'M':'L')+(45+i*1.48)+' '+(184-160*v/max))).join(' ');
  el.innerHTML=`<strong>${title}</strong>
    <div class="ni-time"><label>Курсор времени, с<input type="range" min="5" max="10" step="0.01" value="7.5"></label>
    <input aria-label="Время отсчёта, с" type="number" min="5" max="10" step="0.01" value="7.5"></div>
    <output></output>
    <svg viewBox="0 0 810 215" role="img" aria-label="${title}">
    <g fill="currentColor" font-size="15">${[0,.5,1].map(f=>`<text x="38" y="${189-160*f}" text-anchor="end">${fmt(f*max,1)}</text>
    <path d="M45 ${184-160*f}H785" stroke="currentColor" opacity=".22"/>`).join('')}
    ${[5,6,7,8,9,10].map((t,i)=>`<text x="${45+148*i}" y="206" text-anchor="middle">${t} с</text>`).join('')}</g>
    <path d="${path(a)}" stroke="${b?'currentColor':'var(--sd)'}" stroke-width="1.8" stroke-dasharray="${b?'4 3':'none'}" fill="none"/>
    ${b?`<path d="${path(b)}" stroke="var(--sd)" stroke-width="2" fill="none"/>`:''}
    <line y1="16" y2="184" stroke="currentColor" stroke-width="1.4"/></svg>
    <small>${b?'Пунктиром показан исходный сигнал, сплошной линией последнее принятое значение.':'Длина очереди суммируется по направлениям. Пакет в передаче не учитывается.'} Шаг графика 10 мс. Пики измерены по событиям.</small>`;
  const slider=el.querySelector('input[type=range]'),exact=el.querySelector('input[type=number]');
  exact.oninput=()=>{
    if(!exact.value||!exact.validity.valid)return;
    slider.value=exact.value;
    display();
  };
  exact.onchange=()=>{exact.value=slider.value;};
  slider.oninput=()=>{
    exact.value=slider.value;
    display();
  };
  function display(){
    const i=Math.round((+slider.value-5)*100),x=45+i*1.48;
    const line=el.querySelector('line');
    line.setAttribute('x1',x);line.setAttribute('x2',x);
    el.querySelector('output').textContent=fmt(5+i/100)+' с · '+reading(i);
  };
  slider.oninput();
}
function run(){
  const mode=$('#el-mode').value;
  $('#el-warning').textContent='';
  const metrics=record(p,mode);
  const entry={project:structuredClone(p),metrics};
  history.push(entry);
  instruments($('#el-result'),entry,history.length);
  $('#el-result').scrollIntoView({block:'start'});
}
function compare(){
  const el=$('#el-history');
  if(!history.length){el.textContent='Испытаний пока нет.';return;}
  el.innerHTML=table(['№','Условия','Цена','Пригодных кадров/с','Возраст','Измерения','Схема'],
    history.map(({metrics:r},i)=>[i+1,modes[r.mode],r.price,fmt(r.fps),age(r),
      button('read:'+i,'Приборы №'+(i+1)),button('restore:'+i,'Вернуть №'+(i+1))]))+
    '<div id="ni-archive"></div>';
}
function save(){
  const conclusion=$('#el-conclusion').value.trim();
  if(!history.length||!conclusion){$('#el-save-info').textContent='Проведите хотя бы один опыт и запишите вывод.';return;}
  const report={title:'Сеть для удалённого объекта',variant,devices,lines,antennas,modes,history,conclusion};
  const link=document.createElement('a');
  link.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));
  link.download='network-instruments-'+variant.id+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  $('#el-save-info').textContent='В протокол включено опытов: '+history.length+'.';
}
function act(key){
  const [cmd,arg]=key.split(':');
  if(cmd==='tab')return navigate(+arg);
  if(cmd==='run')return run();
  if(cmd==='read'){
    const el=$('#ni-archive');
    instruments(el,history[+arg],+arg+1);
    el.scrollIntoView({block:'start'});
    return;
  }
  if(cmd==='save')return save();
  if(cmd==='add'){
    edit(()=>add(p,arg,$('#el-site').value));
    selected=p.nodes.at(-1).id;
    message('Добавлен прибор '+label(node(selected))+'. Нажмите «Подключить».');
  }
  if(cmd==='kit'){
    let id;
    edit(()=>{id=placeKit(p,arg,$('#el-route').value,+$('#el-gain').value);});
    const edge=p.edges.find(e=>e.id===id);
    selected=edge.a;
    message(lines[arg].title+' на схеме. Нажмите «Подключить» и соедините приборы внутри каждой площадки.');
  }
  if(cmd==='line'){
    clear();tool='local';
    message('Нажмите два прибора на одной площадке или выберите их в списках и нажмите «Соединить».');
  }
  if(cmd==='join'){
    const a=$('#ni-a').value,b=$('#ni-b').value;
    if(!a||!b||a===b){message('Выберите два разных прибора.');return;}
    edit(()=>cable(p,a,b));
    message('Подключено. '+describe(p.edges.at(-1))+'.');
  }
  if(cmd==='swap'){
    edit(()=>replaceDevice(p,selected,arg));
    message('Прибор заменён. Подключения сохранены.');
  }
  if(cmd==='replace'){
    edit(()=>{
      const edge=p.edges.find(e=>e.id===arg);
      edge.type=$('#el-model').value;
      if(edge.gain)edge.gain=+$('#el-pairgain').value;
    });
    message('Комплект заменён. Проверьте стоимость и повторите испытание.');
  }
  if(cmd==='cancel'){clear();message('Выберите прибор на схеме, чтобы увидеть его стоимость или убрать его.');}
  if(cmd==='remove'){edit(()=>removePart(p,arg));message('Схема изменена. Удалённое можно вернуть кнопкой «Отменить действие».');}
  if(cmd==='restore'){
    const saved=history[+arg];
    edit(()=>{p=structuredClone(saved.project);});
    $('#el-mode').value=saved.metrics.mode;
    navigate(0);
    message('Восстановлена схема опыта №'+(+arg+1)+'.');
  }
  if(cmd==='undo'&&undo.length){
    p=undo.pop();clear();$('#el-result').replaceChildren();message('Последнее изменение схемы отменено.');
  }
  render();
  if(cmd==='line'||cmd==='kit')$('#el-status').scrollIntoView({block:'start'});
}
root.addEventListener('click',e=>{
  const n=e.target.closest('[data-node]'),b=e.target.closest('[data-do]');
  try{
    if(n)select(n.dataset.node);
    if(b)act(b.dataset.do);
  }catch(error){
    if(b?.dataset.do==='run'){$('#el-warning').textContent='Не удалось записать опыт.';console.error(error);}
    else message(n||b?.dataset.do==='join'||b?.dataset.do.startsWith('replace:')?'Соединение недоступно.':'Действие недоступно.');
  }
});
$('#el-map').addEventListener('keydown',e=>{
  if(e.target.dataset.node&&['Enter',' '].includes(e.key)){
    e.preventDefault();
    const id=e.target.dataset.node;
    e.target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
    $('[data-node="'+id+'"]').focus();
  }
});
for(const k of settings)$('#el-'+k).onchange=e=>{
  edit(()=>{p[k]=typeof p[k]==='number'?Number(e.target.value):e.target.value;});
  render();message('Настройки источников изменены.');
};
$('#ni-a').onchange=e=>{first=e.target.value||null;diagram();};
$('#el-gain').onchange=render;
$('#el-mode').onchange=()=>$('#el-result').replaceChildren();
const variantById=id=>variants.find(v=>v.id===Number(id))??variants[0];
$('#el-variant').onchange=e=>{
  openVariant(variantById(e.target.value));
  const url=new URL(location.href);
  url.searchParams.set('variant',variant.id);
  window.history.replaceState(window.history.state,'',url);
};
openVariant(variantById(new URL(location.href).searchParams.get('variant')));
root.querySelector('nav button').setAttribute('aria-current','step');
