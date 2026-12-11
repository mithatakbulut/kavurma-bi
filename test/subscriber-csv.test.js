import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../src/data.js';
import { canBulkSelect } from '../src/lib/roles.js';
import {
  buildSubscriberCsv,
  escapeCsvField,
  pruneSelection,
  selectionSummary,
  setAllSelected,
  subscriberCsvFileName,
  toggleSelection,
  visibleMonthlyTotal
} from '../src/lib/subscriberCsv.js';

const PLAN_PRICE = Object.fromEntries(data.plans.map((plan) => [plan.name, plan.price]));

test('toggleSelection adds and removes one id without mutating the input', () => {
  const start = new Set(['KV-1042']);

  const added = toggleSelection(start, 'KV-1087');
  assert.deepEqual([...added], ['KV-1042', 'KV-1087']);
  assert.deepEqual([...start], ['KV-1042'], 'the previous selection must stay untouched');

  const removed = toggleSelection(added, 'KV-1042');
  assert.deepEqual([...removed], ['KV-1087']);
});

test('setAllSelected adds and removes only the given rows', () => {
  const start = new Set(['KV-1042']);

  const all = setAllSelected(start, ['KV-1042', 'KV-1087', 'KV-0921'], true);
  assert.deepEqual([...all].sort(), ['KV-0921', 'KV-1042', 'KV-1087']);

  const some = setAllSelected(all, ['KV-1042', 'KV-0921'], false);
  assert.deepEqual([...some], ['KV-1087']);
});

test('pruneSelection drops rows that left the filtered list', () => {
  const start = new Set(['KV-1042', 'KV-1087']);

  const next = pruneSelection(start, ['KV-1087', 'KV-0921']);
  assert.deepEqual([...next], ['KV-1087']);
  assert.deepEqual([...start], ['KV-1042', 'KV-1087'], 'the previous selection must stay untouched');
  assert.equal(pruneSelection(start, []).size, 0);
});

test('selectionSummary counts rows and sums their monthly plan value', () => {
  const customers = [
    { id: 'A', plan: 'Keşif' },
    { id: 'B', plan: 'Ofis' },
    { id: 'C', plan: 'Keşif' }
  ];

  assert.deepEqual(
    selectionSummary(customers, new Set(['A', 'B']), { Keşif: 549, Ofis: 1274 }),
    { count: 2, monthlyTotal: 1823 }
  );
  assert.deepEqual(selectionSummary(customers, new Set(), PLAN_PRICE), { count: 0, monthlyTotal: 0 });
});

test('selectionSummary counts a row with an unknown plan but adds no value', () => {
  const customers = [
    { id: 'A', plan: 'Keşif' },
    { id: 'B', plan: 'Bilinmeyen' }
  ];

  assert.deepEqual(
    selectionSummary(customers, new Set(['A', 'B']), { Keşif: 549 }),
    { count: 2, monthlyTotal: 549 }
  );
});

test('every demo customer plan has a monthly price for the summary', () => {
  data.customers.forEach((customer) => {
    assert.equal(typeof PLAN_PRICE[customer.plan], 'number', `${customer.plan} must have a price`);
  });
});

test('the real list summary matches the selected subset', () => {
  const selected = data.customers.slice(0, 3);
  const summary = selectionSummary(data.customers, new Set(selected.map((row) => row.id)), PLAN_PRICE);
  const expected = selected.reduce((total, row) => total + PLAN_PRICE[row.plan], 0);

  assert.equal(summary.count, 3);
  assert.equal(summary.monthlyTotal, expected);
});

test('escapeCsvField leaves plain values and Turkish characters untouched', () => {
  assert.equal(escapeCsvField('Ayşe Öztürk'), 'Ayşe Öztürk');
  assert.equal(escapeCsvField('Tek Menşe'), 'Tek Menşe');
  assert.equal(escapeCsvField('KV-1042'), 'KV-1042');
  assert.equal(escapeCsvField(82), '82');
  assert.equal(escapeCsvField(null), '');
  assert.equal(escapeCsvField(undefined), '');
});

test('escapeCsvField quotes commas, quotes and line breaks per RFC 4180', () => {
  assert.equal(escapeCsvField('Fiyat, kampanya'), '"Fiyat, kampanya"');
  assert.equal(escapeCsvField('Son anket 5/5 "mükemmel"'), '"Son anket 5/5 ""mükemmel"""');
  assert.equal(escapeCsvField('satır 1\nsatır 2'), '"satır 1\nsatır 2"');
  assert.equal(escapeCsvField('satır 1\r\nsatır 2'), '"satır 1\r\nsatır 2"');
});

test('buildSubscriberCsv writes a BOM, a header and one CRLF record per subscriber', () => {
  const customers = [
    {
      id: 'KV-1164', name: 'Ayşe Öztürk', plan: 'Tek Menşe', risk: 69,
      signal: 'Fiyat, "kampanya" için aradı'
    },
    { id: 'KV-1087', name: 'Mert Kaya', plan: 'Keşif', risk: 78, signal: 'Kartı iki kez reddedildi' }
  ];

  assert.equal(
    buildSubscriberCsv(customers),
    '\uFEFF'
      + 'Abone No,Abone,Plan,Risk Skoru,Sinyal\r\n'
      + 'KV-1164,Ayşe Öztürk,Tek Menşe,69,"Fiyat, ""kampanya"" için aradı"\r\n'
      + 'KV-1087,Mert Kaya,Keşif,78,Kartı iki kez reddedildi\r\n'
  );
});

test('buildSubscriberCsv returns only the header for an empty selection', () => {
  assert.equal(
    buildSubscriberCsv([]),
    '\uFEFFAbone No,Abone,Plan,Risk Skoru,Sinyal\r\n'
  );
});

test('the export file name carries the snapshot date', () => {
  assert.equal(
    subscriberCsvFileName(data.snapshot.date),
    'kavurma-secili-aboneler-2026-11-22.csv'
  );
});

test('visibleMonthlyTotal sums exactly the rows it is given', () => {
  const customers = [
    { id: 'A', plan: 'Keşif' },
    { id: 'B', plan: 'Ofis' },
    { id: 'C', plan: 'Keşif' },
    { id: 'D', plan: 'Bilinmeyen Plan' }
  ];

  assert.equal(visibleMonthlyTotal(customers, { Keşif: 549, Ofis: 1274 }), 2372);
  assert.equal(visibleMonthlyTotal(customers.slice(0, 2), { Keşif: 549, Ofis: 1274 }), 1823);
  assert.equal(visibleMonthlyTotal([], PLAN_PRICE), 0);
});

test('only admin and operations may select subscribers in bulk', () => {
  assert.equal(canBulkSelect('admin'), true);
  assert.equal(canBulkSelect('operations'), true);
  assert.equal(canBulkSelect('viewer'), false);
  assert.equal(canBulkSelect('system'), false);
  assert.equal(canBulkSelect(undefined), false);
});
