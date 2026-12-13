// Pure helpers for height, colour and legend ticks. No DOM, no three.js.

export const BG_COLOR = 0x111215;
export const OCEAN_COLOR = 0x1b2128; // cooler and lighter than the page, so water reads as water
export const GRATICULE_COLOR = 0xb8c4cf;
export const LAND_COLOR = 0x333a43; // a real 0 TWh: flat land, lighter than the ocean
export const ANTARCTICA_COLOR = 0x262c33;
export const NO_DATA_COLOR = 0x5a554c; // warm grey: clearly not zero, clearly not on the ramp
export const OUTLINE_COLOR = 0x0b0c0e; // hairline border drawn on every country's top edge
export const HIGHLIGHT_COLOR = 0xf4f1ea;
/** Side walls are the top colour times this, so a lit top and a shaded wall read as depth. */
export const WALL_SHADE = 0.6;

/** Square-root scale so small producers stay visible next to the US and China. */
export function heightFor(twh, maxTwh, maxHeight) {
  if (!(twh > 0)) return 0;
  return Math.sqrt(twh / maxTwh) * maxHeight;
}

// Editorial ramp: steel blue up to warm off-white (never pure white); lightness rises at every stop.
const STOPS = [
  [0.0, [0x24, 0x39, 0x4a]],
  [0.25, [0x2f, 0x5c, 0x78]],
  [0.5, [0x4f, 0x8d, 0xae]],
  [0.75, [0xa6, 0xc8, 0xd6]],
  [1.0, [0xf4, 0xf1, 0xea]],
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

const TICK_CANDIDATES = [0, 50, 100, 250, 500, 750, 1000, 1500, 2000];

export function legendTicks(maxTwh) {
  return TICK_CANDIDATES.filter((t) => t <= maxTwh);
}
