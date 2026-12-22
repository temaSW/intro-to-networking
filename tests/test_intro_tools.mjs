import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
const {parseNumber, parseList, tasks, checkTask} = await import('data:text/javascript,' + encodeURIComponent(
  readFileSync(new URL('../course/interactives/intro-tools-model.js', import.meta.url), 'utf8')));
const fixtures = JSON.parse(readFileSync(new URL('./intro_tools_fixtures.json', import.meta.url), 'utf8'));
const correct = results => Object.values(results).filter(r => r.ok !== null).every(r => r.ok);

test('Receiver noise budget agrees with thermal power and independent noise addition', async () => {
  const {receiver} = await import('data:text/javascript,' + encodeURIComponent(
    readFileSync(new URL('../course/interactives/intro-noise-model.js', import.meta.url), 'utf8')));
  const ideal = receiver(-94, 1, 20, 0);
  assert.equal(ideal.added, null);
  assert.equal(ideal.output.snr, ideal.input.snr);
  assert.ok(Math.abs(ideal.input.noise - 10*Math.log10(1.380649e-23*290*1e6*1000)) < .03);
  const real = receiver(-94, 1, 20, 6);
  assert.deepEqual(real.output, {signal:-74, noise:-88, snr:14});
  const mw = dbm => 10 ** (dbm / 10);
  assert.ok(Math.abs((mw(real.added)+mw(real.amplified))/mw(real.output.noise)-1) < 1e-10);
  assert.equal(receiver(-94,1,30,6).output.snr,real.output.snr);
  assert.equal(receiver(-94,10,20,6).output.snr,real.output.snr-10);
  assert.throws(() => receiver(-94,0,20,6), RangeError);
});

test('Locale numbers, scientific notation and Unicode minus are parsed without accepting partial expressions', () => {
  for (const [s, n] of [[' 0,001 ', .001], ['−20', -20], ['1e−4', .0001], ['2.5E+2', 250], ['.5', .5]]) assert.equal(parseNumber(s), n);
  for (const s of ['', ' ', null, undefined, '10 мВт', '10-3', '1/2', '1 000', 'NaN', 'Infinity', '1e999', '1,2.3', '--1']) assert.equal(parseNumber(s), null, String(s));
  assert.deepEqual(parseList('1; 0,4; −2'), [1, .4, -2]);
  for (const s of ['', '1;', ';1', '1;;3', '1;NaN']) assert.equal(parseList(s), null);
});

for (const [name, answers] of Object.entries(fixtures)) {
  test(`${name}: independent teacher answers pass; every missing or incorrect numerical answer fails`, () => {
    const frozen = Object.freeze({...answers});
    assert.ok(correct(checkTask(name, frozen)));
    const fields = tasks[name].groups.flatMap(g => g.fields);
    assert.equal(new Set(fields.map(f => f.name)).size, fields.length);
    assert.deepEqual(Object.keys(answers).sort(), fields.filter(f => f.kind !== 'note').map(f => f.name).sort());
    for (const key of Object.keys(answers)) {
      assert.equal(checkTask(name, {...answers, [key]: ''})[key].ok, false, key + ' empty');
      assert.equal(checkTask(name, {...answers, [key]: '999'})[key].ok, false, key + ' wrong');
    }
    for (const field of fields.filter(f => f.kind === 'note')) {
      const empty = checkTask(name, answers)[field.name];
      assert.equal(empty.ok, null);
      const filled = checkTask(name, {...answers, [field.name]: 'Произвольный, в том числе неверный, текст.'})[field.name];
      assert.equal(filled.ok, null);
      assert.match(filled.message, /обсудите/);
    }
  });
}

test('Ratios distinguish power from amplitude, preserve signs and allow rounding without accepting sizeable errors', () => {
  assert.equal(checkTask('ratios', {...fixtures.ratios, r2_power: '3'}).r2_power.ok, true);
  assert.equal(checkTask('ratios', {...fixtures.ratios, r2_power: '3.2'}).r2_power.ok, false);
  assert.equal(checkTask('ratios', {...fixtures.ratios, r2_amplitude: '3.01'}).r2_amplitude.ok, false);
  assert.equal(checkTask('ratios', {...fixtures.ratios, r05_power: '3.01'}).r05_power.ok, false);
  assert.equal(checkTask('ratios', {...fixtures.ratios, r1_power: '0'}).r1_power.ok, true);
  assert.equal(checkTask('ratios', {...fixtures.ratios, r1_power: ''}).r1_power.ok, false);
  assert.equal(checkTask('ratios', {...fixtures.ratios, r100_amplitude: '20'}).r100_amplitude.ok, false);
  assert.equal(checkTask('combined', {...fixtures.combined, filter_i_p: '-26.3;-16;-26'}).filter_i_p.ok, false);
  assert.equal(checkTask('radio', {...fixtures.radio, k_path: '0'}).k_path.ok, false);
  assert.equal(checkTask('radio', {...fixtures.radio, rx_mw: '0'}).rx_mw.ok, false);
  assert.equal(checkTask('radio', {...fixtures.radio, amp_mw: '20'}).amp_mw.ok, false);
  assert.equal(checkTask('radio', {...fixtures.radio, rx_dbm: '-55'}).rx_dbm.ok, false);
  assert.equal(checkTask('radio', {...fixtures.radio, k_amp: '100'}).k_amp.ok, false);
  assert.equal(checkTask('radio', {...fixtures.radio, amp_dbm: '20'}).amp_dbm.ok, false);
  assert.equal(checkTask('radio', {...fixtures.radio, rx_dbm: '-54'}).rx_dbm.ok, false);
});

test('Spectral sets allow frequency reordering; aligned amplitude lists and ordered answers retain their order', () => {
  assert.equal(checkTask('filter', {...fixtures.filter, frequencies: '3;1'}).frequencies.ok, true);
  assert.equal(checkTask('filter', {...fixtures.filter, frequencies: '1;1'}).frequencies.ok, false);
  assert.equal(checkTask('filter', {...fixtures.filter, frequencies: '1;3;5'}).frequencies.ok, false);
  assert.equal(checkTask('filter', {...fixtures.filter, amplitudes: '0.4;1'}).amplitudes.ok, false);
  assert.equal(checkTask('spectrum', {...fixtures.spectrum, order: '4;1;0.5'}).order.ok, false);
  assert.equal(checkTask('combined', {...fixtures.combined, filter_ii_p: '0'}).filter_ii_p.ok, false);
  assert.equal(checkTask('combined', {...fixtures.combined, new_gain: '13'}).new_gain.ok, false);
});

test('Unknown sections are rejected; empty input has no correct checked answers', () => {
  assert.throws(() => checkTask('unknown'), RangeError);
  assert.throws(() => checkTask('__proto__'), RangeError);
  for (const name of Object.keys(tasks)) assert.ok(Object.values(checkTask(name)).every(r => r.ok === false || r.ok === null));
});
