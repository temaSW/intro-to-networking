import {CODE_TITLES} from './line-channel-model.js';
import {CLOCK_CODES, clockRecovery} from './clock-recovery-model.js';
import {clockLoopSpectra} from './clock-loop-model.js';

const loopCache = new Map();

const explanations = {
  nrz: ['Изменения уровня → фазовое сравнение → генератор', 'На серии одинаковых битов переходов нет. Приёмник продолжает считать интервалы собственным генератором, и ошибка накапливается.'],
  rz: ['Передние фронты импульсов → фазовое сравнение → генератор', 'Каждая единица даёт ориентир на границе бита, даже в серии единиц. На длинной серии нулей ориентиров нет.'],
  amiRz: ['Выпрямление → передние фронты → фазовое сравнение → генератор', 'После выпрямления импульсы обеих полярностей дают одинаковые ориентиры. Чередование знаков устраняет DC, но не паузу на серии нулей.'],
  hdb: ['Выпрямление → передние фронты → фазовое сравнение → генератор', 'Вставки B/V добавляют импульсы на серии нулей. Поэтому генератор регулярно получает поправку и не остаётся без ориентиров надолго.'],
  manchester: ['Переходы в середине бита → фазовое сравнение → генератор', 'Переход есть в каждом бите. При уже установленной синхронизации приёмник отличает обязательные переходы в середине от возможных переходов на границах.'],
};

function recoveryScheme(key) {
  const bipolar = key === 'amiRz' || key === 'hdb';
  const manchester = key === 'manchester';
  const block = (x, width, lines, extra = '') => `<g class="cr-scheme-block ${extra}"><rect x="${x}" y="78" width="${width}" height="72" rx="5"/>${lines.map((line, i) => `<text x="${x + width / 2}" y="${114 - (lines.length - 1) * 10 + i * 20}" text-anchor="middle">${line}</text>`).join('')}</g>`;
  const arrow = path => `<path class="cr-wire" d="${path}"/>`;
  return `<svg class="cr-scheme" viewBox="0 0 1000 325" role="img" aria-label="Схема восстановления такта ${CODE_TITLES[key]}: ${explanations[key][0]}; фильтр контура сглаживает фазовую ошибку, а фаза управляемого генератора возвращается по обратной связи в фазовый детектор${manchester ? ' и блок выбора переходов в середине бита' : ''}.">
    <text class="lc-code" x="16" y="28">Контур тактовой синхронизации</text>
    <text x="16" y="69">${CODE_TITLES[key]}</text><text x="16" y="100">s(t)</text>
    ${arrow('M20 114H100m-7-4 7 4-7 4')}
    ${block(100, 130, bipolar ? ['Выпрямитель', '|s(t)|'] : ['Ограничитель', 'уровней'])}
    ${arrow('M230 114H260m-7-4 7 4-7 4')}
    ${block(260, 160, manchester ? ['Выбор переходов', 'в середине бита'] : key === 'nrz' ? ['Детектор', 'обоих фронтов'] : ['Детектор', 'передних фронтов'])}
    <text class="cr-small" x="440" y="65" text-anchor="middle">Ориентиры</text>${arrow('M420 114H465m-7-4 7 4-7 4')}
    ${block(465, 145, ['Фазовый', 'детектор'])}
    <text x="630" y="96" text-anchor="middle">Δφ</text>${arrow('M610 114H650m-7-4 7 4-7 4')}
    ${block(650, 125, ['Фильтр', 'контура'])}
    <text x="795" y="96" text-anchor="middle">u</text>${arrow('M775 114H815m-7-4 7 4-7 4')}
    ${block(815, 155, ['Управляемый', 'генератор'], 'cr-scheme-generator')}
    <path class="cr-output-wire" d="M892 150V205H972m-7-4 7 4-7 4"/><text x="972" y="231" text-anchor="end">Восстановленный такт Rб</text>
    <circle class="cr-junction" cx="892" cy="180" r="3"/>
    ${arrow('M892 180V278H537V150m-4 7 4-7 4 7')}
    ${manchester ? `${arrow('M537 278H340V150m-4 7 4-7 4 7')}<circle class="cr-junction" cx="537" cy="278" r="3"/>` : ''}
    <text class="cr-small" x="${manchester ? 615 : 715}" y="307" text-anchor="middle">Обратная связь: фаза местного такта</text>
    ${[60,245,440,630,795,985].map((x,i) => `<g class="cr-probe"><circle cx="${x}" cy="${i === 5 ? 231 : 139}" r="10"/><text x="${x}" y="${i === 5 ? 235 : 143}" text-anchor="middle">${i+1}</text></g>`).join('')}
  </svg>`;
}

