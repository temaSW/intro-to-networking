import {receiver} from './intro-noise-model.js';

const fmt = value => value.toLocaleString('ru-RU', {maximumFractionDigits: 2});
function mount(root) {
  const params = [-100, 2, 10, 0];
  const panels = [...root.querySelectorAll('fieldset')];
  const displays = [...root.querySelectorAll('[data-levels]')];
  const status = root.querySelector('[role=status]');
  const controls = [];
  function draw() {
    const result = receiver(...params);
    [result.input, result.output].forEach(({signal, noise, snr}, i) => {
      const box = displays[i];
      for (const [key, value] of Object.entries({signal, noise})) {
        const row = box.querySelector('[data-power=' + key + ']');
        row.querySelector('b').textContent = fmt(value) + ' дБм';
        row.style.setProperty('--level', (value + 130) + '%');
      }
      box.querySelector('strong').textContent = 'SNR = ' + fmt(snr) + ' дБ';
    });
    root.querySelector('[data-breakdown]').textContent =
      'Усиленный входной шум ' + fmt(result.amplified) + ' дБм. ' +
      (result.added === null ? 'Усилитель не добавляет шум.' :
        'Собственный шум усилителя на выходе ' + fmt(result.added) + ' дБм.') +
      ' F = ' + fmt(result.factor) + '.';
  }
  const fields = [
    ['Сигнал на входе, дБм', -115, -70, 1],
    ['Полоса, МГц', .5, 10, .5],
    ['Усиление G, дБ', 0, 30, 1],
    ['Коэффициент шума NF, дБ', 0, 12, 1]
  ];
  fields.forEach(([label, min, max, step], i) => {
    const row = document.createElement('div');
    row.className = 'intro-lab-pair';
    const caption = document.createElement('label');
    caption.textContent = label;
    const slider = document.createElement('input'), number = document.createElement('input');
    slider.type = 'range'; number.type = 'number';
    slider.id = caption.htmlFor = 'noise-param-' + i;
    number.setAttribute('aria-label', label + ', точное значение');
    controls.push([slider, number]);
    for (const field of [slider, number]) {
      Object.assign(field, {min, max, step, value: params[i]});
      field.addEventListener('input', () => {
        if (field === slider) number.value = slider.value;
        const valid = number.value !== '' && number.validity.valid;
        number.setAttribute('aria-invalid', String(!valid));
        if (valid) slider.value = number.value;
        if (root.querySelector('[aria-invalid=true]')) {
          status.textContent = 'Проверьте выделенное поле. Сохранён предыдущий расчёт.';
          return;
        }
        status.textContent = '';
        controls.forEach(([, n], j) => { params[j] = n.valueAsNumber; });
        draw();
      });
    }
    row.append(caption, slider, number);
    panels[Math.floor(i / 2)].append(row);
  });
  displays.forEach(box => {
    for (const [key, title] of [['signal', 'Сигнал'], ['noise', 'Шум']]) {
      const row = document.createElement('div');
      row.dataset.power = key;
      row.innerHTML = title + '<b></b><div class="noise-track"></div>';
      box.append(row);
    }
    box.append(document.createElement('strong'));
  });
  draw();
}

document.querySelectorAll('[data-noise-lab]').forEach(mount);
