// Channel health maths behind the "Abone kaynağı" card on /genel-bakis.
//
// The demo data only stores how many subscribers each channel brought in, so
// the loss metric is derived here instead of being invented in the view: a
// stable FNV-1a seed per label draws a monthly loss rate between 1,8% and 7,8%.
// The same channel therefore reports the same kayıp % on every reload, build
// and test run, and the card, its sort control and the expanded breakdown all
// read the same numbers.

import { pct } from './format.js';

export const DEFAULT_SORT = 'subscribers';

export const SORT_OPTIONS = [
  { key: 'subscribers', label: 'Abone' },
  { key: 'share', label: 'Pay %' },
  { key: 'churn', label: 'Kayıp %' }
];

export const SORT_KEYS = SORT_OPTIONS.map((option) => option.key);

const MIN_CHURN = 0.018;
const CHURN_SPAN = 0.06;
const DASH = '\u2014';

// FNV-1a over the channel label, normalised to 0..1. Labels are the only
// stable per-channel identity the client data carries.
export function channelSeed(label) {
  let hash = 0x811c9dc5;
  for (const char of String(label ?? '')) {
    hash ^= char.codePointAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) / 0xffffffff;
}

// Monthly loss rate for a channel: 1,8% for a seed of 0 up to 7,8% at 1.
export const channelChurnRate = (label) => MIN_CHURN + channelSeed(label) * CHURN_SPAN;

const toValue = (value) => (Number.isFinite(value) && value > 0 ? value : 0);

// One row per channel with the figures every surface needs: the share of new
// subscribers it brought in, its derived loss rate and the subscribers that
// rate implies.
export function channelStats(channels) {
  const list = Array.isArray(channels) ? channels : [];
  const total = list.reduce((sum, channel) => sum + toValue(channel?.value), 0);
  return list.map((channel) => {
    const value = toValue(channel.value);
    const churnRate = channelChurnRate(channel.label);
    return {
      ...channel,
      value,
      share: total > 0 ? value / total : 0,
      churnRate,
      lost: Math.round(value * churnRate)
    };
  });
}

const byLabel = (left, right) => String(left.label ?? '').localeCompare(String(right.label ?? ''), 'tr');

// Highest first for every key; a tie falls back to the Turkish label order so
// two rows never swap places between renders, reloads or test runs.
export function compareChannels(left, right, key) {
  const primary = key === 'share'
    ? right.share - left.share
    : key === 'churn'
      ? right.churnRate - left.churnRate
      : right.value - left.value;
  return primary || byLabel(left, right);
}

export function sortChannels(channels, sort = DEFAULT_SORT) {
  const key = SORT_KEYS.includes(sort) ? sort : DEFAULT_SORT;
  return channelStats(channels).sort((left, right) => compareChannels(left, right, key));
}

// The channel whose loss volume matters most today: most lost subscribers,
// then the worse rate, then the Turkish label order.
export function focusChannel(rows) {
  const list = Array.isArray(rows) ? rows : [];
  if (!list.length) return null;
  return list.reduce((best, row) => {
    if (row.lost !== best.lost) return row.lost > best.lost ? row : best;
    if (row.churnRate !== best.churnRate) return row.churnRate > best.churnRate ? row : best;
    return byLabel(row, best) < 0 ? row : best;
  }, list[0]);
}

// Expected months a subscriber stays on a channel at a given monthly rate.
export const tenureMonths = (churnRate) => (
  Number.isFinite(churnRate) && churnRate > 0 ? 1 / churnRate : null
);

// Card-level reading: retention is the complement of the loss volume over the
// subscribers it came from, and the expected tenure is 1 / that monthly rate.
export function summarizeChannels(channels) {
  const rows = channelStats(channels);
  const joined = rows.reduce((sum, row) => sum + row.value, 0);
  const lost = rows.reduce((sum, row) => sum + row.lost, 0);
  const churnRate = joined > 0 ? lost / joined : null;
  return {
    count: rows.length,
    joined,
    lost,
    churnRate,
    retentionRate: churnRate == null ? null : 1 - churnRate,
    averageTenureMonths: tenureMonths(churnRate),
    focus: focusChannel(rows)
  };
}

export const formatChannelPct = (rate) => (Number.isFinite(rate) ? pct.format(rate) : DASH);
