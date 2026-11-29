import assert from 'node:assert/strict';
import test from 'node:test';

import data from '../src/data.js';
import {
  CREATE_CATEGORIES,
  NOTE_MIN,
  PRIORITY_BANDS,
  addDaysIso,
  buildActionItem,
  categoryCounts,
  defaultActionDue,
  nextActionId,
  priorityOf,
  sortActions,
  summarizeActions,
  validateNewAction,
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
const draft = (overrides) => ({
  customerId: 'KV-1042',
  category: 'teslimat',
  due: '2026-11-23',
  note: 'Kargo takibi paylaşıldı',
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

test('creatable categories are the three queues, without the all chip', () => {
  assert.deepEqual(
    CREATE_CATEGORIES.map((item) => item.key),
    ['teslimat', 'odeme', 'geri-kazanim']
  );
  assert.deepEqual(
    CREATE_CATEGORIES.map((item) => item.label),
    ['Teslimat', 'Ödeme', 'Geri kazanım']
  );
  assert.ok(!CREATE_CATEGORIES.some((item) => item.key === 'all'));
});

test('a complete new action passes and normalises its note', () => {
  const result = validateNewAction(draft({ note: '  Kargo   takibi  paylaşıldı ' }));
  assert.equal(result.ok, true);
  assert.deepEqual(result.errors, {});
  assert.equal(result.firstInvalid, null);
  assert.deepEqual(result.value, {
    customerId: 'KV-1042',
    category: 'teslimat',
    due: '2026-11-23',
    note: 'Kargo takibi paylaşıldı'
  });
});

test('an empty new action reports every field and names the first one', () => {
  const result = validateNewAction({});
  assert.equal(result.ok, false);
  assert.equal(result.value, null);
  assert.deepEqual(Object.keys(result.errors), ['customerId', 'category', 'due', 'note']);
  assert.equal(result.firstInvalid, 'customerId');
  assert.ok(result.errors.customerId.includes('abone'));
  assert.ok(result.errors.due.includes('Hedef tarih'));
});

test('new action validation rejects unknown subscribers, categories and dates', () => {
  const unknown = validateNewAction(draft({ customerId: 'KV-9999' }), { customerById });
  assert.equal(unknown.ok, false);
  assert.ok(unknown.errors.customerId.includes('bulunamadı'));

  const badCategory = validateNewAction(draft({ category: 'iade' }));
  assert.equal(badCategory.ok, false);
  assert.equal(badCategory.firstInvalid, 'category');
  assert.ok(badCategory.errors.category);

  for (const due of ['', '23.11.2026', '2026-02-30', '2026-13-01']) {
    const result = validateNewAction(draft({ due }));
    assert.equal(result.ok, false, `due=${due}`);
    assert.ok(result.errors.due, `due=${due}`);
  }
  assert.equal(validateNewAction(draft({ due: '2027-02-28' })).ok, true);
  assert.equal(validateNewAction(draft({ due: '2028-02-29' })).ok, true);
});

test('new action notes reuse the eight-character operations note rule', () => {
  for (const note of ['', '   ', '\n\t ']) {
    const result = validateNewAction(draft({ note }));
    assert.equal(result.ok, false, `note=${JSON.stringify(note)}`);
    assert.ok(result.errors.note.includes('zorunlu'));
  }

  const short = validateNewAction(draft({ note: 'kargo' }));
  assert.equal(short.ok, false);
  assert.equal(short.firstInvalid, 'note');
  assert.ok(short.errors.note.includes(String(NOTE_MIN)));

  assert.equal(
    validateNewAction(draft({ note: 'a      b' })).ok,
    false,
    'collapsing the spaces leaves fewer than eight characters'
  );
  assert.equal(validateNewAction(draft({ note: 'abcdefgh' })).ok, true);
});

test('the next action id continues above the highest numbered action', () => {
  assert.equal(nextActionId(data.actions), 'AK-213');
  assert.equal(nextActionId([]), 'AK-1');
  assert.equal(nextActionId([{ id: 'AK-009' }, { id: 'nope' }, { id: null }, {}]), 'AK-10');
  assert.equal(
    nextActionId([{ id: 'AK-212' }, { id: 'AK-300' }, { id: 'AK-099' }]),
    'AK-301'
  );
});

test('a new action item is deterministic and stays pending', () => {
  const input = draft({ note: '  Ücretsiz  telafi kutusu gönderildi ' });
  const expected = {
    id: 'AK-213',
    customerId: 'KV-1042',
    category: 'teslimat',
    categoryLabel: 'Teslimat',
    due: '2026-11-23',
    status: 'pending',
    resolution: '',
    note: 'Ücretsiz telafi kutusu gönderildi'
  };

  assert.deepEqual(buildActionItem(input, data.actions), expected);
  assert.deepEqual(buildActionItem(input, data.actions), expected, 'same input, same item');

  const sourceIds = ids(data.actions);
  buildActionItem(input, data.actions);
  assert.deepEqual(ids(data.actions), sourceIds, 'building must not touch the queue');

  assert.equal(buildActionItem(draft({ note: 'kısa' }), data.actions), null);
  assert.equal(buildActionItem(draft({ category: 'iade' }), data.actions), null);
  assert.equal(buildActionItem({}, data.actions), null);

  const second = buildActionItem(draft({ category: 'odeme' }), [expected, ...data.actions]);
  assert.equal(second.id, 'AK-214');
  assert.equal(second.categoryLabel, 'Ödeme');
});

test('prepending a new action moves the counts and the summary bar', () => {
  const item = buildActionItem(draft({ customerId: 'KV-1087', category: 'odeme' }), data.actions);
  const next = [item, ...data.actions];

  assert.equal(categoryCounts(next).all, 13);
  assert.equal(categoryCounts(next).odeme, 4);
  assert.equal(categoryCounts(next)['geri-kazanim'], 5);
  assert.equal(categoryCounts(next, 'pending').all, 12);

  const summary = summarizeActions(next);
  assert.equal(summary.pending, 12);
  assert.equal(summary.resolved, 1);
  assert.equal(summary.total, 13);

  // KV-1087 has risk 78, so the seeded AK-201 (risk 82) keeps the top slot.
  assert.equal(sortActions(next, { sort: 'risk', customerById })[0].id, 'AK-201');
});

test('the default target date is the next demo day and rolls over correctly', () => {
  assert.equal(defaultActionDue('2026-11-22'), '2026-11-23');
  assert.equal(defaultActionDue('2026-12-31'), '2027-01-01');
  assert.equal(defaultActionDue('2028-02-28'), '2028-02-29');
  assert.match(defaultActionDue('nope'), /^\d{4}-\d{2}-\d{2}$/);

  assert.equal(addDaysIso('2026-11-22', 5), '2026-11-27');
  assert.equal(addDaysIso('2026-11-22'), '2026-11-23');
  assert.equal(addDaysIso('nope'), '');
});
