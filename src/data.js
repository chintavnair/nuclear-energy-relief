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
  const [, ...body] = splitRecords(text);
  return body.map(([entity, code, year, twh]) => ({
    entity, code, year: Number(year), twh: Number(twh),
  }));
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

export function buildDataset(rows) {
  const byCode = new Map();
  const names = new Map();
  const ussr = new Map();
  const world = new Map();
  let firstYear = Infinity;
  let lastYear = -Infinity;
  let maxTwh = 0;

  for (const { entity, code, year, twh } of rows) {
    if (Number.isNaN(year) || Number.isNaN(twh)) continue;
    if (twh > 0 && year < firstYear) firstYear = year;
    if (year > lastYear) lastYear = year;
    if (code === USSR_CODE) {
      ussr.set(year, twh);
      names.set('USSR', 'USSR');
      if (twh > maxTwh) maxTwh = twh;
    } else if (code === WORLD_CODE) {
      world.set(year, twh);
    } else if (isMapCode(code)) {
      seriesFor(byCode, code).set(year, twh);
      names.set(code, entity);
      if (twh > maxTwh) maxTwh = twh;
    }
  }
  return { byCode, names, ussr, world, firstYear, lastYear, maxTwh };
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
