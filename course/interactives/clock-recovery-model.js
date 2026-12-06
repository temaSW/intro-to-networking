import {packetCode} from './line-channel-model.js';

export const CLOCK_BITS = '101110000000000001011001';
export const CLOCK_CODES = ['nrz', 'rz', 'amiRz', 'hdb', 'manchester'];

// An acquired receiver knows which phase an observed edge represents.
// Manchester uses mid-bit edges, not the optional bit-boundary edges.
export function timingReferences(code) {
  if (!CLOCK_CODES.includes(code.key)) throw new RangeError('Unknown timing scheme');
  if (code.key === 'manchester') return Array.from({length: code.levels.length / 2}, (_, i) => i + .5);
  const refs = [];
  for (let i = 1; i < code.levels.length; i++) {
    const previous = code.levels[i - 1], current = code.levels[i];
    if (code.key === 'nrz' ? current !== previous : Math.abs(current) > 0 && Math.abs(previous) === 0)
      refs.push(i / 2);
  }
  return refs;
}

// Idealized phase-only correction, not a PLL or acquisition model.
// Between references phase advances at (1 + frequencyError) cycles/Tb.
// At each reference the accumulated phase error is removed instantly.
export function clockRecovery(key, bits = CLOCK_BITS, frequencyError = .02) {
  if (!CLOCK_CODES.includes(key) || !/^[01]+$/.test(bits)) throw new RangeError('Invalid clock example');
  if (!Number.isFinite(frequencyError) || frequencyError < 0 || frequencyError > .025)
    throw new RangeError('Frequency error outside the example range');
  const code = packetCode(bits, key), references = timingReferences(code);
  const boundaries = [0, ...references.filter(t => t > 0), bits.length];
  const ticks = [0], error = [], segments = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const from = boundaries[i], to = boundaries[i + 1];
    segments.push({from, to});
    error.push({time: from, value: 0}, {time: to, value: frequencyError * (to - from)});
    for (let cycle = Math.floor(from) + 1; ; cycle++) {
      const time = from + (cycle - from) / (1 + frequencyError);
      if (time > to + 1e-10) break;
      if (time < bits.length - 1e-10) ticks.push(time);
    }
  }
  return {code, references, ticks, error, segments, frequencyError, bits};
}
