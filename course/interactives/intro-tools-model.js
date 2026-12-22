// Numerical validation for the introductory practice. Explanations need human review.
export function parseNumber(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim().replaceAll('−', '-');
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(text)) return null;
  const number = Number(text.replace(',', '.'));
  return Number.isFinite(number) ? number : null;
}

export function parseList(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  const parts = value.trim().split(';');
  const numbers = parts.map(parseNumber);
  return numbers.some(n => n === null) ? null : numbers;
}

const number = (name, label, expected, hint, absolute = null) => ({
  name, label, kind: 'number', hint,
  check: value => {
    const n = parseNumber(value);
    const tolerance = absolute ?? (Math.abs(expected) * 0.015 || 1e-9);
    return n !== null && Math.abs(n - expected) <= tolerance + Number.EPSILON;
  },
});
const db = (name, label, expected, hint) => number(name, label, expected, hint, 0.06);
const choice = (name, label, options, expected, hint) => ({
  name, label, kind: 'choice', options, hint, check: value => value === expected,
});
const list = (name, label, expected, hint, ordered = false, absolute = null) => ({
  name, label, kind: 'list', hint,
  check: value => {
    const numbers = parseList(value);
    if (!numbers || numbers.length !== expected.length) return false;
    const actual = ordered ? numbers : [...numbers].sort((a, b) => a - b);
    const target = ordered ? expected : [...expected].sort((a, b) => a - b);
    return actual.every((n, i) => Math.abs(n - target[i]) <= (absolute ?? (Math.abs(target[i]) * 0.015 || 1e-9)));
  },
});
const note = (name, label) => ({name, label, kind: 'note'});
const group = (title, fields) => ({title, fields});
const yesNo = [['yes', 'Да'], ['no', 'Нет']];
const powerHint = 'Проверьте опорную мощность 1 мВт, знак логарифма и перевод единиц.';
const gainHint = 'Усиление прибавляется, потери вычитаются. Различайте дБ и дБм.';
const spectrumHint = 'Сопоставьте частоту, амплитуду и единицы с исходным спектром.';
const filterHint = 'Проверьте каждую частоту по границам полосы; границы включены.';

