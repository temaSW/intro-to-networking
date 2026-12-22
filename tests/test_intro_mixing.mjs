import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const encode = text => 'data:text/javascript,' + encodeURIComponent(text);
const fftModule = encode(readFileSync(new URL('../course/interactives/impulse-ask-model.js', import.meta.url), 'utf8'));
const model = readFileSync(new URL('../course/interactives/intro-mixing-model.js', import.meta.url), 'utf8').replace('./impulse-ask-model.js', fftModule);
const {experiment, valueAt, SHAPES, normalizeSpectra} = await import(encode(model));
const source = (frequency = 1, amplitude = 1, shape = 'sine') => ({frequency, amplitude, shape});
const close = (a, b, tol = 1e-10) => assert.ok(Math.abs(a - b) < tol, `${a} != ${b}`);
const peak = (signal, frequency) => signal.lines.find(l => l.frequency === frequency)?.amplitude ?? 0;

test('Sinusoidal sum and product match independent trigonometric identities', () => {
  const sum = experiment(source(1), source(3)).signals[2];
  assert.deepEqual(sum.lines.map(l => l.frequency), [1, 3]);
  close(peak(sum, 1), 1); close(peak(sum, 3), 1);
  const product = experiment(source(1), source(3), 'product').signals[2];
  assert.deepEqual(product.lines.map(l => l.frequency), [2, 4]);
  close(peak(product, 2), .5); close(peak(product, 4), .5);
  const half = experiment(source(1), source(3, .5), 'product').signals[2];
  close(peak(half, 2), .25); close(peak(half, 4), .25);
});

test('Coincident frequencies produce DC without doubling its amplitude', () => {
  const product = experiment(source(), source(), 'product').signals[2];
  close(product.mean, .5); close(peak(product, 0), .5); close(peak(product, 2), .5);
  close(peak(experiment(source(), source()).signals[2], 1), 2);
  const square = source(1, 1, 'square');
  const squared = experiment(square, square, 'product').signals[2];
  assert.ok(squared.values.every(v => v === 1));
  assert.deepEqual(squared.lines, [{frequency: 0, amplitude: 1}]);
});

test('Four bipolar shapes, harmonic structure and two periods at 0.5 kHz', () => {
  for (const shape of Object.keys(SHAPES).filter(shape => shape !== 'pulse')) {
    const s = source(.5, 1, shape);
    close(valueAt(s, .123), valueAt(s, 2.123));
    const data = experiment(s, source(1, 0)).signals[0];
    close(data.mean, 0, 1e-12);
    assert.ok(data.values.every(v => Math.abs(v) <= 1));
    close(peak(data, .5), shape === 'sine' ? 1 : shape === 'square' ? 4 / Math.PI : shape === 'triangle' ? 8 / Math.PI ** 2 : 2 / Math.PI, 1e-5);
    if (shape === 'saw') assert.ok(peak(data, 1) > .3);
    else close(peak(data, 1), 0);
  }
});

test('Mixed shapes are multiplied pointwise; model is immutable and bounded', () => {
  const a = Object.freeze(source(10, .7, 'saw')), b = Object.freeze(source(7.5, .3, 'triangle'));
  const data = experiment(a, b, 'product');
  for (let i = 0; i < data.times.length; i++) close(data.signals[2].values[i], data.signals[0].values[i] * data.signals[1].values[i]);
  assert.ok(data.signals[2].values.every(v => Math.abs(v) <= .21));
  assert.ok(data.times[0] > 0 && data.times.at(-1) < 4);
  assert.deepEqual(experiment(source(1, 0), source(1, 0)).signals[2].lines, []);
  for (const bad of [source(.75), source(0), source(11), source(1, -1), source(1, NaN), source(1, 1, '__proto__')]) assert.throws(() => experiment(bad, b), RangeError);
  assert.throws(() => experiment(a, b, 'divide'), RangeError);
});

