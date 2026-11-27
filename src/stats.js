import { LEVELS } from './parse.js';

export function histogram(entries, n = 30) {
  const timed = entries.filter((e) => e.ts != null);
  if (!timed.length) return { start: 0, end: 0, step: 0, buckets: [] };
  let start = Math.min(...timed.map((e) => e.ts)), end = Math.max(...timed.map((e) => e.ts));
  if (end === start) end = start + 1;
  const step = Math.ceil((end - start + 1) / n);
  const buckets = Array.from({ length: n }, (_, i) => ({ from: start + i * step, to: start + (i + 1) * step, total: 0, debug: 0, info: 0, warn: 0, error: 0 }));
  for (const e of timed) { const b = buckets[Math.min(n - 1, Math.floor((e.ts - start) / step))]; b.total++; b[e.level]++; }
  return { start, end, step, buckets };
}

export function facet(entries, field, top = 6) {
  const m = new Map();
  for (const e of entries) { const v = field === 'level' ? e.level : e.fields[field]; if (v === undefined || v === '') continue; m.set(String(v), (m.get(String(v)) || 0) + 1); }
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, top).map(([value, count]) => ({ value, count }));
}

export const levelCounts = (entries) => Object.fromEntries(LEVELS.map((l) => [l, entries.filter((e) => e.level === l).length]));
export const inRange = (entries, from, to) => entries.filter((e) => e.ts != null && e.ts >= from && e.ts < to);
