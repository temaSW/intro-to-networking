import {SHAPES, experiment, normalizeSpectra} from './intro-mixing-model.js';

const fmt = n => Number(n.toFixed(4)).toLocaleString('ru-RU');
const node = (tag, text, cls) => { const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n; };
let serial = 0;

// Keep extrema and edges when plotting the denser pulse calculation.
function plotIndices(values) {
  const indices = [], stride = Math.max(1, Math.ceil(values.length / 1000));
  for (let start = 0; start < values.length; start += stride) {
    const end = Math.min(start + stride, values.length);
    let low = start, high = start;
    for (let i = start + 1; i < end; i++) {
      if (values[i] < values[low]) low = i;
      if (values[i] > values[high]) high = i;
    }
    indices.push(...new Set([start, low, high, end - 1].sort((a, b) => a - b)));
  }
  return indices;
}

function chart(signals, times, spectral, limit, visible, normalized = false, spectralMax = 3) {
  const left = 60, right = 700, top = 20, bottom = 205;
  const x = v => left + v / (spectral ? limit : 4) * (right - left);
  const y = v => bottom - (spectral ? v / spectralMax : (v + 2) / 4) * (bottom - top);
  const ticks = spectral ? Array.from({length: 7}, (_, i) => limit * i / 6) : [0, 1, 2, 3, 4];
  let svg = `<svg viewBox="0 0 730 265" role="img" aria-label="Оба источника и результат: ${spectral ? 'амплитудный спектр' : 'временной график от 0 до 4 мс'}">`;
  for (const v of ticks) svg += `<line class="intro-lab-grid" x1="${x(v)}" x2="${x(v)}" y1="${top}" y2="${bottom}"/><text x="${x(v)}" y="229" text-anchor="middle">${fmt(v)}</text>`;
  for (const v of spectral ? [0, spectralMax / 4, spectralMax / 2, 3 * spectralMax / 4, spectralMax] : [-2, -1, 0, 1, 2]) svg += `<line class="intro-lab-grid" x1="${left}" x2="${right}" y1="${y(v)}" y2="${y(v)}"/><text x="49" y="${y(v) + 5}" text-anchor="end">${fmt(v)}</text>`;
  signals.forEach((data, i) => {
  if (!visible[i]) return;
  const cls = ['intro-lab-input', 'intro-mixing-second', 'intro-lab-output'][i];
  if (spectral) {
    for (const line of data.lines.filter(l => l.frequency <= limit && l.amplitude >= .001)) svg += `<line class="${cls}" x1="${x(line.frequency)}" x2="${x(line.frequency)}" y1="${bottom}" y2="${y(line.amplitude)}"><title>${['Источник 1', 'Источник 2', 'Результат'][i]}: ${fmt(line.frequency)} кГц; ${fmt(line.amplitude)}</title></line><circle class="${cls} intro-lab-tip" cx="${x(line.frequency)}" cy="${y(line.amplitude)}" r="${[6, 4, 2][i]}"/>`;
  } else {
    const path = plotIndices(data.values).map((index, i) => `${i ? 'L' : 'M'}${x(times[index]).toFixed(2)},${y(data.values[index]).toFixed(2)}`).join(' ');
    svg += `<path class="${cls}" d="${path}"/>`;
  }
  });
  svg += `<text x="380" y="258" text-anchor="middle">${spectral ? 'Частота, кГц' : 'Время, мс'}</text><text x="16" y="115" text-anchor="middle" transform="rotate(-90 16 115)">${spectral ? normalized ? 'A / A₁' : 'Амплитуда' : 'Значение сигнала'}</text></svg>`;
  return svg;
}

