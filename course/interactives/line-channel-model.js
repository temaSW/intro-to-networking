import {lineCodes} from './companding-line-model.js';

export const CODE_TITLES = {nrz: 'NRZ', rz: 'RZ', amiNrz: 'ЧПИ NRZ', amiRz: 'ЧПИ RZ', hdb: 'HDB-3', manchester: 'Manchester'};

export function periodicCode(input, key) {
  if (!Object.hasOwn(CODE_TITLES, key)) throw new RangeError('Unknown line code');
  const bits = String(input).replace(/[^01]/g, '').slice(0, 32);
  if (!bits) throw new RangeError('At least one bit required');
  const repeated = bits.repeat(64);
  const cells = lineCodes(repeated, repeated.length)[key];
  const levels = cells.flatMap(cell => key === 'hdb' ? cell.halves : cell);
  for (let count = 1; count <= 16; count++) {
    const length = count * bits.length * 2, end = levels.length;
    if (!levels.slice(end - length).every((v, i) => v === levels[end - 2 * length + i] && v === levels[end - 3 * length + i])) continue;
    const period = levels.slice(-length);
    const markers = key === 'hdb' ? cells.slice(-length / 2).map(cell => cell.marker) : [];
    return {bits, key, levels: period, periodBits: length / 2, markers};
  }
  throw new Error('No steady period found');
}

function settings(options = {}) {
  const high = options.high ?? .8, low = options.low ?? 0, ideal = Boolean(options.ideal);
  if (!Number.isFinite(high) || high < .25 || high > 4 || !Number.isFinite(low) || low < 0 || low > .2)
    throw new RangeError('Cutoffs outside the instructional range');
  return {high, low, ideal};
}

// Frequencies are normalized to Rb; time is in bit intervals.
export function lineTransfer(frequency, options = {}) {
  const {high, low, ideal} = settings(options);
  if (!Number.isFinite(frequency)) throw new RangeError('Finite frequency required');
  if (ideal) return {real: 1, imaginary: 0, magnitude: 1};
  const r = frequency / high;
  let real = 1 / (1 + r * r), imaginary = -r / (1 + r * r);
  if (low > 0) {
    const q = frequency / low, hpReal = q * q / (1 + q * q), hpImaginary = q / (1 + q * q);
    [real, imaginary] = [real * hpReal - imaginary * hpImaginary, real * hpImaginary + imaginary * hpReal];
  }
  return {real, imaginary, magnitude: Math.hypot(real, imaginary)};
}

export function codeHarmonics(code, options = {}, maximum = 4) {
  const n = code.levels.length, lines = [];
  for (let order = 0; order <= Math.floor(maximum * code.periodBits); order++) {
    let real = 0, imaginary = 0;
    for (let i = 0; i < n; i++) {
      const phase = 2 * Math.PI * order * (i + .5) / n;
      real += code.levels[i] * Math.cos(phase);
      imaginary -= code.levels[i] * Math.sin(phase);
    }
    const sinc = order === 0 ? 1 : Math.sin(Math.PI * order / n) / (Math.PI * order / n);
    real *= sinc / n;
    imaginary *= sinc / n;
    const frequency = order / code.periodBits, h = lineTransfer(frequency, options);
    const factor = order === 0 ? 1 : 2;
    lines.push({frequency, real, imaginary,
      amplitude: factor * Math.hypot(real, imaginary),
      receivedAmplitude: factor * Math.hypot(real * h.real - imaginary * h.imaginary, real * h.imaginary + imaginary * h.real)});
  }
  return lines;
}

// Exact response to a constant half-bit: first-order LP, then optional HP.
function advance(state, value, duration, config) {
  const a = 2 * Math.PI * config.high, b = 2 * Math.PI * config.low;
  const ea = Math.exp(-a * duration), eb = Math.exp(-b * duration);
  const fast = value + (state.fast - value) * ea;
  const slow = b === 0 ? 0 : value + (state.slow - value) * eb
    + b * (state.fast - value) * (ea - eb) / (b - a);
  return {fast, slow};
}

