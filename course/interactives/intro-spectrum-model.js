// Exact sums of up to three in-phase sinusoids; no FFT estimation is involved.
const PRESETS = {
  single: [[2, 1, true], [3, 0.4, false], [5, 0.2, false]],
  A: [[1, 1, true], [3, 0.4, true], [5, 0.2, true]],
  B: [[2, 1, true], [6, 0.4, true], [10, 0.2, true]],
  half: [[1, 0.5, true], [3, 0.2, true], [5, 0.1, true]],
};

export function preset(name) {
  if (!Object.hasOwn(PRESETS, name)) throw new RangeError('Unknown signal');
  return PRESETS[name].map(([frequency, amplitude, enabled]) => ({frequency, amplitude, enabled}));
}

export function spectralLines(tones) {
  if (!Array.isArray(tones) || tones.length > 3) throw new RangeError('Expected up to three tones');
  const lines = new Map();
  for (const {frequency, amplitude, enabled} of tones) {
    if (!Number.isFinite(frequency) || frequency <= 0 || frequency > 12 || !Number.isFinite(amplitude) || amplitude < 0 || amplitude > 1 || typeof enabled !== 'boolean') throw new RangeError('Invalid tone');
    if (enabled && amplitude > 0) lines.set(frequency, (lines.get(frequency) ?? 0) + amplitude);
  }
  return [...lines].sort((a, b) => a[0] - b[0]).map(([frequency, amplitude]) => ({frequency, amplitude}));
}

export function passBand(lines, lower, upper) {
  if (!Number.isFinite(lower) || !Number.isFinite(upper) || lower < 0 || upper > 12 || lower > upper) throw new RangeError('Invalid band');
  return lines.filter(line => line.frequency >= lower && line.frequency <= upper).map(line => ({...line}));
}

export function samples(lines, count = 1201, duration = 4) {
  if (!Number.isInteger(count) || count < 2 || count > 10000) throw new RangeError('Invalid sample count');
  return Array.from({length: count}, (_, i) => {
    const time = duration * i / (count - 1); // milliseconds; kHz * ms is cycles.
    return [time, lines.reduce((sum, line) => sum + line.amplitude * Math.cos(2 * Math.PI * line.frequency * time), 0)];
  });
}

// Frequencies in kHz. Only the displayed 0..12 kHz window is synthesized.
export function filterInput(name) {
  const tone = (frequency, amplitude) => ({frequency, amplitude});
  switch (name) {
    case 'sampling': {
      const base = [tone(1, 1), tone(3, .4)];
      const images = base.flatMap(({frequency: f, amplitude: a}) => [tone(8-f, a), tone(8+f, a)]);
      return {lines: [...base, ...images].sort((a,b) => a.frequency-b.frequency), points: samples(base, 33)};
    }
    case 'demod': // 2 cos(2πt) cos²(2π·5t)
      return {lines: [tone(1, 1), tone(9, .5), tone(11, .5)]};
    case 'hum':
      return {lines: [tone(.05, .8), tone(.4, 1), tone(.8, .4)]};
    case 'fdma': // Three AM channels with 500 Hz modulation and depth 0.8.
      return {lines: [2, 6, 10].flatMap(f => [tone(f-.5, .2), tone(f, .5), tone(f+.5, .2)])};
    default: throw new RangeError('Unknown filter experiment');
  }
}
