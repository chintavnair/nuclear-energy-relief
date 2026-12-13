import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  parseCsv, isMapCode, buildDataset, valueAt, topProducers, displaySeries, shareOf,
} from '../src/data.js';

const csv = fs.readFileSync(new URL('../data/electricity-generation-from-nuclear.csv', import.meta.url), 'utf8');
const ds = buildDataset(parseCsv(csv));

test('parseCsv handles CRLF, trailing newline and quoted commas', () => {
  const rows = parseCsv('Entity,Code,Year,Nuclear\r\n"A, B",ABC,2000,1.5\r\n');
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0], { entity: 'A, B', code: 'ABC', year: 2000, twh: 1.5 });
});

test('isMapCode rejects aggregates, keeps Kosovo', () => {
  for (const c of ['', 'OWID_WRL', 'EMBER_EUR', 'EI_NAM']) assert.equal(isMapCode(c), false, c);
  for (const c of ['USA', 'OWID_KOS']) assert.equal(isMapCode(c), true, c);
});

test('parseCsv skips rows with a blank value instead of reading them as 0', () => {
  const rows = parseCsv('Entity,Code,Year,Nuclear\nA,AAA,2000,\nB,BBB,2000, \nC,CCC,2000,0\n');
  assert.deepEqual(rows.map((r) => r.code), ['CCC']);
});

test('parseCsv finds columns by header name, not position', () => {
  const rows = parseCsv('Year,Nuclear,Code,Entity\n2001,3.5,XYZ,Xland\n');
  assert.deepEqual(rows[0], { entity: 'Xland', code: 'XYZ', year: 2001, twh: 3.5 });
});

test('years span 1965..2025 (a lone early reporter such as the UK in 1955-64 does not start the slider)', () => {
  assert.equal(ds.firstYear, 1965);
  assert.equal(ds.lastYear, 2025);
});

test('valueAt US 2024 is 781.86', () => {
  assert.ok(Math.abs(valueAt(ds, 'USA', 2024) - 781.86) < 0.01);
});

test('valueAt Ukraine: 2022 is a number, 2023 is null', () => {
  assert.equal(typeof valueAt(ds, 'UKR', 2022), 'number');
  assert.equal(valueAt(ds, 'UKR', 2023), null);
});

test('valueAt Norway 2000 is 0, not null', () => {
  assert.equal(valueAt(ds, 'NOR', 2000), 0);
});

test('USSR years: successors share the USSR value in 1984 but not in 1985', () => {
  const u = valueAt(ds, 'UKR', 1984);
  assert.equal(u, valueAt(ds, 'RUS', 1984));
  assert.ok(Math.abs(u - 143.8) < 0.1);
  assert.notEqual(valueAt(ds, 'UKR', 1985), u);
});

test('topProducers 1984 has USSR and no RUS', () => {
  const codes = topProducers(ds, 1984, 10).map((p) => p.code);
  assert.ok(codes.includes('USSR'));
  assert.ok(!codes.includes('RUS'));
});

test('topProducers 2024 starts USA, CHN, FRA', () => {
  assert.deepEqual(topProducers(ds, 2024, 3).map((p) => p.code), ['USA', 'CHN', 'FRA']);
});

test('maxTwh covers the 2025 US value', () => {
  assert.ok(ds.maxTwh >= 784);
});

test('shareOf is a percentage, and null when either number is missing', () => {
  assert.equal(shareOf(25, 100), 25);
  assert.equal(shareOf(0, 100), 0);
  assert.equal(shareOf(null, 100), null);
  assert.equal(shareOf(5, undefined), null);
  assert.equal(shareOf(5, 0), null);
});

test('displaySeries maps USSR successors to the USSR only while it reports', () => {
  assert.equal(displaySeries(ds, 'UKR', 1975).code, 'USSR');
  assert.equal(displaySeries(ds, 'UKR', 1975).series, ds.ussr);
  assert.equal(displaySeries(ds, 'UKR', 2000).code, 'UKR');
  assert.equal(displaySeries(ds, 'USA', 1975).code, 'USA');
  assert.equal(displaySeries(ds, 'WORLD', 2000).series, ds.world);
  assert.equal(displaySeries(ds, 'ZZZ', 2000).series, null);
});
