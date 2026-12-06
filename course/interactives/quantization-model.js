// Mid-rise quantizers: equal bins in the selected amplitude coordinate.
export function quantize(value, bits = 4, law = 'uniform') {
  if (!Number.isFinite(value) || !Number.isInteger(bits) || bits < 1 || bits > 12)
    throw new RangeError('Finite input and 1–12 bits required');
  if (!['uniform', 'log'].includes(law)) throw new RangeError('Unknown law');
  const levels = 2 ** bits, step = 2 / levels, mu = 255;
  const compress = x => Math.sign(x) * Math.log1p(mu * Math.abs(x)) / Math.log1p(mu);
  const expand = y => Math.sign(y) * Math.expm1(Math.abs(y) * Math.log1p(mu)) / mu;
  const limited = Math.max(-1, Math.min(1, value));
  const coordinate = law === 'log' ? compress(limited) : limited;
  const index = Math.min(levels - 1, Math.floor((coordinate + 1) / step));
  const center = -1 + (index + .5) * step;
  const reconstructed = law === 'log' ? expand(center) : center;
  return { value, bits, levels, index, word: index.toString(2).padStart(bits, '0'),
    reconstructed, error: reconstructed - value, overloaded: Math.abs(value) > 1,
    lower: law === 'log' ? expand(-1 + index * step) : -1 + index * step,
    upper: law === 'log' ? expand(-1 + (index + 1) * step) : -1 + (index + 1) * step };
}

// One 1 kHz sinusoid: stable quiet/loud sections and a smooth amplitude change.
// The loud section reaches its exact peak on the 8 kHz sampling grid.
const regions = [
  {label: 'Малая амплитуда', startMs: 0, endMs: 1.75},
  {label: 'Большая амплитуда', startMs: 2.25, endMs: 4},
];
export function quantizedWave(amplitude = .7, bits = 4, law = 'uniform') {
  if (!Number.isFinite(amplitude) || amplitude < 0 || amplitude > 2)
    throw new RangeError('Amplitude must be between 0 and 2');
  const original = t => {
    const time = Math.max(0, Math.min(4, t));
    const envelope = time <= 1.75 ? .5 : time >= 2.25 ? 1
      : .5 + .5 * (1 - Math.cos(Math.PI * (time - 1.75) / .5)) / 2;
    const sine = Math.sin(2 * Math.PI * time);
    return amplitude * envelope * (Math.abs(sine) < 1e-12 ? 0 : sine);
  };
  const samples = Array.from({ length: 33 }, (_, k) => {
    const timeMs = k / 8;
    return { timeMs, ...quantize(original(timeMs), bits, law) };
  });
  return { original, samples, regions, rmsError: Math.sqrt(samples.reduce((s, p) => s + p.error ** 2, 0) / samples.length),
    maxError: Math.max(...samples.map(p => Math.abs(p.error))),
    overloads: samples.filter(p => p.overloaded).length };
}
