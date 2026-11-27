// Deterministic sample traffic for a small web shop: nginx access lines plus JSON app logs and logfmt worker lines.
function rng(seed) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
const pick = (r, a) => a[Math.floor(r() * a.length)];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n) => String(n).padStart(2, '0');
const nginxTime = (t) => { const d = new Date(t); return `${p2(d.getUTCDate())}/${MON[d.getUTCMonth()]}/${d.getUTCFullYear()}:${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())} +0000`; };
export const T0 = Date.UTC(2026, 10, 27, 9, 0, 0);

export function sampleLog() {
  const r = rng(42), out = [];
  const paths = ['/', '/products', '/products/42', '/cart', '/checkout', '/api/search', '/api/orders', '/login', '/static/app.js'];
  const ips = ['10.0.4.12', '10.0.4.31', '172.16.2.9', '192.168.7.44', '10.0.9.80'];
  for (let i = 0; i < 520; i++) {
    const t = T0 + Math.floor((i / 520) * 3600000) + Math.floor(r() * 4000);
    const incident = t > T0 + 2400000 && t < T0 + 2900000;
    const path = pick(r, paths); const x = r();
    let status = 200; if (x > 0.93) status = 404; else if (x > 0.9) status = 301;
    if (incident && (path.startsWith('/api') || path === '/checkout') && r() < 0.7) status = pick(r, [500, 502, 503]);
    out.push({ t, line: `${pick(r, ips)} - - [${nginxTime(t)}] "${path === '/api/orders' && r() < .5 ? 'POST' : 'GET'} ${path} HTTP/1.1" ${status} ${Math.floor(200 + r() * 9000)} "-" "Mozilla/5.0"` });
  }
  const msgs = [['info', 'order placed'], ['info', 'cache refreshed'], ['warn', 'slow query'], ['info', 'session started']];
  for (let i = 0; i < 90; i++) {
    const t = T0 + Math.floor(r() * 3600000); const incident = t > T0 + 2400000 && t < T0 + 2900000;
    let [level, msg] = pick(r, msgs); let extra = {};
    if (incident && r() < 0.6) { level = 'error'; msg = pick(r, ['payment gateway timeout', 'database connection refused', 'upstream returned 503']); extra = { retry: Math.floor(r() * 3) }; }
    if (msg === 'slow query') extra = { ms: Math.floor(400 + r() * 2400), table: pick(r, ['orders', 'products', 'sessions']) };
    out.push({ t, line: JSON.stringify({ ts: new Date(t).toISOString(), level, service: pick(r, ['web', 'api', 'billing']), msg, ...extra }) });
  }
  for (let i = 0; i < 40; i++) {
    const t = T0 + Math.floor(r() * 3600000);
    out.push({ t, line: `time=${new Date(t).toISOString()} level=${r() < 0.15 ? 'warn' : 'info'} service=worker job=${pick(r, ['email-digest', 'inventory-sync', 'thumbnails'])} msg="job finished" took_ms=${Math.floor(50 + r() * 900)}` });
  }
  return out.sort((a, b) => a.t - b.t).map((x) => x.line).join('\n');
}