function steadyState(levels, config) {
  const throughPeriod = start => levels.reduce((state, value) => advance(state, value, .5, config), start);
  const base = throughPeriod({fast: 0, slow: 0});
  const fromFast = throughPeriod({fast: 1, slow: 0});
  const fromSlow = throughPeriod({fast: 0, slow: 1});
  const a11 = fromFast.fast - base.fast, a21 = fromFast.slow - base.slow;
  const a22 = fromSlow.slow - base.slow;
  const fast = base.fast / (1 - a11);
  const slow = config.low === 0 ? 0 : (base.slow + a21 * fast) / (1 - a22);
  return {fast, slow};
}

export function channelTrace(code, options = {}, durationBits = code.bits.length, samplesPerBit = 32, startBit = 0) {
  const config = settings(options);
  if (!Number.isInteger(durationBits) || durationBits < 1 || !Number.isInteger(samplesPerBit) || samplesPerBit < 4 || samplesPerBit % 2)
    throw new RangeError('Integer duration and even sampling density required');
  let state = steadyState(code.levels, config);
  for (let cell = 0; cell < startBit * 2; cell++) state = advance(state, code.levels[cell % code.levels.length], .5, config);
  const initialState = {...state}, points = [];
  for (let cell = 0; cell < durationBits * 2; cell++) {
    const value = code.levels[(cell + startBit * 2) % code.levels.length];
    for (let j = 0; j < samplesPerBit / 2; j++) {
      const current = advance(state, value, j / samplesPerBit, config);
      points.push({time: cell / 2 + j / samplesPerBit, transmitted: value,
        received: config.ideal ? value : current.fast - current.slow});
    }
    state = advance(state, value, .5, config);
  }
  const last = code.levels[((durationBits + startBit) * 2 - 1) % code.levels.length];
  points.push({time: durationBits, transmitted: last, received: config.ideal ? last : state.fast - state.slow});
  return {points, initialState, finalState: state};
}

export function codeMetrics(code) {
  const levels = code.levels, n = levels.length;
  if (levels.every(value => value === levels[0])) return {dc: levels[0], longestGap: Infinity};
  let longest = 1, run = 1;
  for (let i = 1; i < n * 2; i++) {
    run = levels[i % n] === levels[(i - 1) % n] ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  return {dc: levels.reduce((sum, value) => sum + value, 0) / n, longestGap: longest / 2};
}

export function lineExperiment(input, keys, options = {}) {
  const config = settings(options);
  const rows = keys.map(key => {
    const code = periodicCode(input, key);
    return {...code, ...codeMetrics(code), harmonics: codeHarmonics(code, config), trace: channelTrace(code, config)};
  });
  return {bits: rows[0].bits, config, rows};
}

// Stationary Bernoulli marginal with controllable persistence. Always consume
// two random values per bit so the same seed remains comparable across settings.
export function randomBitPacket({ones = .5, runFactor = 1, seed = 42, count = 4096} = {}) {
  if (!(ones >= .1 && ones <= .9) || !Number.isInteger(runFactor) || runFactor < 1 || runFactor > 16 || !Number.isInteger(count) || count < 512)
    throw new RangeError('Invalid bit-packet parameters');
  let state = (seed >>> 0) || 1, previous = 0, bits = '';
  const random = () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const replace = random() < 1 / runFactor, candidate = random() < ones ? 1 : 0;
    if (i === 0 || replace) previous = candidate;
    bits += previous;
  }
  return bits;
}

export function packetCode(bits, key) {
  if (!Object.hasOwn(CODE_TITLES, key) || !/^[01]+$/.test(bits)) throw new RangeError('Known code and binary packet required');
  const cells = lineCodes(bits, bits.length)[key];
  return {bits, key, levels: cells.flatMap(cell => key === 'hdb' ? cell.halves : cell),
    markers: key === 'hdb' ? cells.map(cell => cell.marker) : [], periodBits: bits.length};
}

