import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_QUERY,
  QUICK_FILTERS,
  matchesFor,
  matchesQuery,
  nextActiveIndex,
  normalizeQuery,
  subscriberSearchTarget
} from '../src/lib/searchNav.js';

test('the active option wraps in both directions', () => {
  assert.equal(nextActiveIndex(0, 3, 1), 1);
  assert.equal(nextActiveIndex(1, 3, 1), 2);
  assert.equal(nextActiveIndex(2, 3, 1), 0);
  assert.equal(nextActiveIndex(0, 3, -1), 2);
  assert.equal(nextActiveIndex(1, 3, -1), 0);
  assert.equal(nextActiveIndex(2, 3, -1), 1);
});

test('an out-of-range or missing index is folded back into the list', () => {
  assert.equal(nextActiveIndex(-1, 3, 1), 0);
  assert.equal(nextActiveIndex(4, 3, 1), 2);
  assert.equal(nextActiveIndex(5, 3, -1), 1);
  assert.equal(nextActiveIndex(undefined, 3, 1), 1);
  assert.equal(nextActiveIndex(0.5, 3, 1), 1);
});

test('an empty option list never produces a negative index', () => {
  assert.equal(nextActiveIndex(0, 0, 1), 0);
  assert.equal(nextActiveIndex(3, 0, -1), 0);
  assert.equal(nextActiveIndex(0, -4, 1), 0);
});

test('a non-integer step is treated as a single move', () => {
  assert.equal(nextActiveIndex(0, 4, undefined), 1);
  assert.equal(nextActiveIndex(0, 4, 2.5), 1);
});

test('queries are capped at the field limit', () => {
  assert.equal(normalizeQuery('a'.repeat(MAX_QUERY + 20)).length, MAX_QUERY);
  assert.equal(normalizeQuery(undefined), '');
  assert.equal(normalizeQuery(null), '');
});

test('matching folds Turkish diacritics on both sides', () => {
  const byDiacritics = matchesFor('Ödeme').map((customer) => customer.id);
  const byAscii = matchesFor('odeme').map((customer) => customer.id);
  assert.deepEqual(byAscii, byDiacritics);
  assert.ok(byAscii.includes('KV-1087'));
  assert.ok(byAscii.includes('KV-0864'));

  const names = matchesFor('AYDIN').map((customer) => customer.id);
  assert.ok(names.includes('KV-1042'));
  assert.ok(names.includes('KV-1330'));
});

test('an empty query matches nothing in the dropdown but every row in a view filter', () => {
  assert.deepEqual(matchesFor(''), []);
  assert.deepEqual(matchesFor('   '), []);
  assert.equal(matchesQuery({ name: 'Selin Aydın', id: 'KV-1042', plan: 'Tek Menşe', signal: 'x' }, ''), true);
  assert.equal(matchesQuery({ name: 'Selin Aydın', id: 'KV-1042', plan: 'Tek Menşe', signal: 'x' }, 'selin'), true);
  assert.equal(matchesQuery({ name: 'Selin Aydın', id: 'KV-1042', plan: 'Tek Menşe', signal: 'x' }, 'mert'), false);
});

test('quick filters advertise counts that agree with the search index', () => {
  assert.deepEqual(QUICK_FILTERS.map((quick) => quick.id), ['risk', 'payment', 'delivery']);
  assert.equal(QUICK_FILTERS[0].count, 12);
  const payment = QUICK_FILTERS.find((quick) => quick.id === 'payment');
  const delivery = QUICK_FILTERS.find((quick) => quick.id === 'delivery');
  assert.equal(payment.count, matchesFor(payment.query).length);
  assert.equal(delivery.count, matchesFor(delivery.query).length);
  assert.ok(payment.count >= 1);
  assert.ok(delivery.count >= 1);
  assert.ok(QUICK_FILTERS.every((quick) => Object.isFrozen(quick)));
});

test('search targets keep filter, q and drawer in a stable order', () => {
  assert.deepEqual(subscriberSearchTarget({ filter: 'risk' }), {
    pathname: '/aboneler',
    search: 'filter=risk'
  });
  assert.deepEqual(subscriberSearchTarget({ filter: 'risk', q: 'ş', drawer: 'KV-1042' }), {
    pathname: '/aboneler',
    search: 'filter=risk&q=%C5%9F&drawer=KV-1042'
  });
  assert.deepEqual(subscriberSearchTarget({ q: '  selin  ' }), {
    pathname: '/aboneler',
    search: 'q=selin'
  });
  assert.deepEqual(subscriberSearchTarget({}), { pathname: '/aboneler', search: '' });
});
