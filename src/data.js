// Data layer: CSV parsing and per-country / per-year queries. No DOM, no three.js.

export const USSR_SUCCESSORS = [
  'RUS', 'UKR', 'BLR', 'KAZ', 'UZB', 'TKM', 'KGZ', 'TJK',
  'ARM', 'AZE', 'GEO', 'MDA', 'LTU', 'LVA', 'EST',
];

const USSR_CODE = 'OWID_USS';
const WORLD_CODE = 'OWID_WRL';

/** Split CSV text into records, honouring quoted fields, CRLF and a trailing newline. */
function splitRecords(text) {
  const records = [];
  let field = '';
  let record = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { record.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      record.push(field); field = '';
      if (record.length > 1 || record[0] !== '') records.push(record);
      record = [];
    } else field += ch;
  }
  if (field !== '' || record.length) {
    record.push(field);
    if (record.length > 1 || record[0] !== '') records.push(record);
  }
  return records;
}

export function parseCsv(text) {
  const [header, ...body] = splitRecords(text);
  const col = Object.fromEntries(['Entity', 'Code', 'Year', 'Nuclear'].map((name) => [name, header.indexOf(name)]));
  for (const [name, i] of Object.entries(col)) {
    if (i < 0) throw new Error(`CSV is missing the "${name}" column`);
  }
  const rows = [];
  for (const rec of body) {
    // A blank value means "not reported": skip it so it shows as No data, never as 0.
    if (rec[col.Nuclear] === undefined || rec[col.Nuclear].trim() === '') continue;
    rows.push({
      entity: rec[col.Entity],
      code: rec[col.Code],
      year: Number(rec[col.Year]),
      twh: Number(rec[col.Nuclear]),
    });
  }
  return rows;
}

export function isMapCode(code) {
  if (!code) return false;
  if (code === 'OWID_KOS') return true;
  return !(code.startsWith('OWID_') || code.startsWith('EMBER_') || code.startsWith('EI_'));
}

function seriesFor(map, code) {
  let s = map.get(code);
  if (!s) { s = new Map(); map.set(code, s); }
  return s;
}

// The slider starts at the first year in which enough countries report, so a lone early
// reporter (the UK from 1955) does not open the timeline on an almost empty world.
const MIN_REPORTING_COUNTRIES = 10;

function firstReportingYear(byCode) {
  const counts = new Map();
  for (const series of byCode.values()) {
    for (const year of series.keys()) counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  const years = [...counts].filter(([, n]) => n >= MIN_REPORTING_COUNTRIES).map(([y]) => y);
  return Math.min(...years);
}

export function buildDataset(rows) {
  const byCode = new Map();
  const names = new Map();
  const ussr = new Map();
  const world = new Map();
  let lastYear = -Infinity;
  let maxTwh = 0;

  for (const { entity, code, year, twh } of rows) {
    if (Number.isNaN(year) || Number.isNaN(twh)) continue;
    if (year > lastYear) lastYear = year;
    if (code === USSR_CODE) {
      ussr.set(year, twh);
      if (twh > maxTwh) maxTwh = twh;
    } else if (code === WORLD_CODE) {
      world.set(year, twh);
    } else if (isMapCode(code)) {
      seriesFor(byCode, code).set(year, twh);
      names.set(code, entity);
      if (twh > maxTwh) maxTwh = twh;
    }
  }
  return { byCode, names, ussr, world, firstYear: firstReportingYear(byCode), lastYear, maxTwh };
}

export function valueAt(ds, code, year) {
  if (ds.ussr.has(year) && USSR_SUCCESSORS.includes(code)) return ds.ussr.get(year);
  const series = ds.byCode.get(code);
  if (!series || !series.has(year)) return null;
  return series.get(year);
}

export function topProducers(ds, year, n) {
  const list = [];
  const ussrYear = ds.ussr.has(year);
  if (ussrYear) list.push({ code: 'USSR', name: 'USSR', twh: ds.ussr.get(year) });
  for (const [code, series] of ds.byCode) {
    if (ussrYear && USSR_SUCCESSORS.includes(code)) continue;
    if (series.has(year)) list.push({ code, name: ds.names.get(code), twh: series.get(year) });
  }
  return list.sort((a, b) => b.twh - a.twh).slice(0, n);
}

/**
 * The entity a map code stands for in `year`, with its full history: in a USSR year every
 * successor state is "USSR"; 'WORLD' is the world total. series is null when there is no data at all.
 */
export function displaySeries(ds, code, year) {
  if (code === 'WORLD') return { code, name: 'World', series: ds.world };
  if (ds.ussr.has(year) && (code === 'USSR' || USSR_SUCCESSORS.includes(code))) {
    return { code: 'USSR', name: 'USSR', series: ds.ussr };
  }
  return { code, name: ds.names.get(code) ?? code, series: ds.byCode.get(code) ?? null };
}

/** Share of the world total as a percentage, or null when either number is missing. */
export function shareOf(twh, worldTwh) {
  if (twh === null || twh === undefined || !(worldTwh > 0)) return null;
  return (twh / worldTwh) * 100;
}
