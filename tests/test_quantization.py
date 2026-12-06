"""Numerical invariants of the instructional quantizers and sampling model."""
from pathlib import Path
import subprocess

ROOT = Path(__file__).resolve().parents[1]


def test_sampled_tone_spectral_lines_and_coincident_coefficients():
    script = r"""
import assert from 'node:assert/strict';
import {sampledTone, sampledToneSpectrum} from './course/interactives/sampling-model.js';
const near = (a, b) => Math.abs(a - b) < 1e-9;
for (const [f, fs] of [[1.2, 2], [1.2, 3.4], [2.4, 1], [.2, 5]]) {
  const spectrum = sampledToneSpectrum(f, fs);
  assert.deepEqual(spectrum.original.map(p => p.frequencyKhz), [-f, f]);
  assert(spectrum.sampled.every(p => Math.abs(p.frequencyKhz) <= 8 && near(p.amplitude, .5)));
  assert.equal(new Set(spectrum.sampled.map(p => p.frequencyKhz)).size, spectrum.sampled.length);
  const alias = sampledTone(f, fs).apparentKhz;
  assert(spectrum.sampled.some(p => near(p.frequencyKhz, alias)));
  assert(spectrum.sampled.some(p => near(p.frequencyKhz, -alias)));
  for (const p of spectrum.sampled) {
    assert(spectrum.sampled.some(q => near(q.frequencyKhz, -p.frequencyKhz) && near(q.amplitude, p.amplitude)));
    assert([-1, 1].some(sign => near((p.frequencyKhz-sign*f)/fs, Math.round((p.frequencyKhz-sign*f)/fs))));
  }
}
// Coinciding lines at Nyquist and DC add as complex coefficients, not magnitudes.
for (const f of [1, 2]) {
  const spectrum = sampledToneSpectrum(f, 2);
  assert(spectrum.sampled.every(p => near(p.amplitude, Math.abs(Math.cos(.4)))));
}
"""
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                            text=True, capture_output=True, check=False)
    assert result.returncode == 0, result.stderr


def test_quantization_bounds_overload_and_companding():
    script = r"""
import assert from 'node:assert/strict';
import {quantize, quantizedWave} from './course/interactives/quantization-model.js';
import {errorExtent, errorChart} from './course/interactives/quantization-plot.js';
import {sampledTone} from './course/interactives/sampling-model.js';
for (let bits = 2; bits <= 8; bits++) {
  let last = -Infinity;
  for (let k = -1000; k <= 1000; k++) {
    const x = k / 1000;
    const u = quantize(x, bits);
    assert(Math.abs(u.error) <= 1 / 2 ** bits + 1e-12);
    for (const law of ['uniform', 'log']) {
      const q = quantize(x, bits, law);
      assert(q.lower <= x + 1e-12 && x <= q.upper + 1e-12);
      assert(q.reconstructed >= q.lower && q.reconstructed <= q.upper);
      assert.equal(parseInt(q.word, 2), q.index);
      assert.equal(q.word.length, bits);
    }
    const q = quantize(x, bits, 'log');
    assert(q.reconstructed >= last);
    last = q.reconstructed;
  }
}
assert(quantize(1.4, 4).overloaded);
assert(Math.abs(quantize(1.4, 4).error) > 1 / 16);
assert.equal(quantize(1.4, 4).word, quantize(1, 4).word);
assert.equal(quantize(-1.4, 4).word, quantize(-1, 4).word);
assert(quantizedWave(.1, 4, 'log').rmsError < quantizedWave(.1, 4).rmsError);
assert(quantizedWave(.9, 4, 'log').rmsError > quantizedWave(.9, 4).rmsError);
assert.equal(quantizedWave(.7, 4).overloads, 0);
assert(quantizedWave(1.4, 4).overloads > 0);
// The error plot must remain readable without clipping at every UI setting.
for (let bits = 2; bits <= 8; bits++) {
  for (let step = 2; step <= 28; step++) {
    const u = quantizedWave(step * .05, bits);
    const c = quantizedWave(step * .05, bits, 'log');
    for (const comparison of [null, c]) {
      const extent = errorExtent(u, comparison);
      const peak = Math.max(u.maxError, comparison?.maxError ?? 0);
      assert(extent >= peak * 1.15);
      assert(peak / extent > .5, 'Errors must occupy a useful part of the axis');
      for (const wave of [u, comparison].filter(Boolean)) {
        assert(wave.samples.every(p => Math.abs(p.error) < extent));
      }
      const svg = errorChart(u, comparison);
      assert(!/NaN|Infinity|undefined/.test(svg));
      assert.equal((svg.match(/class="q-error-uniform"/g) ?? []).length, 33);
      assert.equal((svg.match(/class="q-error-log"/g) ?? []).length, comparison ? 33 : 0);
    }
  }
}
const complexU = quantizedWave(.8, 4);
const complexL = quantizedWave(.8, 4, 'log');
// Repeated sinusoidal cycles isolate amplitude from changes in waveform.
for (const t of [.125, .25, .375, .625, .75, .875]) {
  assert(Math.abs(complexU.original(t) / complexU.original(t + 3) - .5) < 1e-12);
}
for (let k = 0; k <= 4000; k++) assert(Math.abs(complexU.original(k / 1000)) <= .8 + 1e-12);
for (const t of [1.75, 2.25]) {
  assert(Math.abs(complexU.original(t - 1e-8) - complexU.original(t + 1e-8)) < 1e-6);
}
assert(Math.abs(Math.max(...complexU.samples.map(p => Math.abs(p.value))) - .8) < 1e-12);
assert.equal(complexU.overloads, 0);
for (let k = 0; k < 33; k++) assert.equal(complexU.samples[k].value, complexL.samples[k].value);
const localRms = (wave, predicate) => {
  const points = wave.samples.filter(predicate);
  return Math.sqrt(points.reduce((s, p) => s + p.error ** 2, 0) / points.length);
};
const quiet = p => Math.abs(p.value) < .1, peak = p => Math.abs(p.value) > .3;
assert(localRms(complexL, quiet) < localRms(complexU, quiet));
assert(localRms(complexL, peak) > localRms(complexU, peak));
assert(quantizedWave(1.4, 4).overloads > 0);
const tone = sampledTone(1.2, 2);
assert(tone.aliases);
for (const p of tone.samples) assert(Math.abs(tone.apparent(p.timeMs) - p.amplitude) < 1e-10);
assert.equal(sampledTone(1.2, 3).aliases, false);
"""
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                            text=True, capture_output=True, check=False)
    assert result.returncode == 0, result.stderr
