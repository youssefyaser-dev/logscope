import { parseLog, LEVELS } from './src/parse.js';
import { compile, QueryError } from './src/query.js';
import { histogram, facet, levelCounts } from './src/stats.js';
import { sampleLog } from './src/sample.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const COL = { debug: 'var(--debug)', info: 'var(--info)', warn: 'var(--warn)', error: 'var(--error)' };
let all = [], sel = null;
const hm = (t) => new Date(t).toISOString().slice(11, 19);

function render() {
  let f; $('err').textContent = '';
  try { f = compile($('q').value); } catch (e) { if (!(e instanceof QueryError)) throw e; $('err').textContent = e.message; f = () => true; }
  let rows = all.filter(f);
  const h = histogram(rows, 36);
  if (sel !== null && h.buckets[sel]) { const b = h.buckets[sel]; rows = rows.filter((e) => e.ts >= b.from && e.ts < b.to); } else sel = null;
  $('count').textContent = `${rows.length.toLocaleString()} of ${all.length.toLocaleString()} events`;
  const max = Math.max(1, ...h.buckets.map((b) => b.total));
  $('hist').innerHTML = h.buckets.map((b, i) => `<div class="col ${i === sel ? 'sel' : ''}" data-i="${i}" title="${hm(b.from)}  ${b.total} events">${LEVELS.map((l) => `<div style="height:${(b[l] / max) * 100}%;background:${COL[l]}"></div>`).join('')}</div>`).join('');
  $('range').textContent = h.buckets.length ? `${hm(h.start)} to ${hm(h.end)} UTC` : '';
  const lc = levelCounts(rows), tot = Math.max(1, rows.length);
  $('lv').innerHTML = [...LEVELS].reverse().map((l) => `<div class="fr" data-q="level:${l}"><b>${l}</b><span>${lc[l]}</span><i style="--c:${COL[l]};width:${(lc[l] / tot) * 100}%"></i></div>`).join('');
  $('facets').innerHTML = ['status', 'path', 'service'].map((k) => { const fs = facet(rows, k, 5); if (!fs.length) return ''; const m = fs[0].count; return `<div class="card"><h2>${k}</h2>${fs.map((x) => `<div class="fr" data-q="${k}:${esc(x.value)}"><b>${esc(x.value)}</b><span>${x.count}</span><i style="width:${(x.count / m) * 100}%"></i></div>`).join('')}</div>`; }).join('');
  const shown = rows.slice(0, 80);
  $('rows').innerHTML = shown.length ? shown.map((e) => { const extra = Object.entries(e.fields).filter(([k]) => !['method', 'path', 'agent', 'user', 'bytes'].includes(k)).slice(0, 4).map(([k, v]) => `${k}=${esc(v)}`).join(' '); return `<div class="ln ${e.level}"><span class="t">${e.ts ? hm(e.ts) : '--'}</span><span class="dot" style="--c:${COL[e.level]}"></span><span class="m">${esc(e.msg)}<em>${extra}</em></span></div>`; }).join('') : '<div class="empty">No events match this query.</div>';
}
function add(term) { const q = $('q'); if (!q.value.split(/\s+/).includes(term)) q.value = (q.value.trim() + ' ' + term).trim(); sel = null; render(); }
document.addEventListener('click', (e) => {
  const c = e.target.closest('.col'); if (c) { sel = sel === +c.dataset.i ? null : +c.dataset.i; return render(); }
  const f = e.target.closest('.fr'); if (f) add(f.dataset.q);
});
$('q').addEventListener('input', () => { sel = null; render(); });
$('theme').onclick = () => { const d = document.documentElement; d.dataset.theme = d.dataset.theme === 'dark' ? '' : 'dark'; };
$('load').onclick = () => { all = parseLog(sampleLog()); $('q').value = ''; sel = null; render(); };
all = parseLog(sampleLog()); render(); window.__ready = true;
