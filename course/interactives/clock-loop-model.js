import {fft, packetCode, randomBitPacket} from './line-channel-model.js';
import {CLOCK_CODES} from './clock-recovery-model.js';

const wrap = phase => phase - Math.floor(phase + .5);

// First-order loop filter and a frequency-controlled oscillator. Timing has
// already been acquired; there is no channel noise or acquisition algorithm.
export function clockLoopSignals(key, {count = 16384, rate = 32, warmup = 1024, detuning = .02} = {}) {
  if (!CLOCK_CODES.includes(key)) throw new RangeError('Unknown code');
  if (!Number.isInteger(count) || count < 512 || count > 16384 || !Number.isInteger(rate) || rate < 16 || rate > 64 || !Number.isInteger(warmup) || warmup < 0 || warmup > count || !Number.isFinite(detuning) || Math.abs(detuning) > .025)
    throw new RangeError('Invalid loop parameters');
  const bits = randomBitPacket({count, seed: 42});
  const prefix = warmup ? bits.slice(-warmup) : '';
  const code = packetCode(prefix + bits, key);
  const length = count * rate;
  const signals = Array.from({length: 6}, () => new Float64Array(length));
  const alpha = 1 - Math.exp(-2 * Math.PI * .03 / rate), gain = .8;
  const bipolar = key === 'amiRz' || key === 'hdb';
  let phase = 0, control = 0, previous = code.levels[0], startPhase = 0;
  for (let i = 0; i < (count + warmup) * rate; i++) {
    const raw = code.levels[Math.floor(i * 2 / rate)];
    const processed = bipolar ? Math.abs(raw) : raw;
    let reference = i > 0 && (key === 'nrz' || key === 'manchester' ? processed !== previous : processed > 0 && previous === 0);
    // A locked Manchester receiver gates the mid-bit transitions using its
    // own phase, rather than looking up transmitted bit indices.
    const expected = key === 'manchester' ? .5 : 0;
    if (key === 'manchester') reference &&= Math.abs(wrap(phase - expected)) < .25;
    const error = reference ? wrap(phase - expected) * rate : 0;
    control += alpha * (error - control);
    const clock = phase - Math.floor(phase) < .5 ? 1 : -1;
    if (i === warmup * rate) startPhase = phase;
    if (i >= warmup * rate) {
      const j = i - warmup * rate;
      [raw, processed, reference ? 1 : 0, error, control, clock].forEach((value, stage) => {signals[stage][j] = value;});
    }
    phase += (1 + detuning - gain * control) / rate;
    previous = processed;
  }
  return {signals, rate, count, bits, meanFrequency: (phase - startPhase) / count, filterCutoff: .03, gain, detuning};
}

// One-sided Welch PSD in amplitude² per unit f/Rb. DC is retained; no
// stage is normalized to its own maximum. Periodic Hann, 50% overlap.
export function loopSpectrum(signal, rate, size = 16384) {
  if (size > signal.length || size < 16 || (size & (size - 1)) !== 0 || !Number.isFinite(rate) || rate <= 0)
    throw new RangeError('Invalid spectrum parameters');
  const window = Float64Array.from({length: size}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / size));
  const energy = window.reduce((sum, v) => sum + v * v, 0), power = new Float64Array(size / 2 + 1);
  let windows = 0;
  for (let from = 0; from + size <= signal.length; from += size / 2) {
    const real = Float64Array.from(window, (w, i) => w * signal[from + i]);
    const imaginary = new Float64Array(size);
    fft(real, imaginary);
    for (let k = 0; k < power.length; k++) power[k] += real[k] ** 2 + imaginary[k] ** 2;
    windows++;
  }
  return Array.from(power, (value, k) => ({frequency: k * rate / size,
    power: value / (windows * rate * energy) * (k === 0 || k === size / 2 ? 1 : 2)}));
}

export function clockLoopSpectra(key) {
  const result = clockLoopSignals(key);
  return {spectra: result.signals.map(signal => loopSpectrum(signal, result.rate)), meanFrequency: result.meanFrequency};
}
