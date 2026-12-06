import {CODE_TITLES, randomBitPacket, packetCode, packetSpectrum} from './line-channel-model.js';

const packet = randomBitPacket({count: 16384, seed: 42});
// One common fragment containing a long zero run makes all six codes comparable.
let run = 0, longest = 0, runStart = 0;
for (let i = 0; i < packet.length; i++) {
  run = packet[i] === '0' ? run + 1 : 0;
  if (run > longest) { longest = run; runStart = i - run + 1; }
}
const startBit = Math.max(0, Math.min(packet.length - 24, runStart - 3));
const bits = packet.slice(startBit, startBit + 24);
const number = value => Number(value.toFixed(3)).toLocaleString('ru-RU');
const title = row => row.label ?? CODE_TITLES[row.key];

function timeSvg(rows) {
  const left = 104, right = 858, x = t => left + t / bits.length * (right - left);
  const grid = Array.from({length: bits.length + 1}, (_, i) => `<path class="lc-grid" d="M${x(i)} 64V312"/>`).join('');
  const labels = [...bits].map((bit, i) => `<text x="${x(i + .5)}" y="20" text-anchor="middle">${bit}</text>`).join('');
  const plots = rows.map((row, index) => {
    const center = 110 + index * 155, y = value => center - value * 40;
    const levels = row.levels.slice(startBit * 2, (startBit + 24) * 2);
    let path = `M${left} ${y(levels[0])}`;
    levels.forEach((value,i) => { path += `L${x(i / 2)} ${y(value)}H${x((i + 1) / 2)}`; });
    const ticks = [-1,0,1].map(value => `<text x="92" y="${y(value) + 5}" text-anchor="end">${value}</text>`).join('');
    const marks = row.markers.slice(startBit,startBit+24).map((mark,i) => mark ? `<text class="lc-marker" x="${x(i+.25)}" y="${center - 48}" text-anchor="middle">${mark}</text>` : '').join('');
    return `<text class="lc-code" x="104" y="${center - 70}">${title(row)}</text>${ticks}<path class="lc-axis" d="M${left} ${center}H${right}"/><path class="lc-code-curve lc-code-curve-${index}" d="${path}"/>${marks}`;
  }).join('');
  const times = [0,4,8,12,16,20,24].map(t => `<text x="${x(t)}" y="337" text-anchor="middle">${startBit + t}</text>`).join('');
  return `<svg viewBox="0 0 900 365" role="img" aria-label="Одинаковый фрагмент из 24 битов случайной пачки: ${bits}. Временные диаграммы: ${rows.map(title).join(' и ')}.">${grid}${labels}${plots}${times}<text x="858" y="361" text-anchor="end">Номер битового интервала в пачке</text></svg>`;
}

function spectrumSvg(rows, focus) {
  const left = 104, right = 858, top = 60, bottom = 350;
  const x = f => left + f / 4 * (right - left), y = db => bottom - (db + 60) / 90 * (bottom - top);
  const vertical = [0,.5,1,1.5,2,3,4].map(f => `<path class="lc-grid" d="M${x(f)} ${top}V${bottom}"/><text x="${x(f)}" y="377" text-anchor="middle">${f === 0 ? '0 · DC' : number(f)}</text>`).join('');
  const horizontal = [20,0,-20,-40,-60].map(db => `<path class="lc-grid" d="M${left} ${y(db)}H${right}"/><text x="92" y="${y(db)+5}" text-anchor="end">${db}</text>`).join('');
  const curves = rows.map((row,index) => {
    const path = row.spectrum.map((line,i) => {
      const db = Math.max(-60,Math.min(30,10*Math.log10(Math.max(1e-12,line.power))));
      return `${i ? 'L' : 'M'}${x(line.frequency).toFixed(2)} ${y(db).toFixed(2)}`;
    }).join('');
    return `<path class="lc-code-curve lc-code-curve-${index}" data-spectrum-code="${row.key}" d="${path}"/>`;
  }).join('');
  const legend = rows.map((row,index) => `<path class="lc-code-curve lc-code-curve-${index}" d="M${480+index*190} 17h26"/><text class="lc-spectrum-legend" x="${514+index*190}" y="23">${title(row)}</text>`).join('');
  const dc = focus === 'clock' ? '' : rows.every(row => Math.abs(row.dc) < 1e-3)
    ? `<text class="lc-dc-label" x="${x(0)+24}" y="${top+24}">DC ≈ 0 у обоих кодов</text>`
    : rows.map((row,index) => {
      if (Math.abs(row.dc) < 1e-3) return `<text class="lc-dc-label lc-dc-label-${index}" x="${x(0)+27}" y="${top+70}">${title(row)}: DC ≈ 0</text>`;
      const db = Math.max(-60,Math.min(30,10*Math.log10(Math.max(1e-12,row.spectrum[0].power))));
      const tip = y(db), label = tip + (index === 0 ? -9 : 21);
      return `<g data-dc-code="${row.key}"><path class="lc-dc-stem lc-code-curve-${index}" d="M${x(0)} ${bottom}V${tip}"/><circle class="lc-dc-dot lc-dc-dot-${index}" cx="${x(0)}" cy="${tip}" r="5"/><path class="lc-dc-leader lc-code-curve-${index}" d="M${x(0)+6} ${tip}L${x(0)+20} ${label-5}"/><text class="lc-dc-label lc-dc-label-${index}" x="${x(0)+27}" y="${label}">DC · ${title(row)}</text></g>`;
    }).join('');
  const passband = focus === 'bandwidth' ? `<rect class="lc-passband" x="${left}" y="${top}" width="${x(1)-left}" height="${bottom-top}"/><text class="lc-passband-label" x="${x(.5)}" y="47" text-anchor="middle">Полоса линии</text><path class="lc-passband-edge" d="M${x(1)} 52V${bottom}"/>` : '';
  const clockLine = rows[1].spectrum.find(line => line.frequency === 1);
  const clockY = y(Math.max(-60,Math.min(30,10*Math.log10(Math.max(1e-12,clockLine.power)))));
  const clock = focus === 'clock' ? `<g data-clock-component><circle class="lc-dc-dot lc-dc-dot-1" cx="${x(1)}" cy="${clockY}" r="5"/><path class="lc-dc-leader lc-code-curve-1" d="M${x(1)+6} ${clockY}h16"/><text class="lc-dc-label lc-dc-label-1" x="${x(1)+27}" y="${clockY+5}">Такт: Rб</text></g>` : '';
  return `<svg viewBox="0 0 900 425" role="img" aria-label="Один общий график спектров: ${rows.map(title).join(' и ')} по 16384 случайным битам, включая постоянную составляющую при нулевой частоте.">${passband}<text x="104" y="23">Уровень спектра мощности, дБ</text>${legend}${vertical}${horizontal}${curves}${dc}${clock}<text x="858" y="400" text-anchor="end">Частота / битовая скорость (f/Rб)</text><text class="lc-reference" x="104" y="420">0 дБ = 1 отн. ед.² на единицу f/Rб</text></svg>`;
}

