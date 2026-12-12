// DOM overlay: year slider + Play, tooltip, legend, top-5 panel, About note. No three.js.
import { valueAt, topProducers, USSR_SUCCESSORS } from './data.js';
import { colorForFraction, legendTicks, NO_DATA_COLOR } from './scale.js';
import { nextYear, playStart } from './timeline.js';

const STEP_MS = 500;
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
const fmt = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

export function initUi({ dataset: ds, onYear, getHover, resetView, topView }) {
  const root = document.getElementById('ui');
  let year = ds.lastYear;
  let timer = null;

  // ---- year bar ----
  const readout = el('span', { className: 'year' });
  const badge = el('span', { className: 'badge', textContent: 'partial data' });
  const slider = el('input', { type: 'range', min: ds.firstYear, max: ds.lastYear, step: 1 });
  const play = el('button', { className: 'play', textContent: '▶ Play', type: 'button' });
  root.append(el('div', { className: 'panel yearbar' }, play, slider, readout, badge));

  // ---- top producers ----
  const topList = el('ol', { className: 'top' });
  const world = el('div', { className: 'world' });
  root.append(el('div', { className: 'panel topbox' },
    el('h1', { textContent: 'Nuclear electricity' }),
    el('div', { className: 'sub', textContent: 'TWh generated per year · height = √output' }),
    el('h2', { textContent: 'Top producers' }), topList, world));

  // ---- legend ----
  const stops = [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => `${hex(colorForFraction(t))} ${t * 100}%`);
  const ramp = el('div', { className: 'ramp' });
  ramp.style.background = `linear-gradient(to right, ${stops.join(', ')})`;
  const ticks = el('div', { className: 'ticks' });
  for (const t of legendTicks(ds.maxTwh)) {
    const tick = el('span', { textContent: String(t) });
    tick.style.left = `${Math.sqrt(t / ds.maxTwh) * 100}%`;
    ticks.append(tick);
  }
  const swatch = el('span', { className: 'swatch' });
  swatch.style.background = hex(NO_DATA_COLOR);
  root.append(el('div', { className: 'panel legend' }, ramp, ticks,
    el('div', { className: 'nodata' }, swatch, 'No data')));

  // ---- buttons + About ----
  const about = el('div', { className: 'panel about hidden' },
    el('h2', { textContent: 'About the data' }),
    el('p', { textContent: 'Source: the CSV in data/. Heights use a square-root scale against the largest value in any year, so they are comparable across years.' }),
    el('ul', {}, ...[
      'Grey = no data for that year (e.g. Ukraine after 2022), not zero.',
      'Slovenia starts in 1990 and Armenia in 2000, although both operated reactors earlier.',
      '1965–1984: the Soviet Union is reported as one total and shown as one block.',
      'The final year is incomplete: some countries have not reported yet.',
    ].map((t) => el('li', { textContent: t }))));
  const aboutBtn = el('button', { type: 'button', textContent: 'About the data' });
  aboutBtn.onclick = () => about.classList.toggle('hidden');
  const resetBtn = el('button', { type: 'button', textContent: 'Reset view' });
  resetBtn.onclick = resetView;
  const topBtn = el('button', {
    type: 'button',
    textContent: 'Top view',
    title: 'Look straight down so small countries are not hidden behind tall neighbours',
  });
  topBtn.onclick = topView;
  root.append(el('div', { className: 'buttons' }, aboutBtn, topBtn, resetBtn), about);

  // ---- tooltip ----
  const tip = el('div', { className: 'tooltip hidden' });
  root.append(tip);

  function isPartial(y) {
    const count = (yr) => [...ds.byCode.values()].filter((s) => s.has(yr)).length;
    return y === ds.lastYear && count(y) < 0.8 * count(y - 1);
  }

  function tooltipText(hit) {
    const ussr = ds.ussr.has(year) && USSR_SUCCESSORS.includes(hit.code);
    const code = ussr ? 'USSR' : hit.code;
    const name = ussr ? 'USSR' : (ds.names.get(code) ?? hit.name);
    const twh = ussr ? ds.ussr.get(year) : valueAt(ds, code, year);
    if (twh === null) return [name, 'No data'];
    if (twh === 0) return [name, '0 TWh (no nuclear generation)'];
    const rank = topProducers(ds, year, Infinity).findIndex((p) => p.code === code) + 1;
    return [name, `${fmt(twh)} TWh · world rank #${rank}`];
  }

  function onMove(e) {
    const hit = getHover(e.clientX, e.clientY);
    if (!hit) { tip.classList.add('hidden'); return; }
    const [name, detail] = tooltipText(hit);
    tip.replaceChildren(el('strong', { textContent: name }), el('div', { textContent: detail }));
    tip.style.left = `${e.clientX + 14}px`;
    tip.style.top = `${e.clientY + 14}px`;
    tip.classList.remove('hidden');
  }
  document.getElementById('app').addEventListener('pointermove', onMove);
  document.getElementById('app').addEventListener('pointerleave', () => tip.classList.add('hidden'));

  // ---- state ----
  function setYear(y) {
    year = y;
    tip.classList.add('hidden'); // the old tooltip text is stale once the year changes
    slider.value = y;
    readout.textContent = String(y);
    badge.classList.toggle('hidden', !isPartial(y));
    topList.replaceChildren(...topProducers(ds, y, 5).map((p) => el('li', {},
      el('span', { textContent: p.name }), el('span', { className: 'val', textContent: fmt(p.twh) }))));
    const w = ds.world.get(y);
    world.textContent = w === undefined ? '' : `World total: ${fmt(w)} TWh`;
  }

  function change(y) {
    setYear(y);
    onYear(y);
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    play.textContent = '▶ Play';
  }

  play.onclick = () => {
    if (timer) { stop(); return; }
    play.textContent = '⏸ Pause';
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
