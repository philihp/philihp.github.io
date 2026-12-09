// The 盖天说 sky day simulator: draws the dome, the readout and the LED channel strips
// into the markup that simulator.jsx renders. mount() returns a function that stops it.
// power.mjs is also served to the worker as-is; one source for the supply groups.
import { CONTROLLERS, SUPPLY_GROUPS, snapSupplies } from '../../../public/gaitian/power.mjs'

const BASE = '/gaitian/'

export function mount(root) {
let alive = true
const DAYS = [{d:339,name:'Early December'},{d:172,name:'Summer solstice'},{d:80,name:'Equinox'}];
const GCOL = ['#dfe8ff','#ffcf8a','#ff9a3c','#f2b300','#ef4b43','#36c463','#4f7bff'];
let TILE_MAX_LM = 99.7;  // a tile at full blast: all cool white plus part of the warm (from the data file)
const CYCLE_US = 3.6;  // one DCLK cycle: 16 shifts into the 595s, latch, DCLK pulse
let DOME_MAX_LM = 40*TILE_MAX_LM, freq = 2, pies = false;
let settings = { kappa: 1, gamma: 2.5, toleranceDuv: 0.004, fullPowerElevation: 30, budgetMilliamps: 20000, latitude: 29.1 };
const geometry = {}, days = {};  // dome faces per frequency; computed days per dome, day and settings
const worker = new Worker(new URL(`${BASE}sim-worker.mjs`, location.origin), { type: 'module' });
const $ = id => root.querySelector('#gt-' + id);
let supplies = 1
let data, day, i = 144, range = 'day', timer = null;

const fmt = h => { const m = Math.round(h*60) % 1440; return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0'); };
const P = ([az, el], R, c) => { const r = (90-el)/90*R; return [c - r*Math.sin(az*Math.PI/180), c - r*Math.cos(az*Math.PI/180)]; };

function domeSvg() {
  const S = day.samples[i], c = 200, R = 182;
  const polys = data.faces.map((f, k) => {
    const col = '#' + S.c.slice(k*6, k*6+6), off = col === '#000000';
    return `<polygon points="${f.map(v => P(v, R, c).map(n => n.toFixed(1)).join(',')).join(' ')}" fill="${off ? '#161d33' : col}" stroke="${off ? '#34405f' : '#0b1020'}" stroke-width="${(off ? 1 : 1.6) * Math.min(1, 6/freq + 0.2)}"/>`;
  }).join('');
  const holes = (data.empty || []).map(f => `<polygon points="${f.map(v => P(v, R, c).map(n => n.toFixed(1)).join(',')).join(' ')}" fill="url(#gt-hatch)" stroke="#26304a" stroke-width="${Math.min(1, 6/freq + 0.2)}"/>`).join('');
  const sun = S.el > -1 ? (() => { const [x, y] = P([S.az, Math.max(S.el, 0)], R, c); return `<circle cx="${x}" cy="${y}" r="9" fill="#ffe7a8" stroke="#8a5a12" stroke-width="2"/>`; })() : '';
  const pw = pies && day.pwm;
  const pieSvg = pw ? (() => {
    const bytes = pw[i], G = day.groups.length;
    return data.faces.map((f, k) => {
      const pts = f.map(v => P(v, R, c));
      const [ax, ay] = pts[0], [bx, by] = pts[1], [cx2, cy2] = pts[2];
      const ab = Math.hypot(bx-ax, by-ay), bc = Math.hypot(cx2-bx, cy2-by), ca = Math.hypot(ax-cx2, ay-cy2), per = ab+bc+ca;
      const x = (bc*ax + ca*bx + ab*cx2)/per, y = (bc*ay + ca*by + ab*cy2)/per;  // incentre
      const r = 0.82 * Math.abs((bx-ax)*(cy2-ay) - (cx2-ax)*(by-ay)) / per;     // 0.82 x inradius
      let out = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#0b1020" fill-opacity=".82" stroke="#5a6688" stroke-width=".6"/>`;
      for (let g = 0; g < G; g++) {
        const d = bytes.charCodeAt(k*G + g) / 255; if (d <= 0) continue;
        const rr = r * Math.sqrt(d), a0 = -Math.PI/2 + g*2*Math.PI/G, a1 = a0 + 2*Math.PI/G;
        out += `<path d="M${x.toFixed(1)},${y.toFixed(1)}L${(x+rr*Math.cos(a0)).toFixed(1)},${(y+rr*Math.sin(a0)).toFixed(1)}A${rr.toFixed(1)},${rr.toFixed(1)} 0 0 1 ${(x+rr*Math.cos(a1)).toFixed(1)},${(y+rr*Math.sin(a1)).toFixed(1)}Z" fill="${GCOL[g]}"><title>${day.groups[g]}: ${Math.round(d*100)} %</title></path>`;
      }
      return out;
    }).join('');
  })() : '';
  const lab = (t, x, y) => `<text class="lab" x="${x}" y="${y}" font-size="14" text-anchor="middle" dominant-baseline="middle">${t}</text>`;
  $('dome').innerHTML = `<svg viewBox="0 0 400 400" role="img" aria-label="Dome tiles at ${fmt(S.h)}"><defs><pattern id="gt-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#0a0f1d"/><line x1="0" y1="0" x2="0" y2="6" stroke="#26304a" stroke-width="2"/></pattern></defs><circle cx="${c}" cy="${c}" r="${R+1}" fill="#060a14" stroke="#34405f"/>${holes}${polys}${pieSvg}${sun}${lab('N',200,8)}${lab('S',200,394)}${lab('E',8,200)}${lab('W',392,200)}</svg>`;
}

function readout() {
  const S = day.samples[i];
  $('sunpct').textContent = Math.round(S.sun*100) + '%';
  $('meter').style.height = (S.sun*100) + '%';
  $('clock').textContent = fmt(S.h);
  $('el').textContent = S.el.toFixed(1) + '°';
  $('az').textContent = S.az.toFixed(0) + '°';
  $('lit').textContent = S.lit + ' of ' + data.faces.length + ' tiles' + ((data.empty||[]).length ? ' (' + data.empty.length + ' facets empty)' : '');
  $('lm').textContent = Math.round(S.lm/DOME_MAX_LM*100) + '% of full';
  const cap = settings.budgetMilliamps/1000;
  $('ma').textContent = (S.mA/1000).toFixed(2) + ' A of ' + (cap*day.supplies) + ' A';
  $('supplies').innerHTML = S.supplies.map(([mA, need], k) => {
    const names = SUPPLY_GROUPS[day.supplies][k].map(c => CONTROLLERS[c]).join(' + ');
    return `<span>${names}: ${(mA/1000).toFixed(2)} of ${cap} A${need > mA + 0.5 ? ` <small>(dimmed, wants ${(need/1000).toFixed(2)} A)</small>` : ''}</span>`;
  }).join('<br>');
  const n = data.faces.length, per = Math.ceil(n/16);
  $('tiles').textContent = n;
  $('chains').textContent = `16 × up to ${per}`;
  $('ftime').textContent = (per*256*CYCLE_US/1000).toFixed(1) + ' ms';
}

function window_() {
  const s = day.samples, n = s.length;
  const cross = up => s.findIndex((x, k) => k > 0 && (up ? s[k-1].el <= 0 && x.el > 0 : s[k-1].el > 0 && x.el <= 0));
  const w = Math.round(120/day.step), around = k => [Math.max(0, k-w), Math.min(n-1, k+w)];
  return range === 'rise' ? around(cross(true)) : range === 'set' ? around(cross(false)) : [0, n-1];
}

function chart(svg, values, peak, color, max, mark) {
  const W = svg.clientWidth, H = svg.clientHeight;
  if (!W || !H) return;
  const [a, b] = window_(), X = k => (k-a)/(b-a)*W, Y = v => H - 2 - v/max*(H-6);
  let area = `M${X(a)},${H}`, line = '';
  for (let k = a; k <= b; k++) { area += `L${X(k).toFixed(1)},${Y(values[k]).toFixed(1)}`; if (peak) line += `${k===a?'M':'L'}${X(k).toFixed(1)},${Y(peak[k]).toFixed(1)}`; }
  area += `L${X(b)},${H}Z`;
  const cur = i >= a && i <= b ? `<line x1="${X(i)}" x2="${X(i)}" y1="0" y2="${H}" style="stroke:var(--sand)" stroke-width="1.5"/>` : '';
  const ticks = W > 520 ? Array.from({length: 25}, (_, h) => h).filter(h => { const k = h*60/day.step; return k >= a && k <= b && (b-a > 100 ? h % 3 === 0 : true); })
    .map(h => `<line x1="${X(h*60/day.step)}" x2="${X(h*60/day.step)}" y1="0" y2="${H}" style="stroke:var(--line)"/>`).join('') : '';
  const dot = mark != null && mark >= a && mark <= b ? `<circle cx="${X(mark)}" cy="${Y(peak[mark])}" r="4.5" style="fill:${color};stroke:var(--bg)" stroke-width="2"/>` : '';
  svg.innerHTML = `${ticks}<path d="${area}" style="fill:${color}" fill-opacity=".35"/>${line ? `<path d="${line}" fill="none" style="stroke:${color}" stroke-width="1.5"/>` : ''}${cur}${dot}`;
}

function strips() {
  const s = day.samples;
  const rows = [{name:'Intended sun', col:'var(--sand)', sun:true}].concat(day.groups.map((g, k) => ({name:g, col:`var(--g${k})`, k})));
  rows.splice(2, 0, {name:'Sun tile: each cool LED', col:'var(--g0)', disc:true});
  if (!$('strips').children.length)
    $('strips').innerHTML = rows.map((r, n) => `<div class="strip${r.sun ? ' sun' : ''}${r.disc ? ' disc' : ''}"><div class="n"><b style="background:${r.col}"></b>${r.name}</div><div class="fig"><svg id="gt-f${n}"></svg></div><div class="v" id="gt-v${n}"></div></div>`).join('');
  rows.forEach((r, n) => {
    const svg = $('f' + n);
    if (r.disc) {
      discChart(svg);
      $('v'+n).innerHTML = DISC_NAMES.map((d, k) => `<small>${d} ${(s[i].disc[k]*100).toFixed(0)}%</small>`).join('');
    } else if (r.sun) {
      chart(svg, s.map(x => x.sun), s.map(x => x.lm/DOME_MAX_LM), r.col, 1);
      $('v'+n).innerHTML = `${Math.round(s[i].sun*100)}%<small>dome ${Math.round(s[i].lm/DOME_MAX_LM*100)}%</small>`;
    } else {
      const pk = s.map(x => x.peak[r.k]);
      const best = pk.reduce((m, v, k) => v > pk[m] ? k : m, 0);
      chart(svg, s.map(x => x.mean[r.k]), pk, r.col, 1, pk[best] > 0 ? best : null);
      $('v'+n).innerHTML = `${(s[i].mean[r.k]*100).toFixed(1)}% avg<small>brightest LED ${(pk[i]*100).toFixed(0)}%</small><small>${pk[best] > 0 ? `day peak ${(pk[best]*100).toFixed(0)}% at ${fmt(s[best].h)}` : 'not used this day'}</small>`;
    }
  });
}

const DISC_NAMES = ['D10', 'D12', 'D2', 'D4', 'D7'];
const DISC_COL = DISC_NAMES.map((_, j) => `var(--d${j})`);
function discChart(svg) {
  const W = svg.clientWidth, H = svg.clientHeight;
  if (!W || !H) return;
  const s = day.samples, [a, b] = window_(), X = k => (k-a)/(b-a)*W, Y = v => H - 2 - v*(H-6);
  const lines = DISC_NAMES.map((_, j) => {
    let d = '';
    for (let k = a; k <= b; k++) d += `${k===a?'M':'L'}${X(k).toFixed(1)},${Y(s[k].disc[j]).toFixed(1)}`;
    return `<path d="${d}" fill="none" style="stroke:${DISC_COL[j]}" stroke-width="1.4"/>`;
  }).join('');
  const cur = i >= a && i <= b ? `<line x1="${X(i)}" x2="${X(i)}" y1="0" y2="${H}" style="stroke:var(--sand)" stroke-width="1.5"/>` : '';
  svg.innerHTML = lines + cur;
}

const draw = () => { domeSvg(); readout(); strips(); };
const setI = k => { i = Math.max(0, Math.min(day.samples.length-1, k)); $('t').value = i; draw(); };

function pickDay(d) {
  root.querySelectorAll('#gt-days button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.d === d));
  compute(d);
}

// Ask the worker for one day of the current dome and settings; the newest request wins.
let jobId = 0, pendingDay = null;
function compute(d) {
  const key = [freq, d, settings.kappa, settings.gamma, settings.budgetMilliamps, supplies].join('|');
  pendingDay = d;
  if (days[key]) return show(days[key]);
  const id = ++jobId;
  $('vname').textContent = freq + 'V…';
  worker.postMessage({ id, key, day: d, step: 5, faces: geometry[freq].tiles, settings, supplies });
}
// Each reply carries the key of its own request, so a late reply is cached under the
// dome, day and settings it was computed for; only the newest request is shown.
worker.onmessage = ({ data: r }) => {
  if (!alive) return;
  if (r.error) { $('vname').textContent = freq + 'V (did not load)'; return; }
  days[r.key] = r.day;
  if (r.id === jobId) show(r.day);
};
worker.onerror = () => { if (alive) $('vname').textContent = freq + 'V (did not load)'; };
function show(dd) {
  const h = day ? day.samples[i].h : null;
  day = dd;
  data.days = [dd];
  TILE_MAX_LM = dd.full_lm; DOME_MAX_LM = data.faces.length * TILE_MAX_LM;
  $('vname').textContent = freq + 'V';
  $('t').max = day.samples.length - 1;
  $('strips').innerHTML = '';
  if (pies) loadPies(); else draw();
  if (first) { first = false; jump('set'); setI(i - 12); } else if (h !== null) setI(Math.round(h * 60 / day.step));
}
let first = true;

function jump(kind) {
  const s = day.samples;
  const k = kind === 'noon' ? s.findIndex(x => x.h >= 12)
    : kind === 'rise' ? s.findIndex((x, k) => k && s[k-1].el <= 0 && x.el > 0)
    : kind === 'set' ? s.findIndex((x, k) => k && s[k-1].el > 0 && x.el <= 0)
    : s.findIndex((x, k) => k && s[k-1].el > -6 && x.el <= -6 && x.h > 12);
  setI(k);
}

$('days').innerHTML = DAYS.map(x => `<button data-d="${x.d}">${x.name}</button>`).join('');
$('ranges').innerHTML = [['day','Whole day'],['rise','Sunrise ±2 h'],['set','Sunset ±2 h']].map(([k, n]) => `<button data-r="${k}" aria-pressed="${k==='day'}">${n}</button>`).join('');
$('days').addEventListener('click', e => { const b = e.target.closest('button'); if (b) pickDay(+b.dataset.d); });
$('ranges').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; range = b.dataset.r;
  root.querySelectorAll('#gt-ranges button').forEach(x => x.setAttribute('aria-pressed', x === b)); strips(); });
root.querySelectorAll('[data-jump]').forEach(b => b.addEventListener('click', () => jump(b.dataset.jump)));
$('t').addEventListener('input', e => setI(+e.target.value));
$('play').addEventListener('click', () => {
  if (timer) { clearInterval(timer); timer = null; $('play').textContent = 'Play'; return; }
  $('play').textContent = 'Pause';
  timer = setInterval(() => setI((i + 1) % day.samples.length), 80);
});
const ro = new ResizeObserver(() => day && strips());
ro.observe(root);

function load(v) {
  freq = v;
  $('vname').textContent = v + 'V…';
  const go = () => { if (!alive || freq !== v) return; data = { v, faces: geometry[v].tiles.map(f => f.v), empty: geometry[v].empty }; compute(pendingDay ?? 339); };
  if (geometry[v]) return go();
  fetch(`${BASE}faces-v${v}.json`).then(r => r.json()).then(j => { geometry[v] = j; go(); })
    .catch(() => { if (alive) $('vname').textContent = v + 'V (did not load)'; });
}
$('v').addEventListener('input', e => load(+e.target.value));
$('focus').addEventListener('input', e => { settings = { ...settings, kappa: +e.target.value }; $('kname').textContent = settings.kappa.toFixed(1); if (data) compute(pendingDay ?? 339); });
$('gamma').addEventListener('input', e => { settings = { ...settings, gamma: +e.target.value }; $('gname').textContent = settings.gamma.toFixed(1); if (data) compute(pendingDay ?? 339); });
// Allowed supply counts: 1, 2, 3 and 5. The slider has a place for 4 so the stops are
// evenly spaced by count, but a move onto 4 goes on to the next allowed count.
$('supplies-n').addEventListener('input', e => {
  supplies = snapSupplies(+e.target.value, supplies);
  e.target.value = supplies;
  $('suppliesname').textContent = String(supplies);
  if (data) compute(pendingDay ?? 339);
});
$('psu').addEventListener('input', e => { settings = { ...settings, budgetMilliamps: +e.target.value * 1000 }; $('psuname').textContent = e.target.value + ' A'; if (data) compute(pendingDay ?? 339); });
function loadPies() {
  if (!pies) { $('pielegend').hidden = true; return draw(); }
  $('pielegend').hidden = false;
  $('pielegend').innerHTML = 'Each pie: one wedge per LED type, clockwise from the top. Wedge area = PWM duty; the full circle = 100 %. ' +
    day.groups.map((g, k) => `<span style="white-space:nowrap"><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${GCOL[k]};margin:0 4px 0 10px"></i>${g}</span>`).join('');
  draw();
}
$('pies').addEventListener('change', e => { pies = e.target.checked; if (day) loadPies(); });
load(2);
return () => {
  alive = false
  worker.terminate()
  if (timer) clearInterval(timer)
  ro.disconnect()
}
}