export const tasks = {
  mixing: {
    title: '3. Сложение и умножение сигналов',
    groups: [group('Прогноз и наблюдение', [
      list('sum_f', 'Частоты суммы', [1, 3], spectrumHint),
      list('sum_a', 'Амплитуды суммы по возрастанию частот', [1, 1], spectrumHint, true),
      list('product_f', 'Частоты произведения', [2, 4], spectrumHint),
      list('product_a', 'Амплитуды произведения по возрастанию частот', [.5, .5], spectrumHint, true),
      list('half_a', 'Амплитуды после уменьшения второго источника', [.25, .25], spectrumHint, true),
      choice('shift', 'Изменились ли частоты?', yesNo, 'no', spectrumHint),
      number('mean', 'Среднее произведения одинаковых синусоид', .5, 'Сопоставьте положительные и отрицательные значения результата.'),
      number('double_f', 'Ненулевая частота произведения одинаковых синусоид', 2, spectrumHint),
      number('double_a', 'Амплитуда линии на ненулевой частоте', .5, spectrumHint),
      choice('square_constant', 'Постоянно ли произведение одинаковых меандров?', yesNo, 'yes', 'Рассмотрите произведение на обоих уровнях меандра.'),
      number('square_value', 'Значение произведения одинаковых меандров', 1, 'Перемножьте значения источников на каждом участке.'),
      note('explanation', 'Сравните формы, сложение и умножение на своём примере'),
    ])],
  },
  ratios: {
    title: '1. Разы и децибелы',
    groups: [group('Отношения по мощности и амплитуде', [
      ...[[0.1, '0,1', 'r01'], [0.5, '0,5', 'r05'], [1, '1', 'r1'], [2, '2', 'r2'], [4, '4', 'r4'], [10, '10', 'r10'], [100, '100', 'r100']].flatMap(([ratio, text, key]) => [
        db(`${key}_power`, `Отношение ${text} по мощности, дБ`, 10 * Math.log10(ratio), 'Проверьте формулу отношения мощностей и знак логарифма.'),
        db(`${key}_amplitude`, `Отношение ${text} по амплитуде, дБ`, 20 * Math.log10(ratio), 'Проверьте формулу отношения амплитуд и знак логарифма.'),
      ]),
    ])],
  },
  radio: {
    title: '2. Радиолиния: расчёт в мВт и дБм',
    groups: [group('Коэффициенты и мощности', [
      number('k_amp', 'Коэффициент усилителя', 10 ** 1.7, 'Переведите усиление в линейное отношение мощностей.'),
      number('k_feed', 'Коэффициент фидера', 10 ** -0.3, 'Учтите знак потерь.'),
      number('k_tx', 'Выигрыш передающей антенны', 10 ** 0.9, 'Используйте определение дБи через отношение плотностей мощности.'),
      number('k_path', 'Коэффициент среды', 1e-8, 'Переведите потери трассы в линейный коэффициент.'),
      number('k_rx', 'Выигрыш приёмной антенны', 1, 'Найдите отношение, соответствующее данному усилению.'),
      number('input_mw', 'Вход усилителя, мВт', 1, powerHint),
      number('amp_mw', 'Выход усилителя, мВт', 10 ** 1.7, 'Умножьте входную мощность на коэффициент усилителя.'),
      number('feed_mw', 'Вход передающей антенны, мВт', 10 ** 1.4, 'Учтите усилитель и фидер.'),
      number('eirp_mw', 'ЭИИМ передающей антенны, мВт', 10 ** 2.3, 'Учтите направленный выигрыш передающей антенны.'),
      number('rx_mw', 'Вход приёмника, мВт', 10 ** -5.7, 'Проверьте все коэффициенты, включая среду и приёмную антенну.'),
      db('amp_dbm', 'Выход усилителя, дБм', 17, gainHint),
      db('feed_dbm', 'Вход передающей антенны, дБм', 14, gainHint),
      db('eirp_dbm', 'ЭИИМ передающей антенны, дБм', 23, 'Прибавьте усиление передающей антенны к подведённому уровню.'),
      db('rx_dbm', 'Вход приёмника, дБм', -57, 'Учтите потери трассы и усиление приёмной антенны.'),
      number('ratio', 'Итоговое отношение мощностей', 10 ** -5.7, 'Перемножьте коэффициенты всего тракта.'),
      db('total_db', 'Итоговое изменение, дБ', -57, 'Сложите усиления и потери со знаками.'),
    ])],
  },
  spectrum: {
    title: '3. Ваши ответы: спектр',
    groups: [
      group('1. Период и частота', [
        number('f1', 'Период 1 мс: частота, кГц', 1, 'Используйте f = 1/T и проверьте единицы.'),
        number('f025', 'Период 0,25 мс: частота, кГц', 4, 'Используйте f = 1/T и проверьте единицы.'),
        number('f2', 'Период 2 мс: частота, кГц', 0.5, 'Используйте f = 1/T и проверьте единицы.'),
        list('order', 'Частоты по возрастанию, кГц', [0.5, 1, 4], 'Расположите найденные частоты по возрастанию.', true),
        choice('half', 'Половина периода за 1 мс: какой T?', [['1', '1 мс'], ['0.25', '0,25 мс'], ['2', '2 мс']], '2', 'Сравните время наблюдения с периодом.'),
      ]),
      group('2--3. Частоты спектральных линий', [
        number('a_low', 'A: нижняя частота, кГц', 1, spectrumHint),
        number('a_high', 'A: верхняя частота, кГц', 5, spectrumHint),
        number('a_span', 'A: разность крайних частот, кГц', 4, spectrumHint),
        number('b_low', 'B: нижняя частота, кГц', 2, spectrumHint),
        number('b_high', 'B: верхняя частота, кГц', 10, spectrumHint),
        number('b_span', 'B: разность крайних частот, кГц', 8, spectrumHint),
        number('span_ratio', 'Во сколько раз размах B больше A?', 2, spectrumHint),
      ]),
      group('4. Уменьшение амплитуд A вдвое', [
        number('amp1', 'Амплитуда на 1 кГц, В', 0.5, spectrumHint),
        number('amp3', 'Амплитуда на 3 кГц, В', 0.2, spectrumHint),
        number('amp5', 'Амплитуда на 5 кГц, В', 0.1, spectrumHint),
        choice('shift', 'Изменилось положение линий?', yesNo, 'no', 'Отделите изменение амплитуды от изменения частоты.'),
        note('explanation', 'Опишите наблюдения при изменении частот и амплитуд'),
      ]),
    ],
  },
  filter: {
    title: '4. Как выделить полезный сигнал',
    groups: [group('Фильтрация', [
      list('frequencies', 'Частоты восстановленного сигнала, кГц', [1, 3], filterHint),
      list('amplitudes', 'Амплитуды восстановленного сигнала, В', [1, .4], spectrumHint, true),
      list('images', 'Высокочастотные составляющие после умножения, кГц', [9, 11], 'Посмотрите на спектр до ФНЧ.'),
      number('tone', 'Частота после демодуляции, кГц', 1, filterHint),
      number('hum_cut', 'Срез ФВЧ для подавления наводки, Гц', 100, filterHint, 0),
      number('fdma_low', 'Нижняя граница канала, кГц', 5.5, filterHint, 0),
      number('fdma_high', 'Верхняя граница канала, кГц', 6.5, filterHint, 0),
      number('fdma_width', 'Ширина канала, кГц', 1, 'Найдите разность частот среза.', 0),
      note('explanation', 'Что потеряется при выделении одной несущей?'),
    ])],
  },
  combined: {
    title: '5. Ваши ответы: уровни и полоса',
    groups: [
      group('1. Прогноз и уровни до фильтра', [
        choice('prediction', 'Уровень после кабеля и усилителя вместе', [['up', 'Увеличится'], ['down', 'Уменьшится'], ['same', 'Не изменится']], 'up', gainHint),
        ...[[10, -30], [12, -20], [14, -30]].flatMap(([f, p]) => [
          db(`cable${f}`, `${f} кГц: после кабеля, дБм`, p - 6, gainHint),
          db(`amp${f}`, `${f} кГц: после усилителя, дБм`, p - 6 + 10, gainHint),
        ]),
      ]),
      group('2. Выходные спектры и выбор фильтра', [
        list('filter_i_f', 'Фильтр I: прошедшие частоты, кГц', [10, 12, 14], filterHint),
        list('filter_i_p', 'Фильтр I: уровни в порядке роста частот, дБм', [-26, -16, -26], gainHint, true, 0.06),
        list('filter_ii_f', 'Фильтр II: прошедшие частоты, кГц', [12], filterHint),
        db('filter_ii_p', 'Фильтр II: уровень прошедшей линии, дБм', -16, gainHint),
        number('width_i', 'Ширина полосы фильтра I, кГц', 6, 'Вычтите нижнюю границу полосы из верхней.'),
        number('width_ii', 'Ширина полосы фильтра II, кГц', 2, 'Вычтите нижнюю границу полосы из верхней.'),
        choice('selected', 'Какой фильтр сохраняет все линии?', [['I', 'Фильтр I'], ['II', 'Фильтр II']], 'I', filterHint),
      ]),
      group('3--4. Требование по уровню и рост потерь', [
        choice('meets', 'Исходный тракт: все уровни достаточны?', yesNo, 'yes', 'Сравните каждую прошедшую линию с требованием.'),
        db('reserve', 'Минимальный запас, дБ', 1, 'Вычтите требуемый уровень из наименьшего фактического.'),
        ...[[10, -29], [12, -19], [14, -29]].map(([f, p]) => db(`new${f}`, `Дополнительные потери: ${f} кГц, дБм`, p, gainHint)),
        choice('new_meets', 'После роста потерь: все уровни достаточны?', yesNo, 'no', 'Проверьте каждую линию заново.'),
        db('new_gain', 'Новое минимальное усиление, дБ', 12, 'Учитывайте исходный запас и найдите усиление из неравенства.'),
        note('explanation', '5. Почему нужно отдельно проверять частоты и уровни?'),
      ]),
    ],
  },
  extra: {
    title: 'Сигнал и шум в приёмнике',
    groups: [group('Сигнал и шум', [
      db('noise', 'Шум в 1 МГц, дБм', -114, 'Выразите полосу в герцах и учтите плотность шума.'),
      db('wide_noise', 'Шум в 10 МГц, дБм', -104, 'Учтите изменение ширины полосы.'),
      db('wide_snr', 'SNR в 10 МГц, дБ', 10, 'Сравните сигнал с шумом в новой полосе.'),
      db('ideal_s', 'Сигнал при NF 0 дБ, дБм', -74, gainHint),
      db('ideal_n', 'Шум при NF 0 дБ, дБм', -94, gainHint),
      db('real_s', 'Сигнал при NF 6 дБ, дБм', -74, 'Учитывайте усиление полезного сигнала.'),
      db('real_n', 'Шум при NF 6 дБ, дБм', -88, 'Учтите усиление входного шума и NF.'),
      db('real_snr', 'SNR при NF 6 дБ, дБ', 14, 'Сравните выходные уровни.'),
      db('limit', 'Максимальный NF, дБ', 5, 'Сравните входной SNR с требуемым выходным.'),
      choice('helps', 'Поможет ли повышение усиления?', yesNo, 'no', 'Сравните изменения обоих уровней при постоянном NF.'),
      db('snr', 'SNR до усилителя, дБ', 20, 'Вычтите уровень шума из уровня сигнала.'),
      number('ratio', 'Отношение мощностей в разах', 100, 'Переведите SNR из дБ в отношение мощностей.'),
      db('new_snr', 'SNR после идеального усилителя, дБ', 20, 'Учтите усиление и сигнала, и уже присутствующего шума.'),
      note('explanation', 'Объясните, что произошло с SNR'),
    ])],
  },
};

export function checkTask(name, answers = {}) {
  const task = tasks[name];
  if (!Object.hasOwn(tasks, name)) throw new RangeError('Unknown task');
  return Object.fromEntries(task.groups.flatMap(g => g.fields).map(field => {
    const value = typeof answers[field.name] === 'string' ? answers[field.name] : '';
    if (field.kind === 'note') return [field.name, {
      ok: null, message: value.trim() ? 'Записано. Содержание пояснения обсудите с преподавателем.' : 'Пояснение пока не записано; оно не оценивается автоматически.',
    }];
    const ok = field.check(value);
    return [field.name, {ok, message: ok ? 'Верно.' : !value.trim() ? 'Введите ответ.' : field.hint}];
  }));
}
