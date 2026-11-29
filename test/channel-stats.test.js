import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../src/data.js';
import {
  DEFAULT_SORT,
  SORT_KEYS,
  channelChurnRate,
  channelSeed,
  channelStats,
  compareChannels,
  focusChannel,
  formatChannelPct,
  sortChannels,
  summarizeChannels,
  tenureMonths
} from '../src/lib/channelStats.js';

const channels = [
  { label: 'Instagram', value: 39 },
  { label: 'Tavsiye', value: 24 },
  { label: 'Kafe standı', value: 17 },
  { label: 'E-posta', value: 10 }
];

test('the loss metric is seeded by the label and stays stable', () => {
  assert.equal(channelSeed('Instagram'), channelSeed('Instagram'));
  assert.notEqual(channelSeed('Instagram'), channelSeed('Tavsiye'));
  assert.equal(channelSeed(''), channelSeed(''));
  for (const channel of channels) {
    const seed = channelSeed(channel.label);
    assert.ok(seed >= 0 && seed <= 1, `${channel.label} seed stays normalised`);
    const rate = channelChurnRate(channel.label);
    assert.ok(rate >= 0.018 && rate <= 0.078, `${channel.label} rate stays in the documented band`);
    assert.equal(rate, channelChurnRate(channel.label));
  }
  assert.equal(channelSeed('Instagram'), 0.06087399159112805);
});

test('each row carries its share and the losses that rate implies', () => {
  const rows = channelStats(channels);
  assert.equal(rows.length, 4);
  assert.equal(rows[0].label, 'Instagram');
  assert.equal(rows[0].share, 39 / 90);
  assert.equal(rows[3].share, 10 / 90);
  assert.ok(Math.abs(rows.reduce((sum, row) => sum + row.share, 0) - 1) < 1e-12);
  for (const row of rows) {
    assert.equal(row.churnRate, channelChurnRate(row.label));
    assert.equal(row.lost, Math.round(row.value * row.churnRate));
  }
  assert.deepEqual(channelStats([]), []);
  assert.deepEqual(channelStats(null), []);
  assert.deepEqual(channels.map((channel) => channel.value), [39, 24, 17, 10]);
});

test('channels with no subscribers split no share', () => {
  const rows = channelStats([{ label: 'Boş', value: 0 }, { label: 'Eksik', value: Number.NaN }]);
  assert.deepEqual(rows.map((row) => row.share), [0, 0]);
  assert.deepEqual(rows.map((row) => row.value), [0, 0]);
  assert.equal(summarizeChannels([{ label: 'Boş', value: 0 }]).retentionRate, null);
});

test('every sort is highest first and readable through the row metric', () => {
  assert.deepEqual(
    sortChannels(channels, 'subscribers').map((row) => row.value),
    [39, 24, 17, 10]
  );
  assert.deepEqual(
    sortChannels(channels, 'share').map((row) => row.share),
    [...sortChannels(channels, 'share').map((row) => row.share)].sort((a, b) => b - a)
  );
  const byChurn = sortChannels(channels, 'churn');
  for (let index = 1; index < byChurn.length; index += 1) {
    assert.ok(byChurn[index - 1].churnRate >= byChurn[index].churnRate);
  }
  assert.equal(byChurn[0].label, 'E-posta');
  assert.deepEqual(SORT_KEYS, ['subscribers', 'share', 'churn']);
});

test('an unknown sort key falls back to the subscriber ranking', () => {
  assert.deepEqual(
    sortChannels(channels, 'bilinmeyen').map((row) => row.label),
    sortChannels(channels, DEFAULT_SORT).map((row) => row.label)
  );
  assert.deepEqual(sortChannels(channels, undefined), sortChannels(channels, DEFAULT_SORT));
});

