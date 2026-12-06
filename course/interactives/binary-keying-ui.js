import {binaryKeying,KEYING_BITS} from './binary-keying-model.js';

function plot(model) {
  const left=104,right=858,x=t=>left+t/32*(right-left);
  const names={ask:'ASK',fsk:'2-FSK',bpsk:'BPSK'};
  const grid=Array.from({length:9},(_,i)=>`<path class="bk-grid" d="M${x(i*4)} 45V430"/><text x="${x(i*4)}" y="457" text-anchor="middle">${i*4}</text>`).join('');
  const bits=[...model.bits].map((bit,i)=>`<text class="bk-bit" x="${x(i*4+2)}" y="25" text-anchor="middle">${bit}</text>`).join('');
  const rows=model.rows.map((row,index)=>{
    const center=112+index*135,y=value=>center-value*42;
    const path=(key)=>row.segments.map((segment,j)=>segment.samples.map((p,i)=>`${!i&&!j?'M':'L'}${x(p.time).toFixed(2)} ${y(p[key]).toFixed(2)}`).join('')).join('');
    return `<text class="bk-name" x="12" y="${center+5}">${names[row.key]}</text><path class="bk-axis" d="M${left} ${center}H${right}"/><text x="92" y="${center-38}" text-anchor="end">1</text><text x="92" y="${center+5}" text-anchor="end">0</text><text x="92" y="${center+47}" text-anchor="end">−1</text><path class="bk-signal" d="${path('value')}"/>`;
  }).join('');
  return `<svg viewBox="0 0 900 490" role="img" aria-label="Одинаковые восемь битов ${model.bits}, переданные ASK, двоичной FSK и BPSK. Длительность каждого бита 4 мс.">${grid}${bits}${rows}<text x="858" y="484" text-anchor="end">Время, мс</text></svg>`;
}

document.querySelectorAll('[data-binary-keying]').forEach(root=>{
  let bits=KEYING_BITS;
  root.innerHTML='<div class="binary-keying course-demo"><div class="bk-controls" role="group" aria-label="Общая последовательность битов"><span>Биты:</span><div class="bk-bit-buttons"></div></div><p class="bk-conditions">Длительность бита -- 4 мс. Несущая ASK и BPSK -- 1000 Гц; две частоты FSK -- 750 и 1250 Гц.</p><div class="bk-scroll" tabindex="0" role="region" aria-label="Сравнение трёх способов передачи битов"></div></div>';
  const draw=()=>{
    root.querySelector('.bk-bit-buttons').innerHTML=[...bits].map((bit,i)=>`<button type="button" data-bit="${i}" aria-pressed="${bit==='1'}" aria-label="Бит ${i+1}: ${bit}. Изменить на ${bit==='1'?'0':'1'}">${bit}</button>`).join('');
    root.querySelector('.bk-scroll').innerHTML=plot(binaryKeying(bits));
  };
  root.querySelector('.bk-bit-buttons').addEventListener('click',event=>{
    const button=event.target.closest('[data-bit]');
    if(!button) return;
    const i=Number(button.dataset.bit);
    bits=bits.slice(0,i)+(bits[i]==='1'?'0':'1')+bits.slice(i+1);
    draw();root.querySelector(`[data-bit="${i}"]`).focus();
  });
  draw();
});
