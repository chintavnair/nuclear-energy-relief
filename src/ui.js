// DOM overlay: title and top producers, legend, world-output timeline with Play, tooltip, About note. No three.js.
import { valueAt, topProducers, USSR_SUCCESSORS } from './data.js';
import { colorForFraction, legendTicks, NO_DATA_COLOR } from './scale.js';
import { nextYear, playStart } from './timeline.js';
import { yearX, seriesPoints, linePath, areaPath, ordinal } from './chart.js';

const STEP_MS = 330; // Play: time per year
const CHART_W = 1000;
const CHART_H = 120;
const MARKS = [[1986, 'Chernobyl'], [2011, 'Fukushima']];
const SVG_NS = 'http://www.w3.org/2000/svg';
const PLAY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
const PAUSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4.5h4.5v15H6zM13.5 4.5H18v15h-4.5z"/></svg>';

const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const fmt = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function svg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export function initUi({ dataset: ds, onYear, getHover, resetView, topView }) {
  const root = document.getElementById('ui');
  let year = ds.lastYear;
  let timer = null;
  const pct = (y) => `${(yearX(y, ds.firstYear, ds.lastYear, 100)).toFixed(3)}%`;

  // ---- title + top producers ----
  const worldLine = el('p', { className: 'sub' });
  const topList = el('ol', { className: 'top' });
  root.append(el('header', { className: 'hud' },
    el('h1', { textContent: 'Nuclear electricity' }),
    worldLine,
    el('h2', { textContent: 'Largest producers, TWh' }),
    topList));

  // ---- legend ----
  const stops = [0, 0.25, 0.5, 0.75, 1].map((t) => `${hex(colorForFraction(t))} ${t * 100}%`);
  const ramp = el('div', { className: 'ramp' });
  ramp.style.background = `linear-gradient(to top, ${stops.join(', ')})`;
  const ticks = el('div', { className: 'ticks' });
  for (const t of legendTicks(ds.maxTwh)) {
    const tick = el('span', { textContent: String(t) });
    tick.style.bottom = `${Math.sqrt(t / ds.maxTwh) * 100}%`;
    ticks.append(tick);
  }
  const swatch = el('span', { className: 'swatch' });
  swatch.style.background = hex(NO_DATA_COLOR);
  root.append(el('div', { className: 'legend', ariaLabel: 'Colour and height key, TWh per year' },
    el('div', { className: 'scale' }, ramp, ticks),
    el('div', { className: 'nodata' }, swatch, 'No data')));

  // ---- timeline ----
  const play = el('button', { className: 'play', type: 'button', ariaLabel: 'Play', innerHTML: PLAY_ICON });
  const readout = el('output', { className: 'year' });
  const slider = el('input', {
    type: 'range', min: ds.firstYear, max: ds.lastYear, step: 1, ariaLabel: 'Year',
  });
  const cursor = el('div', { className: 'cursor' });
  const pts = seriesPoints(ds.world, ds.firstYear, ds.lastYear, CHART_W, CHART_H);
  const chart = svg('svg', { viewBox: `0 0 ${CHART_W} ${CHART_H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const grad = svg('linearGradient', { id: 'world-fill', x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(svg('stop', { offset: '0', 'stop-color': hex(colorForFraction(0.6)), 'stop-opacity': '0.9' }),
    svg('stop', { offset: '1', 'stop-color': hex(colorForFraction(0.1)), 'stop-opacity': '0.15' }));
  chart.append(svg('defs'), svg('path', { d: areaPath(pts, CHART_H), fill: 'url(#world-fill)' }));
  chart.firstChild.append(grad);
  chart.append(svg('path', { d: linePath(pts.slice(0, -1)), class: 'edge', fill: 'none' }));
  // the final year is partial, so its approach is drawn dashed
  if (pts.length > 1) chart.append(svg('path', { d: linePath(pts.slice(-2)), class: 'edge partial', fill: 'none' }));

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
  }
  root.append(el('div', { className: 'timeline' },
    play, readout,
    el('div', { className: 'chart' },
      el('div', { className: 'plot' }, chart, cursor, slider),
      marks)));

  // ---- buttons + About ----
  const about = el('div', { className: 'about hidden', id: 'about' },
    el('h2', { textContent: 'About the data' }),
    el('p', { textContent: 'Source: the CSV in data/. Heights use a square-root scale against the largest value in any year, so they stay comparable as you move the slider.' }),
    el('ul', {}, ...[
      'Grey means there is no data for that year (for example Ukraine after 2022). It does not mean zero.',
      'Slovenia starts in 1990 and Armenia in 2000, although both operated reactors earlier.',
      '1965 to 1984: the Soviet Union reports one total, so its 15 successor states share that value and stand at the same height.',
      'The final year is incomplete: some countries have not reported yet.',
    ].map((t) => el('li', { textContent: t }))));
  const aboutBtn = el('button', { type: 'button', textContent: 'About the data', ariaExpanded: 'false' });
  aboutBtn.setAttribute('aria-controls', 'about');
  aboutBtn.onclick = () => {
    const open = about.classList.toggle('hidden') === false;
    aboutBtn.setAttribute('aria-expanded', String(open));
  };
  const topBtn = el('button', {
    type: 'button',
    textContent: 'Top view',
    title: 'Look straight down so small countries are not hidden behind tall neighbours',
  });
  topBtn.onclick = topView;
  const resetBtn = el('button', { type: 'button', textContent: 'Reset view' });
  resetBtn.onclick = resetView;
  root.append(el('nav', { className: 'buttons' }, aboutBtn, topBtn, resetBtn), about);

  // ---- tooltip ----
  const tip = el('div', { className: 'tooltip hidden', role: 'tooltip' });
  root.append(tip);

  function tooltipText(hit) {
    const ussr = ds.ussr.has(year) && USSR_SUCCESSORS.includes(hit.code);
    const code = ussr ? 'USSR' : hit.code;
    const name = ussr ? 'USSR' : (ds.names.get(code) ?? hit.name);
    const twh = ussr ? ds.ussr.get(year) : valueAt(ds, code, year);
    if (twh === null) return [name, 'No data'];
    if (twh === 0) return [name, 'No nuclear generation'];
    const rank = topProducers(ds, year, Infinity).findIndex((p) => p.code === code) + 1;
    return [name, `${fmt(twh)} TWh, ${ordinal(rank)} in the world`];
  }

  function onMove(e) {
    const hit = getHover(e.clientX, e.clientY);
    if (!hit) { tip.classList.add('hidden'); return; }
    const [name, detail] = tooltipText(hit);
    tip.replaceChildren(el('strong', { textContent: name }), el('div', { textContent: detail }));
    tip.classList.remove('hidden');
    const flip = e.clientX + tip.offsetWidth + 28 > window.innerWidth;
    tip.style.left = `${flip ? e.clientX - tip.offsetWidth - 14 : e.clientX + 14}px`;
    tip.style.top = `${e.clientY + 14}px`;
  }
  document.getElementById('app').addEventListener('pointermove', onMove);
  document.getElementById('app').addEventListener('pointerleave', () => tip.classList.add('hidden'));

  // ---- state ----
  function setYear(y) {
    year = y;
    tip.classList.add('hidden'); // the old tooltip text is stale once the year changes
    slider.value = y;
    slider.setAttribute('aria-valuetext', y === ds.lastYear ? `${y}, partial year` : String(y));
    readout.textContent = String(y);
    cursor.style.left = pct(y);
    const top = topProducers(ds, y, 5);
    topList.replaceChildren(...top.map((p, i) => {
      const bar = el('span', { className: 'bar' });
      bar.style.width = `${Math.max(2, (p.twh / (top[0].twh || 1)) * 100)}%`;
      bar.style.background = hex(colorForFraction(Math.sqrt(p.twh / ds.maxTwh)));
      return el('li', {},
        el('span', { className: 'rank', textContent: String(i + 1) }),
        el('span', { className: 'name', textContent: p.name }),
        el('span', { className: 'val', textContent: fmt(p.twh) }),
        el('span', { className: 'track' }, bar));
    }));
    const w = ds.world.get(y);
    worldLine.textContent = w === undefined ? `Generated in ${y}` : `${fmt(w)} TWh generated worldwide in ${y}`;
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
