// Frequencies are in kHz and times in ms, so their product is dimensionless.
const PHASE = 0.4;

export function sampledTone(frequencyKhz, sampleRateKhz, durationMs = 5) {
  const nearestCopy = Math.round(frequencyKhz / sampleRateKhz);
  const apparentSignedKhz = frequencyKhz - nearestCopy * sampleRateKhz;
  const value = (frequency, timeMs) => Math.cos(2 * Math.PI * frequency * timeMs + PHASE);
  const samples = [];
  for (let index = 0; index / sampleRateKhz <= durationMs + 1e-9; index += 1) {
    const timeMs = index / sampleRateKhz;
    samples.push({ timeMs, amplitude: value(frequencyKhz, timeMs) });
  }
  return {
    frequencyKhz,
    sampleRateKhz,
    apparentSignedKhz,
    apparentKhz: Math.abs(apparentSignedKhz),
    nyquistKhz: sampleRateKhz / 2,
    aliases: Math.abs(apparentSignedKhz - frequencyKhz) > 1e-9,
    samples,
    original: timeMs => value(frequencyKhz, timeMs),
    apparent: timeMs => value(apparentSignedKhz, timeMs),
  };
}

export function spectralCopies(maxFrequencyKhz, sampleRateKhz) {
  return {
    maxFrequencyKhz,
    sampleRateKhz,
    nyquistKhz: sampleRateKhz / 2,
    gapKhz: sampleRateKhz - 2 * maxFrequencyKhz,
    copies: [-1, 0, 1].map(index => ({
      index,
      leftKhz: index * sampleRateKhz - maxFrequencyKhz,
      rightKhz: index * sampleRateKhz + maxFrequencyKhz,
    })),
  };
}

// Ideal impulse sampling repeats the two complex Fourier coefficients at k*fs.
// Omit the common fs multiplier so both rows use the same amplitude scale.
export function sampledToneSpectrum(frequencyKhz, sampleRateKhz, limitKhz = 8) {
  const original = [-1, 1].map(sign => ({frequencyKhz: sign * frequencyKhz, amplitude: 0.5}));
  const grouped = new Map();
  const copies = Math.ceil((limitKhz + frequencyKhz) / sampleRateKhz);
  for (let index = -copies; index <= copies; index += 1) {
    for (const sign of [-1, 1]) {
      const frequency = index * sampleRateKhz + sign * frequencyKhz;
      if (Math.abs(frequency) > limitKhz + 1e-9) continue;
      const key = Math.round(frequency * 1e9);
      const line = grouped.get(key) ?? {frequencyKhz: key / 1e9, real: 0, imaginary: 0, original: false};
      line.real += Math.cos(PHASE) / 2;
      line.imaginary += sign * Math.sin(PHASE) / 2;
      line.original ||= index === 0;
      grouped.set(key, line);
    }
  }
  return {
    original,
    sampled: [...grouped.values()].map(line => ({
      frequencyKhz: line.frequencyKhz,
      amplitude: Math.hypot(line.real, line.imaginary),
      original: line.original,
    })).sort((a, b) => a.frequencyKhz - b.frequencyKhz),
    nyquistKhz: sampleRateKhz / 2,
    limitKhz,
  };
}
