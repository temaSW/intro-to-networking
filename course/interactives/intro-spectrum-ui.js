import {filterInput, passBand, samples} from './intro-spectrum-model.js';

let serial = 0;
const fmt = n => Number(n.toFixed(3)).toLocaleString('ru-RU');
function el(tag, text, cls) { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; }
function button(text, fn) { const b = el('button', text); b.type = 'button'; b.addEventListener('click', fn); return b; }

function plot(lines, output, band, kind, hum, points) {
  const left = 60, right = 700, top = 25, bottom = 235;
  const duration = hum ? 40 : 4;
  const time = kind === 'time', maximum = time ? duration : hum ? 1.2 : 12;
  const x = value => left + value / maximum * (right - left);
  const y = value => time ? bottom - (value + 3) / 6 * (bottom - top) : bottom - value / 3 * (bottom - top);
  const ticks = time ? [0, 1, 2, 3, 4].map(v => v*duration/4) : [0, 2, 4, 6, 8, 10, 12].map(v => v*maximum/12);
  const yticks = time ? [-3, -2, -1, 0, 1, 2, 3] : [0, 1, 2, 3];
  const title = time ? 'Сигнал во времени' : 'Амплитудный спектр';
  let svg = `<svg viewBox="0 0 730 295" role="img" aria-label="${title}, ${time ? duration + ' мс' : hum ? '1200 Гц' : '12 кГц'}">`;
  if (band && !time) svg += `<rect class="intro-lab-band" x="${x(band[0])}" y="${top}" width="${x(band[1]) - x(band[0])}" height="${bottom - top}"/>`;
  for (const v of ticks) svg += `<line class="intro-lab-grid" x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${bottom}"/><text x="${x(v)}" y="260" text-anchor="middle">${fmt(!time && hum ? v*1000 : v)}</text>`;
  for (const v of yticks) svg += `<line class="intro-lab-grid" x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/><text x="49" y="${y(v) + 5}" text-anchor="end">${fmt(v)}</text>`;
  const path = values => values.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(2)},${y(v).toFixed(2)}`).join(' ');
  const trace = (values, cls) => time
    ? `<path class="${cls}" d="${path(samples(values, 1201, duration))}"/>`
    : values.map(line => `<line class="${cls}" x1="${x(line.frequency)}" x2="${x(line.frequency)}" y1="${bottom}" y2="${y(line.amplitude)}"/><circle class="${cls} intro-lab-tip" cx="${x(line.frequency)}" cy="${y(line.amplitude)}" r="${cls.endsWith('output') ? 6 : 3}"/>`).join('');
  if (time && points) {
    svg += points.map(([t,v]) => `<line class="intro-lab-input" x1="${x(t)}" x2="${x(t)}" y1="${y(0)}" y2="${y(v)}"/><circle class="intro-lab-tip intro-lab-input" cx="${x(t)}" cy="${y(v)}" r="3"/>`).join('');
  } else svg += trace(lines, 'intro-lab-input');
  if (output) svg += trace(output, 'intro-lab-output');
  if (band && !time) for (const v of band) svg += `<line class="intro-lab-boundary" x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${bottom}"/>`;
  svg += `<text x="380" y="287" text-anchor="middle">${time ? 'Время, мс' : hum ? 'Частота, Гц' : 'Частота, кГц'}</text><text x="16" y="133" text-anchor="middle" transform="rotate(-90 16 133)">${time ? 'Напряжение, В' : 'Амплитуда, В'}</text></svg>`;
  return svg;
}