document.querySelectorAll('[data-line-spectrum]').forEach(root => {
  const focus = root.dataset.lineFocus ?? 'bandwidth';
  const isClock = root.dataset.lineSpectrum === 'hdb-clock';
  const keys = isClock ? ['hdb'] : root.dataset.lineSpectrum.split(',').map(key => key.trim());
  if ((!isClock && keys.length !== 2) || keys.some(key => !Object.hasOwn(CODE_TITLES,key))) throw new Error('Expected known codes');
  const codes = keys.map(key => packetCode(packet,key));
  if (isClock) codes.push({...codes[0],key:'hdbRectified',label:'После выпрямления',markers:[],levels:codes[0].levels.map(Math.abs)});
  const rows = codes.map(code => {
    return {...code,dc:code.levels.reduce((sum,value)=>sum+value,0)/code.levels.length,spectrum:packetSpectrum(code)};
  });
  const chain = isClock ? '<ol class="lc-clock-chain" aria-label="Один способ восстановления такта"><li>HDB-3</li><li>Выпрямление</li><li>Выделение Rб</li><li>Подстройка тактового генератора</li></ol>' : '';
  root.innerHTML = `<div class="line-spectrum-comparison line-channel-demo course-demo" data-code-first="${rows[0].key}" data-code-second="${rows[1].key}">
    ${chain}<div class="lc-legend">${rows.map((row,index) => `<span><i class="lc-key-code-${index}"></i>${title(row)}</span>`).join('')}</div>
    <div class="lc-output"><div class="lc-scroll" tabindex="0" role="region" aria-label="Временные диаграммы сравниваемых сигналов">${timeSvg(rows)}</div><div class="lc-scroll" data-spectrum tabindex="0" role="region" aria-label="Один общий спектр по 16384 случайным битам">${spectrumSvg(rows,focus)}</div></div>
    <p class="lc-note">Один и тот же случайный набор из 16 384 битов. Сверху -- фрагмент из 24 битов, снизу -- спектры по всей последовательности. ${focus === 'bandwidth' ? 'Выделена полоса линии 0--Rб, проходящая без ослабления.' : isClock ? 'Оранжевая кривая относится к обработке сигнала в приёмнике.' : 'Импульсы обоих кодов имеют одинаковую длительность; меняется полярность единиц.'}</p>
  </div>`;
});

document.querySelectorAll('[data-line-spectrum-method]').forEach(root => {
  root.textContent = 'Для всех кодов используется один воспроизводимый случайный набор из 16 384 равновероятных независимых битов. Усреднённая оценка спектральной плотности мощности рассчитывается по всей последовательности без вычитания среднего: постоянная составляющая остаётся в спектре при f = 0. Окно анализа придаёт дискретным составляющим конечную ширину. Шкала в децибелах общая для всех кодов, без нормировки на собственный максимум.';
});
