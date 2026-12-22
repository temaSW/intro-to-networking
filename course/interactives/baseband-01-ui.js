import {encode, sensor} from './baseband-01-model.js';

const fmt = (n, digits = 3) => n.toLocaleString('ru-RU', {maximumFractionDigits: digits});
const sample = document.querySelector('#sample-demo');
function draw(rate) {
  const y = v => 120 - 95*v;
  const values = Array.from({length:rate}, (_,i) => sensor(i/rate));
  const path = Array.from({length:401}, (_,i) => (i?'L':'M') + (60+2*i) + ',' + y(sensor(i/400))).join(' ');
  sample.querySelector('.intro-lab-plot').innerHTML = `<svg viewBox="0 0 920 280" role="img" aria-label="Напряжение датчика и отсчёты за один период">
    ${[-1,0,1].map(v=>`<path class="intro-lab-grid" d="M60 ${y(v)}h800"/><text x="50" y="${y(v)+5}" text-anchor="end">${v} В</text>`).join('')}
    <path d="${path}" class="intro-lab-input"/>
    ${values.map((v,i)=>`<path stroke="var(--muted)" d="M${60+800*i/rate} 120V${y(v)}"/><circle fill="var(--focus)" cx="${60+800*i/rate}" cy="${y(v)}" r="5"><title>${fmt(i/rate,4)} мс, ${fmt(v,2)} В</title></circle>`).join('')}
    ${Array.from({length:9},(_,i)=>`<text x="${60+100*i}" y="245" text-anchor="middle">${fmt(i/8)}</text>`).join('')}
    <text x="460" y="273" text-anchor="middle">Время, мс</text></svg>`;
  sample.querySelector('.sample-values').textContent = 'Отсчёты, В • ' + values.map(v=>fmt(v,2)).join(' · ');
  sample.querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(rate === 8*(i+1))));
}
sample.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>draw(8*(i+1)));
draw(8);

const demo = document.querySelector('#pcm-demo');
const [slider, number] = demo.querySelectorAll('input');
const [next, reset] = demo.querySelectorAll('button');
let depth = 0;
function render() {
  const v = number.valueAsNumber, state = encode(v,depth);
  const x = n => 60 + (n+1)*400;
  const mid = state.level;
  const scale = Array.from({length:8},(_,i)=>{
    const a = i/4-1, active = a>=state.low && a<state.high;
    return `<rect x="${x(a)}" y="60" width="100" height="50" stroke="var(--muted)" fill="${active?'var(--accent-soft)':'var(--surface)'}"/>
    <text x="${x(a)+50}" y="92" text-anchor="middle">${i.toString(2).padStart(3,'0')}</text>
    <text x="${x(a)}" y="136" text-anchor="middle">${fmt(a)}</text>`;
  }).join('');
  demo.querySelector('.intro-lab-plot').innerHTML = `<svg viewBox="0 0 920 165" role="img" aria-label="Оставшийся диапазон от ${fmt(state.low)} до ${fmt(state.high)} В">
    ${scale}<text x="860" y="136" text-anchor="middle">1</text>
    <path stroke="var(--accent)" stroke-width="3" stroke-dasharray="4 3" d="M${x(mid)} 42V115"/>
    <path fill="var(--focus)" d="M${x(v)} 59l-8 -15h16Z"/>
    <text x="${x(v)}" y="32" text-anchor="middle">${fmt(v)} В</text></svg>`;
  demo.querySelector('[role=status]').textContent = 'Слово ' + state.bits.padEnd(3,'·') +
    (depth===3 ? ` → интервал № ${state.index} → ${fmt(mid)} В. Абсолютная ошибка ${fmt(Math.abs(mid-v))} В.`
      : `. Сравните ${fmt(v)} В с порогом ${fmt(mid)} В. Какой бит получится?`);
  next.disabled = depth===3;
}
for(const field of [slider,number]) field.oninput=()=>{
  depth=0;
  if(field===slider) number.value=slider.value;
  if(!number.value || !number.validity.valid) {
    demo.querySelector('[role=status]').textContent='Введите напряжение от −1 до +1 В с шагом 0,01 В.';
    next.disabled=true; return;
  }
  slider.value=number.value; render();
};
next.onclick=()=>{depth++;render();};
reset.onclick=()=>{number.value=slider.value;depth=0;render();};
render();

const rows=document.querySelector('#pcm-rows');
const headers=['Время, мс','Отсчёт, В','Номер интервала','Уровень, В','Кодовое слово'];
const answers=Array.from({length:8},(_,i)=>{
  const v=sensor(i/8), q=encode(v);
  return [fmt(i/8),fmt(v,2),String(q.index),fmt(q.level),q.bits];
});
rows.innerHTML=`<div class="intro-table" tabindex="0"><table class="table"><thead><tr><th>№</th>${headers.map(h=>'<th>'+h+'</th>').join('')}</tr></thead><tbody>
  ${answers.map((a,i)=>`<tr ${i>=4?'hidden':''}><th>${i}</th>${a.map((v,j)=>`<td>${i>=4?v:`<label class="intro-answer"><input aria-label="Отсчёт № ${i}, ${headers[j]}"><small></small></label>`}</td>`).join('')}</tr>`).join('')}
  </tbody></table></div><div class="intro-lab-presets"><button>Проверить ответы</button><button>Открыть остальные отсчёты</button></div><p role="status"></p>`;
const [check, reveal]=rows.querySelectorAll('button');
const fields=rows.querySelectorAll('input');
const clean=s=>s.trim().replace('−','-').replace(',','.');
check.onclick=()=>{
  let count=0;
  fields.forEach((f,i)=>{
    const j=i%5, expected=clean(answers[Math.floor(i/5)][j]), value=clean(f.value);
    const ok=j===4 ? value===expected : /^[+-]?\d+(\.\d+)?$/.test(value) && Number(value)===Number(expected);
    f.nextElementSibling.textContent=ok?'✓ Верно':'Проверьте';
    if(ok) count++;
  });
  rows.querySelector('[role=status]').textContent='Верно '+count+' из '+fields.length;
};
rows.oninput=()=>rows.querySelectorAll('small,[role=status]').forEach(e=>e.textContent='');
reveal.onclick=()=>{rows.querySelectorAll('tr[hidden]').forEach(r=>r.hidden=false);reveal.hidden=true;};
