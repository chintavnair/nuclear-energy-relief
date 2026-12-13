// DOM overlay: side column (top producers, legend, selected-country card), camera toolbar,
// world-output timeline with Play, tooltip, About note. No three.js.
import {
  valueAt, topProducers, displaySeries, shareOf,
} from './data.js';
import { colorForFraction, legendTicks, NO_DATA_COLOR } from './scale.js';
import { nextYear, playStart } from './timeline.js';
import {
  yearX, seriesPoints, linePath, areaPath, ordinal, pointAt,
} from './chart.js';

const STEP_MS = 330; // Play: time per year
const CHART_W = 1000;
const CHART_H = 120;
const SPARK_W = 200;
const SPARK_H = 44;
const CLICK_MAX_MOVE = 5; // px: a pointer that travels further than this was an orbit drag, not a click
const CLICK_MAX_MS = 400;
const MARKS = [[1986, 'Chernobyl'], [2011, 'Fukushima']];
const SVG_NS = 'http://www.w3.org/2000/svg';
const PLAY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h4.5v15H6zM13.5 4.5H18v15h-4.5z"/></svg>';
const TOP_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="2.5" y="2.5" width="11" height="11" rx="1.5"/><path d="M8 5.5v5M5.5 8h5"/></svg>';
const RESET_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13 8a5 5 0 1 1-1.6-3.7"/><path d="M13 2.5V5h-2.5"/></svg>';

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
/** One decimal, comma thousands: 1,234.5 */
const fmt = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const fmtPct = (n) => `${n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** A mono, tabular-figures span for a number. */
const num = (text, className = '') => el('span', { className: `num ${className}`.trim(), textContent: text });
const unit = (text = 'TWh') => el('span', { className: 'unit', textContent: ` ${text}` });

function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export function initUi({
  dataset: ds, onYear, getHover, highlight, resetView, topView,
}) {
  const root = document.getElementById('ui');
  const app = document.getElementById('app');
  let year = ds.lastYear;
  let timer = null;
  let hoverCode = null; // map code under the pointer, or a focused/hovered sidebar row
  let selectedCode = null;
  const pct = (y) => `${(yearX(y, ds.firstYear, ds.lastYear, 100)).toFixed(3)}%`;
  /** The row key a code has this year: successors of the USSR all collapse to 'USSR'. */
  const keyOf = (code) => (code ? displaySeries(ds, code, year).code : null);

  // ---- side column: title, top producers, legend, selected-country card, footer ----
  const worldLine = el('p', { className: 'sub' });
  const topList = el('ol', { className: 'top' });

  // Flat swatches, each the exact map colour at that value (no gradient bar).
  const keys = el('ul', { className: 'keys' });
  for (const t of [...legendTicks(ds.maxTwh)].reverse()) {
    const sw = el('span', { className: 'swatch' });
    sw.style.background = hex(colorForFraction(Math.sqrt(t / ds.maxTwh)));
    keys.append(el('li', {}, sw, num(String(t))));
  }
  const noDataSwatch = el('span', { className: 'swatch' });
  noDataSwatch.style.background = hex(NO_DATA_COLOR);
  keys.append(el('li', { className: 'nodata' }, noDataSwatch, el('span', { textContent: 'No data' })));

  // Selected-country card: hovered country, else the selected one, else the world.
  const cardKicker = el('h2', { className: 'kicker' });
  const cardName = el('p', { className: 'card-name' });
  const cardValue = el('p', { className: 'card-value' });
  const cardShare = el('p', { className: 'card-share' });
  const sparkSvg = svg('svg', {
    viewBox: `0 0 ${SPARK_W} ${SPARK_H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true',
  });
  const sparkDot = el('span', { className: 'dot' });
  const spark = el('div', { className: 'spark' }, sparkSvg, sparkDot);
  const card = el('section', { className: 'card', ariaLabel: 'Selected country' },
    cardKicker, cardName, cardValue, cardShare, spark);
  let sparkKey = null;

  const aboutBtn = el('button', {
    type: 'button', className: 'link', textContent: 'About the data', ariaExpanded: 'false',
  });
  aboutBtn.setAttribute('aria-controls', 'about');

  root.append(el('aside', { className: 'side' },
    el('header', { className: 'hud' },
      el('h1', { textContent: 'Nuclear electricity' }),
      worldLine,
      el('h2', { textContent: 'Largest producers, TWh' }),
      topList),
    el('div', { className: 'legend', ariaLabel: 'Colour and height key, TWh per year' },
      el('h2', { textContent: 'Colour and height, TWh' }), keys),
    card,
    el('footer', { className: 'foot' }, aboutBtn)));

  // ---- camera toolbar: floating pill over the top-right of the map ----
  const topBtn = el('button', {
    type: 'button', className: 'pill-btn', innerHTML: `${TOP_ICON}<span>Top view</span>`,
    title: 'Look straight down so small countries are not hidden behind tall neighbours',
  });
  topBtn.setAttribute('aria-label', 'Top view');
  topBtn.onclick = topView;
  const resetBtn = el('button', {
    type: 'button', className: 'pill-btn', innerHTML: `${RESET_ICON}<span>Reset view</span>`,
  });
  resetBtn.setAttribute('aria-label', 'Reset view');
  resetBtn.onclick = resetView;
  const toolbar = el('div', { className: 'toolbar', role: 'toolbar' }, topBtn, resetBtn);
  toolbar.setAttribute('aria-label', 'Camera');
  root.append(toolbar);

  // ---- timeline ----
  const play = el('button', { className: 'play', type: 'button', ariaLabel: 'Play', innerHTML: PLAY_ICON });
  const readout = el('output', { className: 'year' });
  const slider = el('input', {
    type: 'range', min: ds.firstYear, max: ds.lastYear, step: 1, ariaLabel: 'Year',
  });
  const cursor = el('div', { className: 'cursor' });
  const pts = seriesPoints(ds.world, ds.firstYear, ds.lastYear, CHART_W, CHART_H);
  const chart = svg('svg', { viewBox: `0 0 ${CHART_W} ${CHART_H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  chart.append(svg('path', { d: areaPath(pts, CHART_H), class: 'area' }));
  chart.append(svg('path', { d: linePath(pts.slice(0, -1)), class: 'edge', fill: 'none' }));
  // the final year is partial, so its approach is drawn dashed
  if (pts.length > 1) chart.append(svg('path', { d: linePath(pts.slice(-2)), class: 'edge partial', fill: 'none' }));

  const plot = el('div', { className: 'plot' }, chart);
  const marks = el('div', { className: 'marks' });
  const labelled = [[ds.firstYear, String(ds.firstYear)],
    ...MARKS.filter(([y]) => y > ds.firstYear + 3 && y < ds.lastYear - 3).map(([y, n]) => [y, `${n} ${y}`]),
    [ds.lastYear, `${ds.lastYear}, partial`]];
  for (const [y, text] of labelled) {
    const m = el('span', { textContent: text });
    m.style.left = pct(y);
    if (y === ds.firstYear) m.classList.add('start');
    if (y === ds.lastYear) m.classList.add('end');
    marks.append(m);
    // Event years: a dashed leader from the label up to the exact point on the curve, ended by a dot.
    const p = y === ds.firstYear || y === ds.lastYear ? null : pointAt(pts, y);
    if (p) {
      const top = `${(p.y / CHART_H) * 100}%`;
      const leader = el('span', { className: 'leader' });
      leader.style.left = pct(y);
      leader.style.top = top;
      const dot = el('span', { className: 'dot' });
      dot.style.left = pct(y);
      dot.style.top = top;
      plot.append(leader, dot);
    }
  }
  plot.append(cursor, slider);
  root.append(el('div', { className: 'timeline' },
    play, readout,
    el('div', { className: 'chart' }, plot, marks)));

  // ---- About ----
  const about = el('div', { className: 'about hidden', id: 'about' },
    el('h2', { textContent: 'About the data' }),
    el('p', {},
      'Source: ',
      el('a', {
        href: 'https://ourworldindata.org/', target: '_blank', rel: 'noopener noreferrer',
        textContent: 'Our World in Data',
      }),
      ' (nuclear electricity generation, in TWh). Heights use a square-root scale against the largest value in any year, so they stay comparable as you move the slider.'),
    el('ul', {}, ...[
      'Grey means there is no data for that year (for example Ukraine after 2022). It does not mean zero.',
      'Slovenia starts in 1990 and Armenia in 2000, although both operated reactors earlier.',
      '1965 to 1984: the Soviet Union reports one total, so its 15 successor states share that value and stand at the same height.',
      'The final year is incomplete: some countries have not reported yet.',
    ].map((t) => el('li', { textContent: t }))));
  aboutBtn.onclick = () => {
    const open = about.classList.toggle('hidden') === false;
    aboutBtn.setAttribute('aria-expanded', String(open));
  };
  root.append(about);

  // ---- what a code means this year (shared by tooltip and card) ----
  function describe(code) {
    const d = displaySeries(ds, code, year);
    const twh = code === 'WORLD' ? (ds.world.get(year) ?? null)
      : d.code === 'USSR' ? ds.ussr.get(year) : valueAt(ds, code, year);
    return {
      key: d.code,
      name: d.code === 'USSR' || code === 'WORLD' ? d.name : (ds.names.get(code) ?? code),
      twh,
      share: code === 'WORLD' ? null : shareOf(twh, ds.world.get(year)),
      series: d.series,
    };
  }

  // ---- selected-country card ----
  function renderCard() {
    const code = hoverCode ?? selectedCode ?? 'WORLD';
    const d = describe(code);
    const hovering = hoverCode !== null && keyOf(hoverCode) !== keyOf(selectedCode);
    cardKicker.textContent = code === 'WORLD' ? 'World total' : hovering ? 'Country' : 'Selected country';
    cardName.textContent = d.name;
    cardValue.replaceChildren(...(d.twh === null
      ? [el('span', { className: 'muted', textContent: 'No data' })]
      : [num(fmt(d.twh), 'big'), unit()]));
    cardShare.replaceChildren(...(d.share !== null
      ? [num(fmtPct(d.share)), document.createTextNode(` of world output in ${year}`)]
      : [document.createTextNode(code === 'WORLD' ? 'Click a country for detail' : '')]));

    // Rebuild the sparkline only when the entity changes; a year change just moves the dot.
    if (sparkKey !== d.key) {
      sparkKey = d.key;
      sparkSvg.replaceChildren();
      const points = d.series ? seriesPoints(d.series, ds.firstYear, ds.lastYear, SPARK_W, SPARK_H) : [];
      spark.dataset.empty = String(points.length === 0);
      if (points.length) {
        sparkSvg.append(svg('path', { d: areaPath(points, SPARK_H), class: 'area' }));
        sparkSvg.append(svg('path', { d: linePath(points), class: 'edge', fill: 'none' }));
      }
      spark.points = points;
    }
    const p = spark.points ? pointAt(spark.points, year) : null;
    sparkDot.style.display = p ? '' : 'none';
    if (p) {
      sparkDot.style.left = pct(year);
      sparkDot.style.top = `${(p.y / SPARK_H) * 100}%`;
    }
  }

  // ---- top-5 rows ----
  function markRows() {
    const hk = keyOf(hoverCode);
    const sk = keyOf(selectedCode);
    for (const li of topList.children) {
      li.classList.toggle('is-hover', li.dataset.code === hk);
      li.classList.toggle('is-selected', li.dataset.code === sk);
      li.setAttribute('aria-pressed', String(li.dataset.code === sk));
    }
  }

  /** Single place that applies hover/selection to the card, the rows and the map. */
  function refresh() {
    renderCard();
    markRows();
    highlight(hoverCode, selectedCode);
  }
  function setHover(code) {
    if (code === hoverCode) return;
    hoverCode = code;
    refresh();
  }
  function toggleSelect(code) {
    selectedCode = code && keyOf(code) !== keyOf(selectedCode) ? code : null;
    refresh();
  }

  // ---- tooltip ----
  const tip = el('div', { className: 'tooltip', role: 'tooltip' });
  root.append(tip);

  function tooltipContent(code) {
    const d = describe(code);
    const head = el('strong', { textContent: d.name });
    if (d.twh === null) return [head, el('div', { className: 'muted', textContent: 'No data' })];
    if (d.twh === 0) return [head, el('div', { className: 'muted', textContent: 'No nuclear generation' })];
    const rank = topProducers(ds, year, Infinity).findIndex((p) => p.code === d.key) + 1;
    const line = el('div', { className: 'tip-line' }, num(fmt(d.twh)), unit());
    if (d.share !== null) line.append(document.createTextNode(' · '), num(fmtPct(d.share)), document.createTextNode(' of world'));
    return [head, line, el('div', { className: 'muted', textContent: `${ordinal(rank)} in the world` })];
  }

  function placeTip(x, y) {
    const gap = 14;
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = x + gap + w > window.innerWidth - 8 ? x - gap - w : x + gap;
    const top = y + gap + h > window.innerHeight - 8 ? y - gap - h : y + gap;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
  }

  function onMove(e) {
    const hit = getHover(e.clientX, e.clientY);
    if (!hit) { tip.classList.remove('is-visible'); setHover(null); return; }
    setHover(hit.code);
    tip.replaceChildren(...tooltipContent(hit.code));
    placeTip(e.clientX, e.clientY);
    tip.classList.add('is-visible');
  }
  function clearHover() { tip.classList.remove('is-visible'); setHover(null); }
  app.addEventListener('pointermove', onMove);
  app.addEventListener('pointerleave', clearHover);

  // A click selects; a drag orbits. Tell them apart by distance and duration.
  let down = null;
  app.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
  app.addEventListener('pointerup', (e) => {
    const d = down;
    down = null;
    if (!d || e.button !== 0) return;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_MAX_MOVE || performance.now() - d.t > CLICK_MAX_MS) return;
    const hit = getHover(e.clientX, e.clientY);
    toggleSelect(hit ? hit.code : null);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && selectedCode) toggleSelect(null);
  });

  // ---- state ----
  function setYear(y) {
    year = y;
    tip.classList.remove('is-visible'); // the old tooltip text is stale once the year changes
    slider.value = y;
    slider.setAttribute('aria-valuetext', y === ds.lastYear ? `${y}, partial year` : String(y));
    readout.textContent = String(y);
    cursor.style.left = pct(y);
    const top = topProducers(ds, y, 5);
    topList.replaceChildren(...top.map((p, i) => {
      const bar = el('span', { className: 'bar' });
      bar.style.width = `${Math.max(2, (p.twh / (top[0].twh || 1)) * 100)}%`;
      bar.style.background = hex(colorForFraction(Math.sqrt(p.twh / ds.maxTwh)));
      // The USSR row stands for all 15 successor states; hovering it lights them all (via RUS).
      const mapCode = p.code === 'USSR' ? 'RUS' : p.code;
      const li = el('li', { tabIndex: 0, role: 'button' },
        el('span', { className: 'rank', textContent: String(i + 1) }),
        el('span', { className: 'name', textContent: p.name }),
        num(fmt(p.twh), 'val'),
        el('span', { className: 'track' }, bar));
      li.dataset.code = p.code;
      li.addEventListener('pointerenter', () => setHover(mapCode));
      li.addEventListener('pointerleave', () => { if (document.activeElement !== li) setHover(null); });
      li.addEventListener('focus', () => setHover(mapCode));
      li.addEventListener('blur', () => setHover(null));
      li.addEventListener('click', () => toggleSelect(mapCode));
      li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleSelect(mapCode); }
      });
      return li;
    }));
    const w = ds.world.get(y);
    worldLine.replaceChildren(...(w === undefined
      ? [document.createTextNode(`Generated in ${y}`)]
      : [num(fmt(w)), unit(), document.createTextNode(` generated worldwide in ${y}`)]));
    refresh();
  }

  function change(y) {
    setYear(y);
    onYear(y);
  }

  function setPlaying(on) {
    play.innerHTML = on ? PAUSE_ICON : PLAY_ICON;
    play.setAttribute('aria-label', on ? 'Pause' : 'Play');
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    setPlaying(false);
  }

  play.onclick = () => {
    if (timer) { stop(); return; }
    setPlaying(true);
    change(playStart(year, ds.firstYear, ds.lastYear));
    timer = setInterval(() => {
      const next = nextYear(year, ds.firstYear, ds.lastYear);
      if (next === null) { stop(); return; }
      change(next);
      if (next === ds.lastYear) stop();
    }, STEP_MS);
  };
  slider.oninput = () => { stop(); change(Number(slider.value)); };

  return { setYear };
}
