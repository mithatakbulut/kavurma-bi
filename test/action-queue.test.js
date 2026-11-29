import assert from 'node:assert/strict';
import test from 'node:test';

import data from '../src/data.js';
import {
  NOTE_MIN,
  PRIORITY_BANDS,
  categoryCounts,
  priorityOf,
  sortActions,
  summarizeActions,
  validateResolutionNote
} from '../src/lib/actionQueue.js';

const customerById = new Map(data.customers.map((customer) => [customer.id, customer]));
const ids = (rows) => rows.map((row) => row.id);
const action = (overrides) => ({
  id: 'AK-X',
  customerId: 'KV-X',
  category: 'teslimat',
  categoryLabel: 'Teslimat',
  due: '2026-11-23',
  status: 'pending',
  resolution: '',
  note: '',
  ...overrides
});

test('priority bands split at 75 and 55', () => {
  assert.equal(priorityOf(100).label, 'Kritik');
  assert.equal(priorityOf(75).label, 'Kritik');
  assert.equal(priorityOf(74).label, 'Yüksek');
  assert.equal(priorityOf(55).label, 'Yüksek');
  assert.equal(priorityOf(54).label, 'Normal');
  assert.equal(priorityOf(0).label, 'Normal');
  assert.deepEqual(PRIORITY_BANDS.map((band) => band.min), [75, 55, 0]);
});

test('priority classification tolerates missing and out-of-range scores', () => {
  assert.equal(priorityOf(undefined).label, 'Normal');
  assert.equal(priorityOf(Number.NaN).label, 'Normal');
  assert.equal(priorityOf(-20).label, 'Normal');
  assert.equal(priorityOf(140).label, 'Kritik');
  assert.equal(priorityOf('80').label, 'Kritik');
});

test('every demo action classifies against its subscriber score', () => {
  const expected = {
    'AK-201': 'Kritik', // KV-1042, risk 82
    'AK-202': 'Kritik', // KV-1087, risk 78
    'AK-203': 'Yüksek', // KV-0921, risk 74
    'AK-208': 'Normal' // KV-0864, risk 54
  };
  for (const [id, label] of Object.entries(expected)) {
    const row = data.actions.find((item) => item.id === id);
    const customer = customerById.get(row.customerId);
    assert.equal(priorityOf(customer.risk).label, label, id);
  }
});

test('risk sort puts the highest score first', () => {
  const rows = sortActions(data.actions, { sort: 'risk', customerById });
  assert.equal(rows[0].id, 'AK-201');
  assert.equal(rows[1].id, 'AK-202');
  const scores = rows.map((row) => customerById.get(row.customerId).risk);
  for (let index = 1; index < scores.length; index += 1) {
    assert.ok(scores[index - 1] >= scores[index], 'risk order must not increase');
  }
});

test('date sort orders by target date and ignores status', () => {
  const rows = sortActions(data.actions, { sort: 'date', customerById });
  assert.equal(rows[0].id, 'AK-212'); // resolved, but the earliest due date
  const dues = rows.map((row) => row.due);
  assert.deepEqual(dues, [...dues].sort());
  // Same-day rows fall back to risk, highest first.
  assert.deepEqual(
    ids(rows.filter((row) => row.due === '2026-11-23')),
    ['AK-201', 'AK-202', 'AK-204', 'AK-207']
  );
});

test('status sort keeps pending rows above resolved ones', () => {
  const rows = sortActions(data.actions, { sort: 'status', customerById });
  const last = rows[rows.length - 1];
  assert.equal(last.id, 'AK-212');
  assert.equal(last.status, 'resolved');
  assert.ok(rows.slice(0, -1).every((row) => row.status === 'pending'));
  assert.equal(rows[0].id, 'AK-201');
});

test('sorting is deterministic for any input order and never mutates it', () => {
  const reversed = data.actions.slice().reverse();
  const original = reversed.slice();
  for (const sort of ['risk', 'status', 'date']) {
    assert.deepEqual(
      ids(sortActions(reversed, { sort, customerById })),
      ids(sortActions(data.actions, { sort, customerById })),
      sort
    );
    assert.deepEqual(ids(reversed), ids(original), `${sort} must not reorder the input`);
  }
});

test('ties fall back to the due date and then the action id', () => {
  const customers = new Map([
    ['KV-A', { risk: 80 }],
    ['KV-B', { risk: 80 }],
    ['KV-C', { risk: 80 }]
  ]);
  const rows = sortActions([
    action({ id: 'AK-3', customerId: 'KV-A', due: '2026-11-25' }),
    action({ id: 'AK-2', customerId: 'KV-B', due: '2026-11-23' }),
    action({ id: 'AK-1', customerId: 'KV-C', due: '2026-11-23' })
  ], { sort: 'risk', customerById: customers });

  assert.deepEqual(ids(rows), ['AK-1', 'AK-2', 'AK-3']);
});

test('an unknown sort key falls back to the risk order', () => {
  assert.deepEqual(
    ids(sortActions(data.actions, { sort: 'nope', customerById })),
    ids(sortActions(data.actions, { sort: 'risk', customerById }))
  );
});

test('category counts follow the selected status filter', () => {
  assert.deepEqual(categoryCounts(data.actions), {
    all: 12, teslimat: 4, odeme: 3, 'geri-kazanim': 5
  });
  assert.deepEqual(categoryCounts(data.actions, 'pending'), {
    all: 11, teslimat: 4, odeme: 3, 'geri-kazanim': 4
  });
  assert.deepEqual(categoryCounts(data.actions, 'resolved'), {
    all: 1, teslimat: 0, odeme: 0, 'geri-kazanim': 1
  });
});

test('category counts always add up to the scoped total', () => {
  for (const status of ['all', 'pending', 'resolved']) {
    const counts = categoryCounts(data.actions, status);
    const sum = counts.teslimat + counts.odeme + counts['geri-kazanim'];
    assert.equal(sum, counts.all, status);
  }
});

test('summary separates pending from resolved work', () => {
  assert.deepEqual(summarizeActions(data.actions), {
    total: 12,
    pending: 11,
    resolved: 1,
    resolvedShare: 1 / 12
  });
  assert.deepEqual(summarizeActions([]), { total: 0, pending: 0, resolved: 0, resolvedShare: 0 });
});

test('resolution note requires at least eight non-space characters', () => {
  assert.equal(NOTE_MIN, 8);

  for (const value of ['', '   ', '\n\t ', undefined, null]) {
    const result = validateResolutionNote(value);
    assert.equal(result.ok, false);
    assert.equal(result.value, '');
    assert.ok(result.error.includes('zorunlu'), `empty note needs a required message: ${value}`);
  }

  const short = validateResolutionNote('kargo');
  assert.equal(short.ok, false);
  assert.ok(short.error.includes('8'), 'short note names the minimum length');

  assert.equal(validateResolutionNote('abcdefg').ok, false);
  assert.equal(validateResolutionNote('abcdefgh').ok, true);
});

test('a valid resolution note is whitespace-collapsed and trimmed', () => {
  const result = validateResolutionNote('  Kargo   takibi paylaşıldı  ');
  assert.equal(result.ok, true);
  assert.equal(result.value, 'Kargo takibi paylaşıldı');
  assert.equal(result.error, '');
});
