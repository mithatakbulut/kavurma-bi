import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../src/data.js';
import {
  BATCH_NOTE_MAX,
  BATCH_STATUS_LABELS,
  BATCH_STATUS_ORDER,
  BATCH_TRANSITIONS,
  batchStatusLabel,
  batchTransition,
  canTransitionBatch,
  nextBatchStatus
} from '../src/lib/batchStatus.js';
import { canActRole, canManageBatches } from '../src/lib/roles.js';

test('the batch lifecycle walks planned to roasting to roasted and back', () => {
  assert.equal(nextBatchStatus('planned'), 'roasting');
  assert.equal(nextBatchStatus('roasting'), 'roasted');
  assert.equal(nextBatchStatus('roasted'), 'planned');
  // The seeded week already has packing rows: a packed batch completes directly
  // instead of being treated as still planned.
  assert.equal(nextBatchStatus('packing'), 'roasted');
});

test('each transition carries the operator-facing action the view renders', () => {
  assert.deepEqual(BATCH_TRANSITIONS.planned, { next: 'roasting', action: 'Kavurmayı Başlat' });
  assert.deepEqual(BATCH_TRANSITIONS.roasting, { next: 'roasted', action: 'Tamamla' });
  assert.deepEqual(BATCH_TRANSITIONS.packing, { next: 'roasted', action: 'Tamamla' });
  assert.deepEqual(BATCH_TRANSITIONS.roasted, { next: 'planned', action: 'Yeniden Planla' });
  assert.equal(batchTransition('planned').action, 'Kavurmayı Başlat');
});

test('the status labels match the toast copy shown on /partiler', () => {
  assert.equal(batchStatusLabel('planned'), 'Planlandı');
  assert.equal(batchStatusLabel('roasting'), 'Kavruluyor');
  assert.equal(batchStatusLabel('packing'), 'Paketlemede');
  assert.equal(batchStatusLabel('roasted'), 'Tamamlandı');
  assert.equal(BATCH_STATUS_LABELS.roasted, 'Tamamlandı');
  assert.deepEqual(BATCH_STATUS_ORDER, ['planned', 'roasting', 'packing', 'roasted']);
  assert.equal(batchStatusLabel('unknown'), 'unknown');
});

test('unknown or missing states have no next step', () => {
  for (const status of ['unknown', '', null, undefined, 42, {}]) {
    assert.equal(nextBatchStatus(status), null, `expected no next status for ${String(status)}`);
    assert.equal(batchTransition(status), null, `expected no transition for ${String(status)}`);
  }
});

test('only admin and operations may transition a batch', () => {
  for (const role of ['admin', 'operations']) {
    for (const status of BATCH_STATUS_ORDER) {
      assert.equal(canTransitionBatch(role, status), true, `${role} may transition ${status}`);
    }
  }
  for (const status of BATCH_STATUS_ORDER) {
    assert.equal(canTransitionBatch('viewer', status), false, `viewer must not transition ${status}`);
  }
  assert.equal(canTransitionBatch(undefined, 'planned'), false);
  assert.equal(canTransitionBatch('system', 'planned'), false);
  assert.equal(canTransitionBatch('admin', 'unknown'), false);
  assert.equal(canManageBatches('admin'), true);
  assert.equal(canManageBatches('operations'), true);
  assert.equal(canManageBatches('viewer'), false);
  assert.equal(canManageBatches(undefined), false);
  assert.equal(canActRole('operations'), true);
});

test('the roaster note is capped at 140 characters', () => {
  assert.equal(BATCH_NOTE_MAX, 140);
});

test('every seeded batch can be advanced from the table', () => {
  for (const row of data.roastBatches) {
    assert.ok(nextBatchStatus(row.status), `${row.id} has no next status`);
    assert.equal(typeof batchTransition(row.status).action, 'string');
  }
});
