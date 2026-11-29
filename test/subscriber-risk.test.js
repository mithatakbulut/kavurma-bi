import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../src/data.js';
import { canAddInterventionNote } from '../src/lib/roles.js';
import {
  NOTE_MAX,
  RISK_FACTORS,
  buildInterventionIndex,
  createInterventionNote,
  fmtNoteTime,
  riskBreakdown,
  riskRationale,
  seedInterventionLog
} from '../src/lib/subscriberRisk.js';

const firstCustomer = data.customers.find((customer) => customer.id === 'KV-1042');

test('risk factors add up to the displayed score for every subscriber', () => {
  for (const customer of data.customers) {
    const rows = riskBreakdown(customer);
    assert.equal(rows.length, RISK_FACTORS.length);
    assert.equal(rows.reduce((total, row) => total + row.points, 0), customer.risk);
    rows.forEach((row) => {
      assert.ok(row.points >= 0, `${customer.id} ${row.key} must not be negative`);
      assert.ok(row.detail.length > 0, `${customer.id} ${row.key} needs a detail`);
    });
  }
});

test('risk factor weights cover the whole score', () => {
  const total = RISK_FACTORS.reduce((sum, factor) => sum + factor.weight, 0);
  assert.equal(Math.round(total * 100), 100);
});

test('a zero score produces an all-zero breakdown', () => {
  const rows = riskBreakdown({ risk: 0, signal: 'yok', lastBox: data.snapshot.date, months: 1, plan: 'Keşif' });
  assert.deepEqual(rows.map((row) => row.points), RISK_FACTORS.map(() => 0));
});

test('risk rationale names the signal and the 35 point boundary', () => {
  const watch = riskRationale(data.customers.find((customer) => customer.risk === 41));
  assert.ok(watch[0].includes('Uygulamada 21 gündür yok'));
  assert.ok(watch.some((line) => line.includes('35-59')));

  const high = riskRationale(firstCustomer);
  assert.ok(high.some((line) => line.includes('60 ve üzerinde')));

  const healthy = riskRationale(data.customers.find((customer) => customer.risk < 35));
  assert.ok(healthy.some((line) => line.includes('35 altında')));
});

test('only admin and operations may add an intervention note', () => {
  assert.equal(canAddInterventionNote('admin'), true);
  assert.equal(canAddInterventionNote('operations'), true);
  assert.equal(canAddInterventionNote('viewer'), false);
  assert.equal(canAddInterventionNote(undefined), false);
});

test('intervention notes are trimmed and reject empty, overlong or viewer input', () => {
  const base = { author: 'Deniz Acar', at: '2026-11-29T12:00:00.000Z', id: 'note-1' };
  assert.equal(createInterventionNote({ ...base, role: 'viewer', text: 'merhaba' }), null);
  assert.equal(createInterventionNote({ ...base, role: 'operations', text: '   ' }), null);
  assert.equal(createInterventionNote({ ...base, role: 'operations', text: 'x'.repeat(NOTE_MAX + 1) }), null);

  const note = createInterventionNote({ ...base, role: 'operations', text: '  Kargo   takibi paylaşıldı  ' });
  assert.equal(note.text, 'Kargo takibi paylaşıldı');
  assert.equal(note.id, 'note-1');
  assert.equal(note.author, 'Deniz Acar');
  assert.equal(note.role, 'operations');
});

test('seeded intervention logs always contain the subscriber signal', () => {
  const log = seedInterventionLog(firstCustomer);
  assert.ok(log.length >= 1);
  assert.equal(log[0].kind, 'signal');
  assert.ok(log[0].text.includes(firstCustomer.signal));

  const index = buildInterventionIndex();
  assert.equal(Object.keys(index).length, data.customers.length);
  assert.ok(index[firstCustomer.id].length >= 1);
});

test('note timestamps show a day for date-only seed data', () => {
  assert.equal(fmtNoteTime('2026-11-22'), '22 Kas');
  assert.equal(fmtNoteTime(''), '');
});
