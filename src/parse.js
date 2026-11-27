export const LEVELS = ['debug', 'info', 'warn', 'error'];
const ALIAS = { warning: 'warn', err: 'error', fatal: 'error', critical: 'error', trace: 'debug', information: 'info' };
export const normLevel = (v) => { const s = String(v || '').toLowerCase(); const l = ALIAS[s] || s; return LEVELS.includes(l) ? l : null; };

const MON = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
export function parseTime(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return v < 1e11 ? v * 1000 : v;
  const s = String(v).trim();
  if (/^\d+(\.\d+)?$/.test(s)) return parseTime(Number(s));
  const m = s.match(/^(\d{2})\/(\w{3})\/(\d{4}):(\d{2}):(\d{2}):(\d{2}) ([+-])(\d{2})(\d{2})$/);
  if (m) {
    const off = (m[7] === '-' ? -1 : 1) * (Number(m[8]) * 60 + Number(m[9]));
    return Date.UTC(+m[3], MON[m[2]], +m[1], +m[4], +m[5], +m[6]) - off * 60000;
  }
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : t;
}

export function parseLogfmt(line) {
  const out = {}; const re = /([\w.\-]+)=(?:"((?:[^"\\]|\\.)*)"|(\S*))/g; let m;
  while ((m = re.exec(line))) out[m[1]] = m[2] !== undefined ? m[2].replace(/\\(.)/g, '$1') : m[3];
  return out;
}

const NGINX = /^(\S+) \S+ (\S+) \[([^\]]+)\] "(\S+) (\S+)(?: [^"]*)?" (\d{3}) (\d+|-)(?: "([^"]*)" "([^"]*)")?/;

function build(raw, f, line) {
  const ts = parseTime(f.ts ?? f.time ?? f.timestamp ?? f['@timestamp']);
  let level = normLevel(f.level ?? f.lvl ?? f.severity);
  const msg = String(f.msg ?? f.message ?? '');
  if (!level) level = /\b(error|exception|fatal)\b/i.test(raw) ? 'error' : /\bwarn(ing)?\b/i.test(raw) ? 'warn' : 'info';
  const fields = { ...f };
  for (const k of ['ts', 'time', 'timestamp', '@timestamp', 'level', 'lvl', 'severity', 'msg', 'message']) delete fields[k];
  return { line, raw, ts, level, msg, fields };
}

export function parseLine(raw, line = 0) {
  const s = raw.trim();
  if (s.startsWith('{') && s.endsWith('}')) {
    try { const o = JSON.parse(s); if (o && typeof o === 'object') { const flat = {}; for (const [k, v] of Object.entries(o)) flat[k] = typeof v === 'object' && v !== null ? JSON.stringify(v) : v; return build(s, flat, line); } } catch { /* fall through */ }
  }
  const n = s.match(NGINX);
  if (n) {
    const status = Number(n[6]);
    const e = build(s, { ts: n[3], method: n[4], path: n[5], status, bytes: n[7] === '-' ? 0 : Number(n[7]), ip: n[1], user: n[2], agent: n[9] || '' }, line);
    e.level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info';
    e.msg = `${n[4]} ${n[5]} ${status}`;
    return e;
  }
  const kv = parseLogfmt(s);
  if (Object.keys(kv).length >= 2 && (kv.level || kv.lvl || kv.msg || kv.time || kv.ts)) return build(s, kv, line);
  return build(s, { msg: s }, line);
}

export function parseLog(text) {
  return text.split(/\r?\n/).map((l, i) => [l, i + 1]).filter(([l]) => l.trim()).map(([l, i]) => parseLine(l, i));
}