test('Unipolar square has correct levels, DC and half the bipolar harmonic amplitudes', () => {
  const square = {...source(1, .8, 'square'), levels: 'unipolar'};
  const data = experiment(square, source(1, 0)).signals[0];
  assert.ok(data.values.every(v => v === 0 || v === .8));
  close(data.mean, .4); close(peak(data, 0), .4);
  close(peak(data, 1), 1.6 / Math.PI, 1e-5);
  close(peak(data, 2), 0);
  const unity = {...square, amplitude: 1};
  const result = experiment(unity, unity, 'product');
  assert.deepEqual(result.signals[2].values, result.signals[0].values);
  close(result.signals[2].mean, .5);
  assert.throws(() => experiment({...square, levels: 'unknown'}, source()), RangeError);
});

test('Narrow pulse trains match DC and sinc-shaped harmonic amplitudes', () => {
  const sinc = x => Math.sin(Math.PI * x) / (Math.PI * x);
  for (const widthPercent of [1, 5, 20]) {
    const pulse = {...source(1, 1, 'pulse'), widthPercent};
    const data = experiment(pulse, source(1, 0));
    const signal = data.signals[0], duty = widthPercent / 100;
    assert.equal(data.times.length, 32768);
    assert.ok(signal.values.every(v => v === 0 || v === 1));
    close(signal.mean, duty, .0001);
    for (const harmonic of [1, 3, 5, 20, 100]) close(peak(signal, harmonic), 2 * duty * Math.abs(sinc(harmonic * duty)), .0001);
    assert.equal(valueAt(pulse, duty / 2 - .0001), 1);
    assert.equal(valueAt(pulse, duty / 2 + .0001), 0);
    const squared = experiment(pulse, pulse, 'product');
    assert.deepEqual(squared.signals[2].values, squared.signals[0].values);
  }
  const shortest = {...source(10, 1, 'pulse'), widthPercent: 1};
  const sampled = experiment(shortest, source(1, 0)).signals[0];
  // The shortest pulse spans about eight samples; allow its edge quantization.
  close(sampled.mean, .01, .0003);
  assert.ok(sampled.values.some(v => v === 1));
  for (const widthPercent of [0, .5, 21, NaN, Infinity, '5']) assert.throws(() => experiment({...shortest, widthPercent}, source()), RangeError);
});

test('Each spectrum uses its own first harmonic, excludes DC and preserves absolute data', () => {
  const first = source(1, .6), second = source(3, .4);
  const data = experiment(first, second, 'product');
  const normalized = normalizeSpectra(data.signals, first, second, 'product');
  assert.deepEqual(normalized.map(s => s.reference.frequency), [1, 3, 2]);
  for (const signal of normalized) close(peak(signal, signal.reference.frequency), 1);
  close(peak(normalized[2], 4), 1); close(peak(data.signals[2], 2), .12);
  assert.equal(normalized[2].values, data.signals[2].values);
  const equal = experiment(source(), source(), 'product');
  const squared = normalizeSpectra(equal.signals, source(), source(), 'product')[2];
  assert.equal(squared.reference.frequency, 2); close(peak(squared, 0), 1);
  const pulse = {...source(1, .5, 'pulse'), widthPercent: 1};
  const pulses = experiment(pulse, source(1, 0));
  const pulseNorm = normalizeSpectra(pulses.signals, pulse, source(1, 0), 'sum');
  assert.equal(pulseNorm[0].reference.frequency, 1); close(peak(pulseNorm[0], 1), 1);
  assert.equal(pulseNorm[1].reference, null); assert.deepEqual(pulseNorm[1].lines, []);
  const square = source(1, 1, 'square'), constant = experiment(square, square, 'product');
  assert.equal(normalizeSpectra(constant.signals, square, square, 'product')[2].reference, null);
  close(peak(constant.signals[2], 0), 1);
});

test('High-frequency sampling aliases are not used as first harmonics', () => {
  const square = source(10, 1, 'square'), zero = source(1, 0);
  const sum = experiment(square, zero);
  assert.equal(normalizeSpectra(sum.signals, square, zero, 'sum')[2].reference.frequency, 10);
  const sine = source(10), product = experiment(sine, square, 'product');
  const normalized = normalizeSpectra(product.signals, sine, square, 'product');
  assert.equal(normalized[2].reference.frequency, 20);
  close(peak(normalized[2], 20), 1);
});
