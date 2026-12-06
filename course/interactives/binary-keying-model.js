export const KEYING_BITS = '10110010';

// Ideal rectangular binary signalling; time in ms, frequency in kHz.
export function binaryKeying(bits = KEYING_BITS) {
  if (!/^[01]{8}$/.test(bits)) throw new RangeError('Eight bits required');
  const duration = 4, carrier = 1, low = .75, high = 1.25;
  const rows = ['ask','fsk','bpsk'].map(key => {
    let phase = 0;
    const segments = [...bits].map((bit,index) => {
      const frequency = key === 'fsk' ? (bit === '1' ? high : low) : carrier;
      const amplitude = key === 'ask' && bit === '0' ? 0 : 1;
      const offset = key === 'bpsk' && bit === '0' ? Math.PI : 0;
      const initial = phase;
      const samples = Array.from({length:97}, (_,i) => {
        const local = i * duration / 96, time = index * duration + local;
        return {time, value: amplitude * Math.cos(initial + 2*Math.PI*frequency*local + offset),
          reference: Math.cos(2*Math.PI*carrier*time)};
      });
      phase += 2*Math.PI*frequency*duration;
      return {bit,frequency,amplitude,offset,samples};
    });
    return {key,segments};
  });
  return {bits,duration,carrier,low,high,rows};
}
