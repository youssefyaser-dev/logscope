import { normLevel, LEVELS } from './parse.js';
export class QueryError extends Error {}

function tokens(q) {
  const out = []; let i = 0;
  while (i < q.length) {
    if (/\s/.test(q[i])) { i++; continue; }
    let neg = false; if (q[i] === '-' && i + 1 < q.length && !/\s/.test(q[i + 1])) { neg = true; i++; }
    let key = null; const km = q.slice(i).match(/^([\w.@\-]+):(?=\S)/);
    if (km) { key = km[1]; i += km[0].length; }
    let val;
    if (q[i] === '"') { const j = q.indexOf('"', i + 1); if (j < 0) throw new QueryError('Unterminated quote'); val = q.slice(i + 1, j); i = j + 1; }
    else { const m = q.slice(i).match(/^\S+/); val = m[0]; i += val.length; }
    out.push({ neg, key, val });
  }
  return out;
}

const wild = (p) => new RegExp('^' + p.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$', 'i');

function matcher({ key, val }) {
  const alts = val.split(',').filter(Boolean);
  if (!key) { const l = val.toLowerCase(); return (e) => e.raw.toLowerCase().includes(l); }
  const one = (v) => {
    const op = (v.match(/^(>=|<=|>|<|=)/) || [''])[0]; const rest = v.slice(op.length);
    if (key === 'level') {
      const t = LEVELS.indexOf(normLevel(rest)); if (t < 0) throw new QueryError(`Unknown level "${rest}"`);
      return (e) => { const x = LEVELS.indexOf(e.level); return op === '>=' ? x >= t : op === '<=' ? x <= t : op === '>' ? x > t : op === '<' ? x < t : x === t; };
    }
    const get = (e) => (key === 'msg' ? e.msg : e.fields[key]);
    if (op && op !== '=') {
      const n = Number(rest); if (Number.isNaN(n)) throw new QueryError(`"${rest}" is not a number`);
      return (e) => { const x = Number(get(e)); if (Number.isNaN(x)) return false; return op === '>=' ? x >= n : op === '<=' ? x <= n : op === '>' ? x > n : x < n; };
    }
    if (rest.includes('*')) { const re = wild(rest); return (e) => { const x = get(e); return x !== undefined && re.test(String(x)); }; }
    const l = rest.toLowerCase();
    return (e) => { const x = get(e); return x !== undefined && (op === '=' ? String(x).toLowerCase() === l : String(x).toLowerCase().includes(l)); };
  };
  const fs = alts.map(one); return (e) => fs.some((f) => f(e));
}

export function compile(q) {
  const ms = tokens(q || '').map((t) => { const m = matcher(t); return t.neg ? (e) => !m(e) : m; });
  return (e) => ms.every((m) => m(e));
}
export const search = (entries, q) => { const f = compile(q); return entries.filter(f); };
