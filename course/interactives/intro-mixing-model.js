import {fft} from './impulse-ask-model.js';

export const SHAPES = Object.freeze({sine: 'Синусоида', square: 'Меандр', triangle: 'Треугольник', saw: 'Пила', pulse: 'Короткие импульсы'});
export const COUNT = 8192;
export const PULSE_COUNT = 32768;
export const DURATION_MS = 4;

export function validateSource(source) {
  const width = source.widthPercent ?? 5;
  if (source.shape === 'pulse' && (!Number.isFinite(width) || width < 1 || width > 20)) throw new RangeError('Invalid pulse width');
  if (source.levels !== undefined && !['bipolar', 'unipolar'].includes(source.levels)) throw new RangeError('Invalid levels');
  if (!Object.hasOwn(SHAPES, source.shape) || !Number.isFinite(source.frequency) || source.frequency < .5 || source.frequency > 10 || !Number.isInteger(source.frequency * 2) || !Number.isFinite(source.amplitude) || source.amplitude < 0 || source.amplitude > 1) throw new RangeError('Invalid source');
}

// A is the peak excursion, not RMS. Square waves also support levels 0..A.
export function valueAt(source, time) {
  const phase = ((source.frequency * time % 1) + 1) % 1;
  let value;
  switch (source.shape) {
    case 'sine': value = Math.cos(2 * Math.PI * phase); break;
    case 'square':
      value = phase < .25 || phase >= .75 ? 1 : -1;
      if (source.levels === 'unipolar') value = (value + 1) / 2;
      break;
    case 'triangle': value = 1 - 4 * Math.min(phase, 1 - phase); break;
    case 'saw': value = 2 * ((phase + .5) % 1) - 1; break;
    case 'pulse': value = Math.min(phase, 1 - phase) < (source.widthPercent ?? 5) / 200 ? 1 : 0; break;
    default: throw new RangeError('Unknown shape');
  }
  return source.amplitude * value;
}

export function analyze(values) {
  const {real, imag} = fft(values);
  const lines = [];
  for (let i = 0; i <= values.length / 2; i++) {
    const amplitude = Math.hypot(real[i], imag[i]) / values.length * (i === 0 || i === values.length / 2 ? 1 : 2);
    if (amplitude > 1e-8) lines.push({frequency: i / DURATION_MS, amplitude});
  }
  return {lines, mean: real[0] / values.length};
}

export function experiment(first, second, operation = 'sum') {
  validateSource(first); validateSource(second);
  if (!['sum', 'product'].includes(operation)) throw new RangeError('Invalid operation');
  // Midpoint sampling avoids assigning arbitrary values to jumps at sample boundaries.
  const count = first.shape === 'pulse' || second.shape === 'pulse' ? PULSE_COUNT : COUNT;
  const times = Float64Array.from({length: count}, (_, i) => (i + .5) * DURATION_MS / count);
  const a = times.map(t => valueAt(first, t)), b = times.map(t => valueAt(second, t));
  const result = a.map((v, i) => operation === 'sum' ? v + b[i] : v * b[i]);
  return {times, signals: [a, b, result].map(values => ({values, ...analyze(values)}))};
}

// Possible continuous-wave harmonics keep small sampling aliases from becoming
// the reference of a product. Frequencies are integer multiples of 0.5 kHz.
function harmonics(source) {
  if (source.amplitude === 0) return [];
  const support = [];
  for (let n = -64; n <= 64; n++) {
    let present;
    switch (source.shape) {
      case 'sine': present = Math.abs(n) === 1; break;
      case 'square': present = Math.abs(n) % 2 === 1 || (n === 0 && source.levels === 'unipolar'); break;
      case 'triangle': present = Math.abs(n) % 2 === 1; break;
      case 'saw': present = n !== 0; break;
      case 'pulse': present = n === 0 || Math.abs(Math.sin(Math.PI * n * (source.widthPercent ?? 5) / 100)) > 1e-10; break;
    }
    if (present) support.push(n * source.frequency * 2);
  }
  return support;
}

export function normalizeSpectra(signals, first, second, operation) {
  const sources = [first, second];
  const productSupport = new Set();
  if (operation === 'product') {
    for (const a of harmonics(first)) for (const b of harmonics(second)) if (a + b > 0) productSupport.add(a + b);
  }
  return signals.map((signal, i) => {
    let reference;
    if (i < 2) reference = signal.lines.find(line => line.frequency === sources[i].frequency);
    else if (operation === 'sum') {
      const frequencies = sources.filter(source => source.amplitude > 0).map(source => source.frequency);
      reference = signal.lines.find(line => line.frequency === Math.min(...frequencies));
    } else reference = signal.lines.find(line => line.frequency > 0 && productSupport.has(line.frequency * 2));
    return {...signal, reference: reference ?? null, lines: reference ? signal.lines.map(line => ({...line, amplitude: line.amplitude / reference.amplitude})) : []};
  });
}