test('ties break on the Turkish label order, never on input order', () => {
  const tied = [
    { label: 'Tavsiye', value: 10 },
    { label: 'Instagram', value: 10 },
    { label: 'E-posta', value: 10 }
  ];
  assert.deepEqual(
    sortChannels(tied, 'subscribers').map((row) => row.label),
    ['E-posta', 'Instagram', 'Tavsiye']
  );
  assert.deepEqual(
    sortChannels([...tied].reverse(), 'share').map((row) => row.label),
    ['E-posta', 'Instagram', 'Tavsiye']
  );
  const flat = [{ label: 'Zeta', churnRate: 0.03 }, { label: 'Alfa', churnRate: 0.03 }];
  assert.ok(compareChannels(flat[1], flat[0], 'churn') < 0);
  assert.ok(compareChannels(flat[0], flat[1], 'churn') > 0);
});

test('the ranking is invariant under the input order for every key', () => {
  for (const key of SORT_KEYS) {
    const expected = sortChannels(channels, key).map((row) => row.label);
    assert.deepEqual(sortChannels([...channels].reverse(), key).map((row) => row.label), expected);
    assert.deepEqual(sortChannels([...channels].reverse().reverse(), key).map((row) => row.label), expected);
  }
});

test('the card summary reads retention, tenure and the focus channel', () => {
  const summary = summarizeChannels(channels);
  assert.equal(summary.count, 4);
  assert.equal(summary.joined, 90);
  assert.equal(summary.lost, 4);
  assert.ok(Math.abs(summary.churnRate - 4 / 90) < 1e-12);
  assert.ok(Math.abs(summary.retentionRate - (1 - 4 / 90)) < 1e-12);
  assert.equal(summary.averageTenureMonths, 1 / summary.churnRate);
  assert.equal(summary.focus.label, 'E-posta');
  assert.equal(summary.focus.churnRate, channelChurnRate('E-posta'));

  const empty = summarizeChannels([]);
  assert.deepEqual(
    { count: empty.count, joined: empty.joined, lost: empty.lost },
    { count: 0, joined: 0, lost: 0 }
  );
  assert.equal(empty.churnRate, null);
  assert.equal(empty.retentionRate, null);
  assert.equal(empty.averageTenureMonths, null);
  assert.equal(empty.focus, null);
});

test('the focus channel prefers loss volume, then rate, then label', () => {
  assert.equal(
    focusChannel([
      { label: 'A', lost: 2, churnRate: 0.09 },
      { label: 'B', lost: 5, churnRate: 0.02 },
      { label: 'C', lost: 1, churnRate: 0.01 }
    ]).label,
    'B'
  );
  assert.equal(
    focusChannel([
      { label: 'Zeta', lost: 3, churnRate: 0.02 },
      { label: 'Alfa', lost: 3, churnRate: 0.04 }
    ]).label,
    'Alfa'
  );
  assert.equal(
    focusChannel([
      { label: 'Zeta', lost: 3, churnRate: 0.04 },
      { label: 'Alfa', lost: 3, churnRate: 0.04 }
    ]).label,
    'Alfa'
  );
  assert.equal(focusChannel([]), null);
});

test('tenure and percentages refuse values they cannot format', () => {
  assert.equal(tenureMonths(0.05), 20);
  assert.equal(tenureMonths(0), null);
  assert.equal(tenureMonths(null), null);
  assert.equal(formatChannelPct(0.38), '%38,0');
  assert.equal(formatChannelPct(0.041), '%4,1');
  assert.equal(formatChannelPct(null), '\u2014');
});

test('the overview card reads the same figures as the demo data', () => {
  const summary = summarizeChannels(data.channels);
  assert.equal(summary.joined, data.totals.channelsTotal);
  assert.equal(summary.joined, data.totals.last4.joined);
  assert.equal(summary.lost, channelStats(data.channels).reduce((sum, row) => sum + row.lost, 0));
  assert.equal(sortChannels(data.channels, 'subscribers')[0].label, 'Instagram');
  assert.equal(summarizeChannels(data.channels).focus.label, 'E-posta');
});
