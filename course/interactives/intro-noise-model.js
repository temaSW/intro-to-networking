// Matched thermal source at 290 K. Use the same rounded density as the worksheet.
export function receiver(signalDbm, bandwidthMHz, gainDb, nfDb) {
  if (![signalDbm, bandwidthMHz, gainDb, nfDb].every(Number.isFinite) ||
      bandwidthMHz <= 0 || nfDb < 0) throw new RangeError('Invalid receiver parameters');
  const noise = -174 + 10 * Math.log10(bandwidthMHz * 1e6);
  const amplified = noise + gainDb;
  const factor = 10 ** (nfDb / 10);
  const added = nfDb === 0 ? null : amplified + 10 * Math.log10(factor - 1);
  const level = (signal, noise) => ({signal, noise, snr: signal - noise});
  return {
    input: level(signalDbm, noise),
    output: level(signalDbm + gainDb, amplified + nfDb),
    amplified, added, factor
  };
}