export function mountSpectrumLab(root) {
  if (root.dataset.mounted) return;
  const id = 'filter-' + ++serial;
  const experiments = {
    sampling: ['Восстановление', 'low', 'Отсчёты взяты с частотой 8 кГц. Выделите исходный сигнал из повторяющегося спектра. Показаны отсчёты и копии спектра в пределах 12 кГц.'],
    demod: ['Демодуляция', 'low', 'Тон 1 кГц передали на несущей 5 кГц с подавлением несущей. В приёмнике сигнал умножили на удвоенное синфазное опорное колебание 5 кГц. Восстановите тон.'],
    hum: ['Наводка 50 Гц', 'high', 'В аудиотракт проникла наводка от сети питания. Уберите гул 50 Гц, сохранив полезные тоны 400 и 800 Гц.'],
    fdma: ['Каналы FDMA', 'band', 'Три передатчика работают одновременно на несущих 2, 6 и 10 кГц. Каждый передаёт тон 500 Гц с амплитудной модуляцией. Выделите средний канал вместе с его боковыми составляющими.'],
  };
  const presets = el('div', null, 'intro-lab-presets');
  const description = el('p'), group = el('fieldset'), modes = el('div', null, 'intro-lab-presets');
  const ranges = el('div', null, 'intro-lab-band-controls');
  group.append(el('legend', 'Фильтр'), modes, ranges);
  const controls = el('div', null, 'intro-lab-controls');
  controls.append(group);
  const inputKey = el('span', null, 'intro-lab-key-input');
  const states = {};
  let input, state, hum, scale;
  function switchExperiment(name) {
    const [, initial, text] = experiments[name];
    hum = name === 'hum';
    scale = hum ? 1000 : 1;
    const max = hum ? 1200 : 12;
    state = states[name] ??= {mode: initial, low: [0,max], high: [0,max], band: [0,max]};
    input = filterInput(name);
    inputKey.textContent = input.points ? 'Отсчёты и их спектр' : 'До фильтра';
    description.textContent = text;
    root.dataset.preset = name;
    for (const b of presets.children) b.setAttribute('aria-pressed', String(b.value === name));
    selectMode(state.mode);
  }
  function selectMode(mode) {
    state.mode = mode;
    for (const b of modes.children) b.setAttribute('aria-pressed', String(b.value === mode));
    ranges.replaceChildren();
    const active = [];
    for (const i of mode === 'band' ? [0,1] : [mode === 'low' ? 1 : 0]) {
      const row = el('div', null, 'intro-lab-pair');
      const label = (i ? 'Верхняя' : 'Нижняя') + ' частота среза, ' + (hum ? 'Гц' : 'кГц');
      const caption = el('label', label), slider = el('input'), number = el('input');
      slider.type = 'range'; number.type = 'number'; number.inputMode = 'decimal';
      slider.id = id + '-' + i; caption.htmlFor = slider.id;
      number.setAttribute('aria-label', label + ', точное значение');
      active.push([i, number]);
      for (const field of [slider, number]) {
        field.min = '0'; field.max = hum ? '1200' : '12'; field.step = hum ? '10' : '0.5';
        field.value = state[mode][i];
        field.addEventListener('input', () => {
          if (field === slider) number.value = slider.value;
          const valid = number.value !== '' && number.validity.valid;
          number.setAttribute('aria-invalid', String(!valid));
          if (valid) slider.value = number.value;
          const next = [...state[mode]];
          for (const [index, control] of active) {
            if (!control.value || !control.validity.valid) {
              status.textContent = 'Проверьте диапазон и шаг частоты среза. Графики сохраняют предыдущие значения.'; return;
            }
            next[index] = Number(control.value);
          }
          if (mode === 'band' && next[0] >= next[1]) {
            status.textContent = 'Нижний срез должен быть ниже верхнего. На графиках сохранён предыдущий результат.'; return;
          }
          state[mode] = next; draw();
        });
      }
      row.append(caption, slider, number); ranges.append(row);
    }
    draw();
  }
  for (const [key, [title]] of Object.entries(experiments)) {
    const b = button(title, () => switchExperiment(key)); b.value = key; presets.append(b);
  }
  for (const [key, title] of [['low','ФНЧ'], ['high','ФВЧ'], ['band','Полосовой фильтр']]) {
    const b = button(title, () => selectMode(key)); b.value = key; modes.append(b);
  }
  const status = el('p', null, 'intro-lab-status'); status.setAttribute('role', 'status');
  const legend = el('div', null, 'intro-lab-legend'); legend.append(inputKey);
  legend.append(el('span', 'После фильтра', 'intro-lab-key-output'), el('span', 'Полоса пропускания', 'intro-lab-key-band'));
  const plots = el('div', null, 'intro-lab-plots');
  const frames = ['Сигнал во времени', 'Амплитудный спектр'].map(title => {
    const figure = el('figure'), scroll = el('div', null, 'intro-lab-plot');
    scroll.tabIndex = 0; scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', title + '; на узком экране доступна прокрутка');
    figure.append(el('figcaption', title), scroll); plots.append(figure); return scroll;
  });
  const detail = el('details'), data = el('div', null, 'intro-table'); data.tabIndex = 0; data.setAttribute('role', 'region'); data.setAttribute('aria-label', 'Числовые данные спектра');
  detail.append(el('summary', 'Данные спектра'), data);
  function draw() {
    status.textContent = '';
    const band = state[state.mode].map(v => v / scale);
    const lines = input.lines, output = passBand(lines, ...band);
    frames[0].innerHTML = plot(lines, output, null, 'time', hum, input.points);
    frames[1].innerHTML = plot(lines, output, band, 'spectrum', hum);
    data.innerHTML = `<table><thead><tr><th>Частота, ${hum ? 'Гц' : 'кГц'}</th><th>Исходная амплитуда, В</th><th>После фильтра, В</th></tr></thead><tbody>${lines.map(line => `<tr><td>${fmt(line.frequency * scale)}</td><td>${fmt(line.amplitude)}</td><td>${fmt(output.find(o => o.frequency === line.frequency)?.amplitude ?? 0)}</td></tr>`).join('')}</tbody></table>`;
    root.dataset.lines = String(lines.length);
    root.dataset.outputLines = String(output.length);
  }
  root.replaceChildren(presets, description, controls, status, legend, plots, detail);
  root.dataset.mounted = 'true'; switchExperiment('sampling');
}

document.querySelectorAll('[data-spectrum-lab]').forEach(mountSpectrumLab);
