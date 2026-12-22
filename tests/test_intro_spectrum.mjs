import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const {preset, spectralLines, passBand, samples, filterInput} = await import('data:text/javascript,' + encodeURIComponent(
  readFileSync(new URL('../course/interactives/intro-spectrum-model.js', import.meta.url), 'utf8')));
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`);

test('Reconstruction interpolates every sample and rejects both images', () => {
  const {points, lines} = filterInput('sampling');
  assert.deepEqual(lines.map(l => l.frequency), [1,3,5,7,9,11]);
  const recovered = samples(passBand(lines,0,4),33);
  points.forEach(([t,v], i) => { close(t,i/8); close(recovered[i][1],v); });
});

test('Mixer, mains pickup and FDMA agree with time-domain signals', () => {
  const cos = (f,t) => Math.cos(2*Math.PI*f*t);
  for (const [t,v] of samples(filterInput('demod').lines)) close(v,2*cos(1,t)*cos(5,t)**2);
  for (const [t,v] of samples(passBand(filterInput('hum').lines,.1,1.2),1201,40)) close(v,cos(.4,t)+.4*cos(.8,t));
  for (const [t,v] of samples(passBand(filterInput('fdma').lines,5.5,6.5))) close(v,(.5+.4*cos(.5,t))*cos(6,t));
});

test('A, B and half-amplitude cases match the existing practice independently', () => {
  assert.deepEqual(spectralLines(preset('A')), [{frequency: 1, amplitude: 1}, {frequency: 3, amplitude: .4}, {frequency: 5, amplitude: .2}]);
  assert.deepEqual(spectralLines(preset('B')), [{frequency: 2, amplitude: 1}, {frequency: 6, amplitude: .4}, {frequency: 10, amplitude: .2}]);
  assert.deepEqual(spectralLines(preset('half')).map(p => p.amplitude), [.5, .2, .1]);
  const a = preset('A'); a[0].frequency = 10;
  assert.equal(preset('A')[0].frequency, 1);
  assert.throws(() => preset('__proto__'), RangeError);
});

test('Frequency changes period; amplitude scaling preserves line positions and scales the whole waveform', () => {
  const one = samples([{frequency: 1, amplitude: 1}], 17);
  close(one[0][1], 1); close(one[1][1], 0); close(one[2][1], -1); close(one[4][1], 1);
  const two = samples([{frequency: 2, amplitude: 1}], 17);
  close(two[2][1], 1);
  const a = samples(spectralLines(preset('A'))), half = samples(spectralLines(preset('half')));
  for (let i = 0; i < a.length; i++) close(half[i][1], a[i][1] / 2);
  assert.equal(a.length, 1201); assert.equal(a[0][0], 0); assert.equal(a.at(-1)[0], 4);
});

test('A 0.5 kHz sinusoid occupies exactly two full periods in the fixed 4 ms window', () => {
  const values = samples([{frequency: .5, amplitude: 1}], 9);
  for (const index of [0, 4, 8]) close(values[index][1], 1);
  for (const index of [2, 6]) close(values[index][1], -1);
  close(values[4][0], 2); close(values[8][0], 4);
});

test('The ideal passband includes its boundaries and preserves amplitudes without mutating its input', () => {
  const a = spectralLines(preset('A')).map(Object.freeze); Object.freeze(a);
  assert.deepEqual(passBand(a, 0, 4), [{frequency: 1, amplitude: 1}, {frequency: 3, amplitude: .4}]);
  assert.deepEqual(passBand(a, 0, 5), a);
  assert.deepEqual(passBand(a, 3, 5), [{frequency: 3, amplitude: .4}, {frequency: 5, amplitude: .2}]);
  assert.deepEqual(passBand(a, 5, 5), [{frequency: 5, amplitude: .2}]);
  assert.deepEqual(passBand(a, 6, 8), []);
  assert.deepEqual(passBand(spectralLines(preset('B')), 0, 5), [{frequency: 2, amplitude: 1}]);
  const all = passBand(a, 0, 12); all[0].amplitude = 0;
  assert.equal(a[0].amplitude, 1);
});

test('Removing a component changes the waveform; passing everything is an exact identity', () => {
  const a = spectralLines(preset('A')), all = passBand(a, 0, 12), restricted = passBand(a, 0, 4);
  assert.deepEqual(samples(a), samples(all));
  close(samples(a)[0][1], 1.6); close(samples(restricted)[0][1], 1.4);
  assert.ok(samples([]).every(([, v]) => v === 0));
});

test('Coincident in-phase lines add, zero amplitudes and disabled components disappear', () => {
  assert.deepEqual(spectralLines([{frequency: 2, amplitude: 1, enabled: true}, {frequency: 2, amplitude: .5, enabled: true}]), [{frequency: 2, amplitude: 1.5}]);
  assert.deepEqual(spectralLines([{frequency: 2, amplitude: 0, enabled: true}, {frequency: 3, amplitude: 1, enabled: false}]), []);
  const extreme = spectralLines(Array.from({length: 3}, () => ({frequency: 10, amplitude: 1, enabled: true})));
  assert.equal(extreme[0].amplitude, 3);
  assert.ok(samples(extreme).every(([, v]) => Math.abs(v) <= 3));
});

test('Invalid parameters are rejected instead of silently drawing a different experiment', () => {
  for (const [lo, hi] of [[5, 4], [-1, 4], [0, 13], [NaN, 4]]) assert.throws(() => passBand([], lo, hi), RangeError);
  for (const tone of [{frequency: 0, amplitude: 1, enabled: true}, {frequency: 2, amplitude: 2, enabled: true}, {frequency: NaN, amplitude: 1, enabled: true}]) assert.throws(() => spectralLines([tone]), RangeError);
  assert.throws(() => samples([], 1), RangeError);
});
