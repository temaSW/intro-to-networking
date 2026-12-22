export function encode(v, depth = 3) {
  let low = -1, high = 1, bits = '';
  for (let i = 0; i < depth; i++) {
    const mid = (low + high) / 2;
    if (v >= mid) { low = mid; bits += '1'; }
    else { high = mid; bits += '0'; }
  }
  return {low, high, bits, level: (low + high) / 2, index: parseInt(bits || '0', 2)};
}

export const sensor = ms => .9 * Math.cos(2 * Math.PI * ms + Math.PI / 8);