function spectrumPlot(spectrum, stage, maximum) {
  const left = 55, right = 470, top = 30, bottom = 205;
  const x = f => left + f / maximum * (right - left);
  const y = db => bottom - (db + 100) / 130 * (bottom - top);
  const ticks = maximum === 4 ? [0,1,2,3,4] : [0,.05,.1,.15,.2,.25];
  const grid = ticks.map(f => `<path class="lc-grid" d="M${x(f)} ${top}V${bottom}"/><text x="${x(f)}" y="227" text-anchor="middle">${f === 0 ? '0 · DC' : String(f).replace('.',',')}</text>`).join('')
    + [20,0,-40,-80,-100].map(db => `<path class="lc-grid" d="M${left} ${y(db)}H${right}"/><text x="46" y="${y(db)+5}" text-anchor="end">${db}</text>`).join('');
  const path = spectrum.filter(p => p.frequency <= maximum).map((p,i) => `${i ? 'L' : 'M'}${x(p.frequency).toFixed(2)} ${y(Math.max(-100, Math.min(30, 10*Math.log10(Math.max(1e-14,p.power))))).toFixed(2)}`).join('');
  return `<svg viewBox="0 0 500 258" role="img" aria-label="Спектр в точке ${stage+1}: частоты от 0 до ${maximum} Rб, уровень от минус 100 до плюс 30 дБ. Постоянная составляющая включена."><text x="55" y="18">Спектральная плотность, дБ</text>${grid}<path class="cr-stage-spectrum ${stage === 5 ? 'cr-stage-clock' : ''}" d="${path}"/><text x="470" y="251" text-anchor="end">f / Rб</text></svg>`;
}

function stageSpectra(key) {
  if (!loopCache.has(key)) loopCache.set(key, clockLoopSpectra(key));
  const {spectra} = loopCache.get(key);
  const bipolar = key === 'amiRz' || key === 'hdb';
  const titles = ['Входной сигнал', bipolar ? 'После выпрямителя' : 'После ограничителя', 'Временные ориентиры', 'После фазового детектора', 'После фильтра контура', 'Выход генератора'];
  const notes = ['Сигнал выбранного линейного кода.', bipolar ? 'Обе полярности превращены в положительные импульсы.' : 'Идеальный сигнал уже имеет заданные уровни: спектр сохраняется.', 'Короткие импульсы в моменты найденных ориентиров.', 'Импульсы со знаком и величиной фазового рассогласования.', 'Сглаженный сигнал управления генератором.', 'Прямоугольный такт: основная составляющая около Rб и нечётные гармоники.'];
  return `<div class="cr-stage-grid">${spectra.map((spectrum,stage) => `<figure class="cr-stage-card"><figcaption><span class="cr-stage-number">${stage+1}</span> ${titles[stage]}</figcaption><div class="cr-stage-scroll" tabindex="0" role="region" aria-label="Спектр в точке ${stage+1}">${spectrumPlot(spectrum,stage,stage === 3 || stage === 4 ? .25 : 4)}</div><p>${notes[stage]}</p></figure>`).join('')}</div>`;
}