export function fft(real, imaginary) {
  const n = real.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [real[i], real[j]] = [real[j], real[i]];
      [imaginary[i], imaginary[j]] = [imaginary[j], imaginary[i]];
    }
  }
  for (let length = 2; length <= n; length *= 2) {
    const angle = -2 * Math.PI / length, stepReal = Math.cos(angle), stepImaginary = Math.sin(angle);
    for (let start = 0; start < n; start += length) {
      let wr = 1, wi = 0;
      for (let j = 0; j < length / 2; j++) {
        const a = start + j, b = a + length / 2;
        const tr = wr * real[b] - wi * imaginary[b], ti = wr * imaginary[b] + wi * real[b];
        real[b] = real[a] - tr; imaginary[b] = imaginary[a] - ti;
        real[a] += tr; imaginary[a] += ti;
        [wr, wi] = [wr * stepReal - wi * stepImaginary, wr * stepImaginary + wi * stepReal];
      }
    }
  }
}

// Welch estimate from the entire packet: 512-bit Hann windows, 50% overlap.
// Exact rectangular half-bit hold gives sinc²(f/2), including spectral images.
// Keep the full signal, including its mean: DC stays in the plotted spectrum.
export function packetSpectrum(code) {
  const size = 1024, stride = size / 2;
  if (code.levels.length < size) throw new RangeError('At least 512 bits required');
  const window = Float64Array.from({length: size}, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / size));
  const energy = window.reduce((sum, value) => sum + value * value, 0);
  const power = new Float64Array(size);
  let windows = 0;
  for (let start = 0; start + size <= code.levels.length; start += stride) {
    const real = Float64Array.from(window, (weight, i) => code.levels[start + i] * weight);
    const imaginary = new Float64Array(size);
    fft(real, imaginary);
    for (let k = 0; k < size; k++) power[k] += (real[k] ** 2 + imaginary[k] ** 2) / energy;
    windows++;
  }
  return Array.from({length: size * 2 + 1}, (_, k) => {
    const frequency = k * 2 / size;
    const sinc = k === 0 ? 1 : Math.sin(Math.PI * k / size) / (Math.PI * k / size);
    return {frequency, power: power[k % size] / windows * sinc * sinc * (k === 0 ? .5 : 1)};
  });
}

export function packetMetrics(code) {
  let run = 1, longest = 1, changes = 0;
  for (let i = 1; i < code.levels.length; i++) {
    if (code.levels[i] === code.levels[i-1]) { run++; longest = Math.max(longest, run); }
    else { changes++; run = 1; }
  }
  return {dc: code.levels.reduce((sum, value) => sum + value, 0) / code.levels.length,
    longestGap: changes ? longest / 2 : Infinity};
}

export function packetExperiment(bits, keys, options = {}, startBit = 0, cached = null) {
  if (!Number.isInteger(startBit) || startBit < 0 || startBit > bits.length - 24) throw new RangeError('Window outside packet');
  const config = settings(options), visible = Math.min(24, bits.length - startBit);
  const source = cached ?? keys.map(key => {
    const code = packetCode(bits, key);
    return {...code, ...packetMetrics(code), spectrum: packetSpectrum(code)};
  });
  const rows = source.map(code => ({...code,
    displayLevels: code.levels.slice(startBit * 2, (startBit + visible) * 2),
    displayMarkers: code.markers.slice(startBit, startBit + visible),
    spectrum: code.spectrum.map(line => ({...line, receivedPower: line.power * lineTransfer(line.frequency, config).magnitude ** 2})),
    trace: channelTrace(code, config, visible, 32, startBit),
  }));
  return {bits: bits.slice(startBit, startBit + visible), startBit, packet: bits, config, rows, source};
}
