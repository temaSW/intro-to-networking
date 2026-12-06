import {frequencyTranslation} from './frequency-translation-model.js';

const number = value => value.toLocaleString('ru-RU', {maximumFractionDigits: 3});

function mixer(row) {
  return `<svg viewBox="0 0 900 165" role="img" aria-label="Идеальный умножитель: сигнал s₁(t) и несущая частотой ${number(row.carrier)} Гц дают произведение s₂(t).">
    <text x="80" y="44">Сигнал основной полосы s₁(t)</text><path class="ft-wire" d="M80 66H421m-8-5 8 5-8 5"/>
    <circle class="ft-mixer" cx="450" cy="66" r="29"/><text class="ft-times" x="450" y="75" text-anchor="middle">×</text>
    <path class="ft-wire ft-transmitted" d="M479 66H820m-8-5 8 5-8 5"/><text x="570" y="44">Передаваемый сигнал s₂(t)</text>
    <path class="ft-wire ft-carrier" d="M450 128V96m-5 8 5-8 5 8"/><text x="450" y="153" text-anchor="middle">Несущая: cos(2πfсt), fс = ${number(row.carrier)} Гц</text>
  </svg>`;
}

function timePlot(row) {
  const left = 95, right = 858, x = t => left + t / 40 * (right - left);
  const rows = [['baseband','s₁(t)',95],['oscillator','Несущая',230],['transmitted','s₂(t)',365]];
  const grid = [0,10,20,30,40].map(t => `<path class="ft-grid" d="M${x(t)} 33V423"/><text x="${x(t)}" y="448" text-anchor="middle">${number(t)}</text>`).join('');
  return `<svg viewBox="0 0 900 480" role="img" aria-label="Временные диаграммы: исходный сигнал из гармоник 100 и 200 Гц, несущая ${number(row.carrier)} Гц и результат умножения. Общая ось времени 0--40 мс.">${grid}${rows.map(([key,label,center]) => {
    const path = row.samples.filter(point=>point.time<=.04).map((point,i) => `${i ? 'L' : 'M'}${x(point.time*1000).toFixed(2)} ${(center-point[key]*24).toFixed(2)}`).join('');
    return `<text class="ft-row-title" x="95" y="${center-62}">${label}</text><path class="ft-axis" d="M${left} ${center}H${right}"/><text x="83" y="${center-43}" text-anchor="end">2</text><text x="83" y="${center+5}" text-anchor="end">0</text><text x="83" y="${center+53}" text-anchor="end">−2</text><path class="ft-wave ft-${key}" d="${path}"/>`;
  }).join('')}<text x="858" y="475" text-anchor="end">Время, мс</text></svg>`;
}

function spectrumPlot(row) {
  const left = 95, right = 858, x = f => left + f / 2500 * (right-left);
  const grid = Array.from({length:6}, (_,i) => i*500).map(f => `<path class="ft-grid" d="M${x(f)} 45V140M${x(f)} 225V320"/><text x="${x(f)}" y="345" text-anchor="middle">${f}</text>`).join('');
  const stem = (line, baseline, index) => {
    const y = baseline - line.amplitude * 75;
    return `<g class="ft-tone-${index}"><path class="ft-stem" d="M${x(line.frequency)} ${baseline}V${y}"/><circle cx="${x(line.frequency)}" cy="${y}" r="4"/><text x="${x(line.frequency)}" y="${y-10}" text-anchor="middle">${number(line.amplitude)}</text></g>`;
  };
  return `<svg viewBox="0 0 900 405" role="img" aria-label="Спектры положительных частот. До умножения: 100 и 200 Гц. После: ${row.spectrum.map(p=>number(p.frequency)).join(', ')} Гц. Амплитуды гармоник показаны без нормировки.">
    <rect class="ft-band" x="${x(0)}" y="45" width="${x(200)-x(0)}" height="95"/><rect class="ft-band" x="${x(row.lower)}" y="225" width="${x(row.upper)-x(row.lower)}" height="95"/>
    ${grid}<text class="ft-row-title" x="95" y="25">До переноса: основная полоса</text><text class="ft-row-title" x="95" y="205">После умножения на несущую</text>
    <path class="ft-axis" d="M${left} 140H${right}M${left} 320H${right}"/>
    ${row.tones.map((tone,i)=>stem(tone,140,i)).join('')}${row.spectrum.map(line=>stem(line,320,line.tone)).join('')}
    <path class="ft-center" d="M${x(row.carrier)} 215V320"/><text class="ft-center-label" x="${x(row.carrier)+8}" y="240">fс = ${number(row.carrier)}</text>
    <text x="858" y="373" text-anchor="end">Частота, Гц</text><text class="ft-caption" x="95" y="398">Амплитудный спектр по всей записи: 44 100 отсчётов, 1 с, шаг 1 Гц.</text>
  </svg>`;
}

document.querySelectorAll('[data-frequency-translation]').forEach((root,index) => {
  root.innerHTML = `<div class="frequency-translation course-demo"><div class="ft-controls"><label for="ft-range-${index}">Частота несущей fс, Гц</label><input id="ft-range-${index}" data-carrier-range type="range" min="500" max="2000" step="50" value="1000"><input data-carrier-number type="number" min="500" max="2000" step="50" value="1000" aria-label="Частота несущей, Гц"></div><div class="ft-scroll ft-scheme" tabindex="0" role="region" aria-label="Схема переноса на рабочую частоту"></div><div class="ft-scroll ft-time" tabindex="0" role="region" aria-label="Временные диаграммы"></div><div class="ft-scroll ft-spectrum" tabindex="0" role="region" aria-label="Спектры до и после переноса"></div><p class="ft-summary" aria-live="polite"></p></div>`;
  const range = root.querySelector('[data-carrier-range]'), field = root.querySelector('[data-carrier-number]');
  const render = value => {
    const row = frequencyTranslation(value);
    range.value = field.value = value;
    root.querySelector('.ft-scheme').innerHTML = mixer(row);
    root.querySelector('.ft-time').innerHTML = timePlot(row);
    root.querySelector('.ft-spectrum').innerHTML = spectrumPlot(row);
    root.querySelector('.ft-summary').textContent = `Частоты на выходе: ${row.spectrum.map(p=>number(p.frequency)).join('; ')} Гц. Крайние составляющие: ${number(row.lower)}--${number(row.upper)} Гц; расстояние между ними -- 400 Гц.`;
  };
  [range,field].forEach(input => input.addEventListener('input', () => {
    if (input.value !== '' && input.validity.valid) render(Number(input.value));
  }));
  render(1000);
});