export function mountMixingLab(root) {
  if (root.dataset.mounted) return;
  const id = `mixing-${++serial}`;
  const sources = [{shape: 'sine', frequency: .5, amplitude: 1, levels: 'bipolar', widthPercent: 5}, {shape: 'sine', frequency: 1.5, amplitude: 1, levels: 'bipolar', widthPercent: 5}];
  let operation = 'sum', limit = 30, spectralScale = 'normalized';
  const visible = [true, true, true];
  const controls = node('div', null, 'intro-mixing-controls'), plots = node('div'), status = node('p', '', 'intro-lab-status');
  status.setAttribute('role', 'status');
  const toolbar = node('div', null, 'intro-mixing-toolbar');
  const expand = node('button', 'На весь экран'); expand.type = 'button';
  expand.setAttribute('aria-expanded', 'false');
  expand.setAttribute('aria-label', 'Развернуть интерактив на весь экран');
  expand.title = 'Выход из полноэкранного режима -- Escape';
  toolbar.append(expand);
  let dialog = null, placeholder = null, savedOverflow = '';
  const isExpanded = () => document.fullscreenElement === root || Boolean(dialog?.open);
  function syncExpansion() {
    const active = isExpanded();
    expand.textContent = active ? 'Свернуть' : 'На весь экран';
    expand.setAttribute('aria-expanded', String(active));
    expand.setAttribute('aria-label', active ? 'Свернуть интерактив (Escape)' : 'Развернуть интерактив на весь экран');
  }
  function closeDialog() {
    if (!dialog) return;
    const host = dialog; dialog = null;
    placeholder.replaceWith(root); placeholder = null;
    document.documentElement.style.overflow = savedOverflow;
    host.remove(); syncExpansion(); expand.focus({preventScroll: true});
  }
  function openDialog() {
    placeholder = document.createComment('intro-mixing-position'); root.before(placeholder);
    dialog = node('dialog', null, 'intro-mixing-fullscreen');
    dialog.setAttribute('aria-label', 'Два сигнала: полноэкранный интерактив');
    dialog.addEventListener('cancel', event => { event.preventDefault(); closeDialog(); });
    dialog.addEventListener('close', closeDialog);
    savedOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.append(dialog); dialog.append(root); dialog.showModal();
    syncExpansion(); expand.focus({preventScroll: true});
  }
  expand.addEventListener('click', async () => {
    if (dialog) { closeDialog(); return; }
    if (document.fullscreenElement === root) { await document.exitFullscreen(); return; }
    if (root.requestFullscreen && document.fullscreenEnabled) {
      try { await root.requestFullscreen(); } catch { openDialog(); }
    } else openDialog();
  });
  document.addEventListener('fullscreenchange', () => {
    const wasExpanded = expand.getAttribute('aria-expanded') === 'true'; syncExpansion();
    if (wasExpanded && !isExpanded()) expand.focus({preventScroll: true});
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !isExpanded()) return;
    event.preventDefault();
    if (dialog) closeDialog();
    else document.exitFullscreen();
  });
  const fields = [], pulseReadouts = [];
  function select(parent, text, options, value, change) {
    const label = node('label', text), control = node('select'); control.id = `${id}-${fields.length}`; label.htmlFor = control.id;
    for (const [v, caption] of options) { const opt = node('option', caption); opt.value = v; control.append(opt); }
    control.value = value; control.addEventListener('change', () => { change(control.value); draw(); });
    parent.append(label, control); fields.push(control); return control;
  }
  sources.forEach((source, i) => {
    const group = node('fieldset'); group.append(node('legend', `Источник ${i + 1}: x${i + 1}(t)`));
    select(group, `Форма ${i + 1}`, Object.entries(SHAPES), source.shape, v => { source.shape = v; showShapeOptions(); });
    const levels = select(group, `Уровни меандра ${i + 1}`, [['bipolar', '−A / +A'], ['unipolar', '0 / +A']], source.levels, v => { source.levels = v; });
    const width = select(group, `Длительность импульса ${i + 1}, % периода`, [1, 2, 5, 10, 20].map(v => [String(v), String(v)]), String(source.widthPercent), v => { source.widthPercent = Number(v); });
    const pulseInfo = node('p', '', 'intro-mixing-pulse-info'); pulseReadouts.push(pulseInfo); group.append(pulseInfo);
    function showShapeOptions() {
      const hidden = source.shape !== 'square';
      levels.hidden = hidden; levels.disabled = hidden; levels.previousElementSibling.hidden = hidden;
      width.hidden = source.shape !== 'pulse'; width.disabled = width.hidden; width.previousElementSibling.hidden = width.hidden;
      pulseInfo.hidden = width.hidden;
    }
    showShapeOptions();
    for (const [key, caption, min, max, step] of [['frequency', 'Частота, кГц', .5, 10, .5], ['amplitude', 'Амплитуда', 0, 1, .1]]) {
      const label = node('label', `${caption} ${i + 1}`), row = node('div', null, 'intro-mixing-pair');
      const slider = node('input'), number = node('input'); slider.type = 'range'; number.type = 'number'; number.inputMode = 'decimal';
      slider.id = `${id}-${fields.length}`; label.htmlFor = slider.id; number.setAttribute('aria-label', `${caption} ${i + 1}: точное значение`);
      for (const input of [slider, number]) {
        input.min = String(min); input.max = String(max); input.step = String(step); input.value = String(source[key]); fields.push(input);
        input.addEventListener('input', () => {
          if (!input.value.trim() || !input.validity.valid) { input.setAttribute('aria-invalid', 'true'); status.textContent = 'Проверьте выделенное значение. На графиках сохранён предыдущий расчёт.'; return; }
          source[key] = Number(input.value); for (const linked of [slider, number]) { linked.value = input.value; linked.removeAttribute('aria-invalid'); } draw();
        });
      }
      row.append(slider, number); group.append(label, row);
    }
    controls.append(group);
  });
  const processing = node('fieldset'); processing.append(node('legend', 'Операция'));
  select(processing, 'Результат y(t)', [['sum', 'Сложить: x₁ + x₂'], ['product', 'Умножить: x₁ · x₂']], operation, v => { operation = v; });
  select(processing, 'Спектр: верхняя граница, кГц', [12, 30, 60, 120].map(v => [String(v), String(v)]), String(limit), v => { limit = Number(v); });
  select(processing, 'Амплитуда спектра', [['normalized', 'Относительно первой гармоники'], ['absolute', 'Абсолютная']], spectralScale, v => { spectralScale = v; });
  processing.append(node('p', 'Время -- 0–4 мс. Нормировка отдельная для каждого сигнала: A₁ = 1. Значения сигналов и абсолютные амплитуды -- в условных единицах.'));
  controls.append(processing);
  const legend = node('div', null, 'intro-mixing-legend');
  ['Источник 1: x₁', 'Источник 2: x₂', 'Результат: y'].forEach((caption, i) => {
    const label = node('label', null, `intro-mixing-key intro-mixing-key-${i}`), checkbox = node('input');
    checkbox.type = 'checkbox'; checkbox.checked = true;
    checkbox.addEventListener('change', () => { visible[i] = checkbox.checked; draw(); });
    const swatch = node('span', null, 'intro-mixing-swatch'); swatch.setAttribute('aria-hidden', 'true');
    label.append(checkbox, swatch, document.createTextNode(caption)); legend.append(label);
  });
  const details = node('details'), summary = node('summary', 'Численные показания результата'); details.append(summary);
  const normalizationInfo = node('div', null, 'intro-mixing-normalization');
  const readings = node('div', null, 'intro-table'); details.append(readings);
  function draw() {
    const invalid = fields.find(f => f.getAttribute('aria-invalid') === 'true');
    status.textContent = invalid ? 'Проверьте выделенное значение. Расчёт использует последние допустимые параметры.' : '';
    const data = experiment(...sources, operation);
    const normalized = spectralScale === 'normalized';
    const spectra = normalized ? normalizeSpectra(data.signals, ...sources, operation) : data.signals;
    let peak = 1;
    for (const signal of spectra) for (const line of signal.lines) if (line.frequency <= limit) peak = Math.max(peak, line.amplitude);
    const spectralMax = normalized ? peak <= 1.25 ? 1.25 : Math.ceil(peak * 1.1) : 3;
    normalizationInfo.replaceChildren(); normalizationInfo.hidden = !normalized;
    if (normalized) spectra.forEach((signal, i) => {
      const name = ['Источник 1', 'Источник 2', 'Результат'][i];
      normalizationInfo.append(node('p', signal.reference
        ? `${name}: первая гармоника ${fmt(signal.reference.frequency)} кГц, A₁ = ${fmt(signal.reference.amplitude)}.`
        : `${name}: первой гармоники нет; нормированный спектр не определён. Абсолютный спектр доступен через переключатель.`));
    });
    sources.forEach((source, i) => { pulseReadouts[i].textContent = `Длительность τ = ${fmt(10 * source.widthPercent / source.frequency)} мкс; период T = ${fmt(1000 / source.frequency)} мкс.`; });
    root.dataset.operation = operation;
    root.dataset.spectralScale = spectralScale;
    root.dataset.resultLines = JSON.stringify(data.signals[2].lines.filter(l => l.frequency <= limit && l.amplitude >= .001));
    plots.replaceChildren();
    const row = node('div', null, 'intro-lab-plots intro-mixing-row');
      for (const spectral of [false, true]) {
        const figure = node('figure'), scroll = node('div', null, 'intro-lab-plot'); scroll.tabIndex = 0;
        scroll.setAttribute('role', 'region'); scroll.setAttribute('aria-label', spectral ? 'Общий спектр источников и результата' : 'Общий временной график источников и результата');
        scroll.innerHTML = chart(spectral ? spectra : data.signals, data.times, spectral, limit, visible, normalized, spectralMax);
        figure.append(node('figcaption', spectral ? normalized ? 'Нормированный амплитудный спектр' : 'Абсолютный амплитудный спектр' : 'Сигналы во времени'), scroll); row.append(figure);
      }
      plots.append(row);
    const output = data.signals[2];
    readings.replaceChildren(node('p', `Абсолютные показания. Среднее значение результата: ${fmt(output.mean)}. Частота 0 кГц соответствует постоянной составляющей; высота её линии -- модуль среднего.`));
    const table = node('table'), head = node('tr'); head.append(node('th', 'Частота, кГц'), node('th', 'Амплитуда')); const thead = node('thead'); thead.append(head); table.append(thead);
    const body = node('tbody');
    for (const line of output.lines.filter(l => l.frequency <= limit && l.amplitude >= .001)) { const row = node('tr'); row.append(node('td', fmt(line.frequency)), node('td', fmt(line.amplitude))); body.append(row); }
    table.append(body); readings.append(table);
  }
  root.replaceChildren(toolbar, controls, status, legend, plots, normalizationInfo, node('p', 'Показан односторонний амплитудный спектр. Для меандра, треугольника, пилы и коротких импульсов составляющие продолжаются за пределами выбранного диапазона; линии ниже 0,001 выбранной шкалы не отображаются. Фазы источников фиксированы. Снимите отметку в легенде, чтобы скрыть сигнал и рассмотреть совпадающие линии.'), details);
  root.dataset.mounted = 'true'; draw();
}

document.querySelectorAll('[data-mixing-lab]').forEach(mountMixingLab);