function diagram(row) {
  const {code, bits, references, ticks, error} = row;
  const left = 178, right = 960, x = t => left + t / bits.length * (right - left);
  const grid = Array.from({length: bits.length + 1}, (_, i) => `<path class="lc-grid" d="M${x(i)} 38V390"/>`).join('');
  const labels = [...bits].map((bit, i) => `<text x="${x(i + .5)}" y="23" text-anchor="middle">${bit}</text>`).join('');
  let wave = `M${left} ${97 - 25 * code.levels[0]}`;
  code.levels.forEach((value, i) => {wave += `L${x(i / 2)} ${97 - 25 * value}H${x((i + 1) / 2)}`;});
  const marks = code.markers.map((mark, i) => mark ? `<text class="lc-marker" x="${x(i + .25)}" y="57" text-anchor="middle">${mark}</text>` : '').join('');
  const refs = references.map(t => `<path class="cr-reference" d="M${x(t)} 198v-28l-3 6m3-6 3 6"/>`).join('');
  const ideal = Array.from({length: bits.length}, (_, i) => `<path class="cr-ideal" d="M${x(i)} 241v35"/>`).join('');
  const recovered = ticks.map(t => `<path class="cr-clock" d="M${x(t)} 254v28"/>`).join('');
  const errorPath = error.map((p, i) => `${i ? 'L' : 'M'}${x(p.time)} ${382 - p.value * 175}`).join('');
  const times = [0,4,8,12,16,20,24].map(t => `<text x="${x(t)}" y="414" text-anchor="middle">${t}</text>`).join('');
  return `<svg viewBox="0 0 1000 451" role="img" aria-label="Восстановление такта ${CODE_TITLES[code.key]}: сигнал, временные ориентиры, тактовые метки и накопление фазовой ошибки между коррекциями.">
    ${grid}${labels}<text class="lc-code" x="14" y="93">${CODE_TITLES[code.key]}</text><path class="lc-axis" d="M${left} 97H${right}"/><path class="cr-signal" d="${wave}"/>${marks}
    <text x="14" y="179">Ориентиры</text><text x="14" y="199">из сигнала</text><path class="lc-axis" d="M${left} 198H${right}"/>${refs}
    <text x="14" y="256">Тактовые метки</text><text x="14" y="276">приёмника</text>${ideal}${recovered}
    <text x="14" y="327">Ошибка фазы,</text><text x="14" y="349">доли Tб</text><text x="${left - 10}" y="386" text-anchor="end">0</text><text x="${left - 10}" y="334" text-anchor="end">0,3</text><path class="lc-axis" d="M${left} 382H${right}"/><path class="cr-error" d="${errorPath}"/>
    ${times}<text x="960" y="443" text-anchor="end">Время / Tб</text></svg>`;
}

document.querySelectorAll('[data-clock-recovery]').forEach((root, index) => {
  root.innerHTML = `<div class="course-demo line-channel-demo clock-recovery-demo"><label class="cr-control" for="clock-code-${index}">Линейный код <select id="clock-code-${index}">${CLOCK_CODES.map(key => `<option value="${key}" ${key === 'hdb' ? 'selected' : ''}>${CODE_TITLES[key]}</option>`).join('')}</select></label><p class="cr-chain"></p><div class="lc-scroll cr-scheme-plot" tabindex="0" role="region" aria-label="Блок-схема восстановления такта"></div><p class="lc-note cr-scheme-note">Фазовый детектор сравнивает временные ориентиры с местным тактом. Фильтр сглаживает ошибку Δφ, а управляющий сигнал u подстраивает генератор. Обратная связь замыкает контур ФАПЧ. Ниже -- упрощённая временная модель этого принципа.</p><div class="lc-scroll cr-plot" tabindex="0" role="region" aria-label="Сравнение сигнала и восстановленного такта"></div><p class="cr-explanation" aria-live="polite"></p><p class="lc-note">Серый пунктир -- точные границы битов, оранжевые метки -- такт приёмника. Генератор приёмника на 2% быстрее; между ориентирами он работает самостоятельно. Начальная синхронизация уже установлена. Для наглядности коррекция фазы мгновенная; шум, захват синхронизации и подстройка частоты здесь не моделируются.</p><div class="cr-spectra-section"><p class="cr-spectra-intro">Спектры в точках 1--6 рассчитаны для отдельной модели замкнутой ФАПЧ с фильтром и подстройкой частоты. Во всех кодах используется один случайный набор из 16 384 битов; показан установившийся режим. Начальное расхождение собственной частоты генератора -- +2%.</p><div class="cr-stage-plots"></div><p class="lc-note">Для сигналов ошибки и управления (4, 5) увеличен диапазон 0--0,25 Rб; для остальных точек показан диапазон 0--4 Rб. Среднее не вычитается: DC остаётся при f = 0. Шкала дБ фиксирована, каждый спектр рассчитан относительно единицы квадрата своей нормированной величины на единицу f/Rб. У сигналов в разных точках разные физические величины; абсолютные высоты между ними не характеризуют усиление контура.</p></div></div>`;
  const render = () => {
    const key = root.querySelector('select').value;
    root.querySelector('.cr-chain').textContent = explanations[key][0];
    root.querySelector('.cr-scheme-plot').innerHTML = recoveryScheme(key);
    root.querySelector('.cr-plot').innerHTML = diagram(clockRecovery(key));
    root.querySelector('.cr-explanation').textContent = explanations[key][1];
    root.querySelector('.cr-stage-plots').innerHTML = stageSpectra(key);
  };
  root.querySelector('select').addEventListener('change', render);
  render();
});
