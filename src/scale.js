// Pure helpers for height, colour and legend ticks. No DOM, no three.js.

export const NO_DATA_COLOR = 0xc9cccf;
export const OCEAN_COLOR = 0x5d7f9c;
export const ANTARCTICA_COLOR = 0xeef1f4;

/** Square-root scale so small producers stay visible next to the US and China. */
export function heightFor(twh, maxTwh, maxHeight) {
  if (!(twh > 0)) return 0;
  return Math.sqrt(twh / maxTwh) * maxHeight;
}

// Hypsometric-style stops: green lowland, tan, brown, pale summit.
const STOPS = [
  [0.0, [0x7f, 0xa0, 0x62]],
  [0.25, [0xb4, 0xb2, 0x74]],
  [0.5, [0xc9, 0xa4, 0x68]],
  [0.75, [0x93, 0x66, 0x44]],
  [1.0, [0xf2, 0xea, 0xdd]],
];

export function colorForFraction(t) {
  const x = Math.min(1, Math.max(0, t));
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i];
    if (x <= t1) {
      const [t0, c0] = STOPS[i - 1];
      const k = (x - t0) / (t1 - t0);
      const [r, g, b] = c0.map((v, j) => Math.round(v + (c1[j] - v) * k));
      return (r << 16) | (g << 8) | b;
    }
  }
  const [r, g, b] = STOPS[STOPS.length - 1][1];
  return (r << 16) | (g << 8) | b;
}

const TICK_CANDIDATES = [0, 10, 50, 100, 250, 500, 750, 1000, 1500, 2000];

export function legendTicks(maxTwh) {
  return TICK_CANDIDATES.filter((t) => t <= maxTwh);
}
