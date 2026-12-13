// Pure helpers for the world-output timeline chart. No DOM, no three.js.

/** x position of `year` on a chart `w` wide spanning firstYear..lastYear. */
export function yearX(year, firstYear, lastYear, w) {
  if (lastYear === firstYear) return 0;
  return ((year - firstYear) / (lastYear - firstYear)) * w;
}

/**
 * Points of the world series between firstYear and lastYear, scaled to a w x h box
 * (y grows downward, the series maximum touches y = 0). Years with no value are left out,
 * so the line bridges them.
 */
export function seriesPoints(world, firstYear, lastYear, w, h) {
  const years = [];
  for (let y = firstYear; y <= lastYear; y++) if (world.has(y)) years.push(y);
  const max = Math.max(0, ...years.map((y) => world.get(y)));
  return years.map((y) => ({
    year: y,
    x: yearX(y, firstYear, lastYear, w),
    y: max > 0 ? h - (world.get(y) / max) * h : h,
  }));
}

const r = (n) => Math.round(n * 100) / 100;

/** SVG path for a polyline through `points`. */
export function linePath(points) {
  return points.map((p, i) => `${i ? 'L' : 'M'}${r(p.x)},${r(p.y)}`).join('');
}

/** SVG path for the filled area under `points`, closed along the baseline y = h. */
export function areaPath(points, h) {
  if (!points.length) return '';
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath(points)}L${r(last.x)},${h}L${r(first.x)},${h}Z`;
}

/** 1 -> "1st", 2 -> "2nd", 11 -> "11th", 23 -> "23rd". */
export function ordinal(n) {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] ?? 'th');
  return `${n}${suffix}`;
}

/** The {x, y} point of `year` in a series from seriesPoints, or null when that year is missing. */
export function pointAt(points, year) {
  return points.find((p) => p.year === year) ?? null;
}
