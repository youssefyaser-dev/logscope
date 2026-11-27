import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLine, parseLog, parseTime, parseLogfmt } from '../src/parse.js';
import { compile, search, QueryError } from '../src/query.js';
import { histogram, facet, levelCounts, inRange } from '../src/stats.js';
import { sampleLog, T0 } from '../src/sample.js';

const NG = '10.0.4.12 - - [27/Nov/2026:09:00:05 +0000] "GET /api/search HTTP/1.1" 503 512 "-" "Mozilla/5.0"';

test('nginx line: fields, level from status, utc time', () => {
  const e = parseLine(NG);
  assert.equal(e.fields.status, 503); assert.equal(e.fields.path, '/api/search'); assert.equal(e.level, 'error');
  assert.equal(e.ts, T0 + 5000);
  assert.equal(parseLine(NG.replace('503', '404')).level, 'warn');
});
test('nginx time zone offset is applied', () => {
  assert.equal(parseTime('27/Nov/2026:11:00:00 +0200'), T0);
});
test('json line', () => {
  const e = parseLine('{"ts":"2026-11-27T09:00:00Z","level":"WARNING","msg":"slow","ms":900,"meta":{"a":1}}');
  assert.equal(e.level, 'warn'); assert.equal(e.ts, T0); assert.equal(e.fields.ms, 900); assert.equal(e.fields.meta, '{"a":1}');
});
test('logfmt with quoted values', () => {
  assert.deepEqual(parseLogfmt('a=1 b="two words" c='), { a: '1', b: 'two words', c: '' });
  const e = parseLine('time=2026-11-27T09:00:00Z level=error service=web msg="db down"');
  assert.equal(e.msg, 'db down'); assert.equal(e.level, 'error'); assert.equal(e.fields.service, 'web');
});
test('plain text falls back to guessing the level', () => {
  assert.equal(parseLine('Unhandled exception in worker').level, 'error');
  assert.equal(parseLine('all good').level, 'info');
  assert.equal(parseLine('all good').ts, null);
});
test('parseLog skips blank lines and numbers lines', () => {
  const l = parseLog('a\n\n  \nb\r\nc');
  assert.deepEqual(l.map((e) => e.line), [1, 4, 5]);
});

const data = parseLog(sampleLog());
test('sample log is parseable and mixed', () => {
  assert.ok(data.length > 600); assert.ok(data.every((e) => e.ts != null));
  assert.ok(data.some((e) => e.fields.service === 'worker'));
  assert.equal(sampleLog(), sampleLog());
});
test('query: free text, field, negation', () => {
  assert.ok(search(data, 'checkout').every((e) => e.raw.includes('checkout')));
  const a = search(data, 'status:503').length, b = search(data, 'status:503 -path:/api*').length;
  assert.ok(a > 0 && b < a);
});
test('query: numeric comparison and alternatives', () => {
  assert.ok(search(data, 'status:>=500').every((e) => e.fields.status >= 500));
  const both = search(data, 'status:502,503').length;
  assert.equal(both, search(data, 'status:502').length + search(data, 'status:503').length);
});
test('query: level ranges', () => {
  const w = search(data, 'level:>=warn');
  assert.ok(w.length > 0 && w.every((e) => e.level === 'warn' || e.level === 'error'));
  assert.ok(search(data, 'level:error').every((e) => e.level === 'error'));
});
test('query: quoted phrase and wildcard', () => {
  assert.ok(search(data, '"payment gateway"').length > 0);
  assert.ok(search(data, 'path:/products*').every((e) => e.fields.path.startsWith('/products')));
});
test('query errors', () => {
  assert.throws(() => compile('"open'), QueryError);
  assert.throws(() => compile('level:loud'), QueryError);
  assert.throws(() => compile('status:>x'), QueryError);
  assert.equal(search(data, '').length, data.length);
});
test('histogram covers every entry', () => {
  const h = histogram(data, 20);
  assert.equal(h.buckets.length, 20); assert.equal(h.buckets.reduce((s, b) => s + b.total, 0), data.length);
  const peak = h.buckets.reduce((m, b) => (b.error > m.error ? b : m));
  assert.ok(peak.from >= T0 + 2300000 && peak.from < T0 + 2950000);
});
test('facets and counts', () => {
  const f = facet(data, 'status', 3); assert.equal(f[0].value, '200'); assert.equal(f.length, 3);
  const c = levelCounts(data); assert.equal(c.debug + c.info + c.warn + c.error, data.length);
  assert.ok(inRange(data, T0, T0 + 60000).length < data.length);
});
