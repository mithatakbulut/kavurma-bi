import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../src/data.js';
import {
  churnRate,
  findWeek,
  flowNote,
  formatChurn,
  keepWeekInWindow,
  netTone,
  summarizeFlow,
  weekEnd,
  weekNet,
  weekRangeLabel,
  weeksWithStats
} from '../src/lib/flowStats.js';

// Three weeks ending at 1000 active subscribers. The bases walk back through
// each net delta: 993 → 995 → 987 going backwards.
const weeks = [
  { start: '2026-11-02', joined: 18, cancelled: 10 },
  { start: '2026-11-09', joined: 12, cancelled: 14 },
  { start: '2026-11-16', joined: 20, cancelled: 13 }
];
const stats = weeksWithStats(weeks, 1000);

test('net delta is joins minus cancels and carries a tone', () => {
  assert.equal(weekNet({ joined: 20, cancelled: 13 }), 7);
  assert.equal(weekNet({ joined: 12, cancelled: 14 }), -2);
  assert.equal(weekNet({ joined: 5, cancelled: 5 }), 0);
  assert.equal(netTone(7), 'pos');
  assert.equal(netTone(-2), 'neg');
  assert.equal(netTone(0), 'flat');
});

test('every week starts from the base left by its later weeks', () => {
  assert.deepEqual(stats.map((week) => week.net), [8, -2, 7]);
  assert.deepEqual(stats.map((week) => week.startBase), [987, 995, 993]);
  assert.deepEqual(stats.map((week) => week.endBase), [995, 993, 1000]);
  assert.equal(stats[0].startBase + weekNet(stats[0]), stats[0].endBase);
  assert.ok(Math.abs(stats[1].churnRate - 14 / 995) < 1e-12);
  assert.ok(Math.abs(stats[2].churnRate - 13 / 993) < 1e-12);
  assert.deepEqual(weeksWithStats([], 1000), []);
  assert.deepEqual(weeksWithStats(weeks, Number.NaN), []);
});

test('churn rate refuses a base it cannot divide by', () => {
  assert.equal(churnRate(10, 0), null);
  assert.equal(churnRate(10, -5), null);
  assert.equal(churnRate(Number.NaN, 100), null);
  assert.equal(churnRate(10, Number.POSITIVE_INFINITY), null);
  assert.equal(churnRate(0, 100), 0);
  assert.equal(churnRate(3, 120), 0.025);
});

test('period summary totals the window and divides churn by its opening base', () => {
  const summary = summarizeFlow(stats);
  assert.equal(summary.count, 3);
  assert.equal(summary.joined, 50);
  assert.equal(summary.cancelled, 37);
  assert.equal(summary.net, 13);
  assert.equal(summary.startBase, 987);
  assert.equal(summary.endBase, 1000);
  assert.ok(Math.abs(summary.churnRate - 37 / 987) < 1e-12);
  assert.ok(Math.abs(summary.meanWeeklyChurn - (10 / 987 + 14 / 995 + 13 / 993) / 3) < 1e-12);
  assert.equal(summarizeFlow([]).churnRate, null);
  assert.equal(summarizeFlow([]).meanWeeklyChurn, null);
});

test('a selection survives only inside the new window', () => {
  assert.equal(findWeek(stats, '2026-11-09').net, -2);
  assert.equal(findWeek(stats, '2026-01-01'), null);
  assert.equal(keepWeekInWindow(stats, '2026-11-09'), '2026-11-09');
  assert.equal(keepWeekInWindow(stats.slice(-2), '2026-11-02'), null);
  assert.equal(keepWeekInWindow(stats.slice(-2), '2026-11-16'), '2026-11-16');
  assert.equal(keepWeekInWindow(stats, null), null);
});

test('the operational note follows the week direction and churn average', () => {
  const summary = summarizeFlow(stats);
  assert.match(flowNote(stats[0], summary), /^Net büyüme pozitif/);
  assert.match(flowNote(stats[0], summary), /dönem ortalamasının altında/);
  assert.match(flowNote(stats[1], summary), /^Net kayıp/);
  assert.match(flowNote(stats[1], summary), /dönem ortalamasının üzerinde/);
  assert.match(flowNote(stats[1], summary), /Riskli abonelere müdahale öncelikli/);
  assert.match(flowNote(stats[2], summary), /^Net büyüme pozitif/);
  assert.match(flowNote(stats[2], summary), /dönem ortalamasına yakın/);
  assert.match(flowNote({ net: 0, churnRate: 0 }, null), /dengede/);
  assert.equal(flowNote(null, summary), '');
});

test('week labels cover the Monday-to-Sunday range across months', () => {
  assert.equal(weekEnd('2026-11-16'), '2026-11-22');
  assert.equal(weekRangeLabel('2026-11-16'), '16 Kas – 22 Kas 2026');
  assert.equal(weekRangeLabel('2026-10-26'), '26 Eki – 1 Kas 2026');
});

test('churn renders one decimal in the page locale and never as NaN', () => {
  assert.equal(formatChurn(0.0071), '%0,7');
  assert.equal(formatChurn(null), '—');
});

test('the four-week window matches the KPI block totals and churn', () => {
  const windowStats = weeksWithStats(data.weeks, data.snapshot.activeSubscribers).slice(-4);
  const summary = summarizeFlow(windowStats);
  assert.equal(summary.joined, data.totals.last4.joined);
  assert.equal(summary.cancelled, data.totals.last4.cancelled);
  assert.equal(summary.net, data.totals.last4.net);
  assert.ok(Math.abs(summary.churnRate - data.totals.churn) < 1e-12);
});
