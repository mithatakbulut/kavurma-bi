import assert from 'node:assert/strict';
import test from 'node:test';
import data from '../src/data.js';
import {
  CAPACITY_ALERT_RATIO,
  CAPACITY_BANDS,
  GREEN_KG_PER_BOX,
  RISK_LIST_PATH,
  batchKpis,
  boxesToKg,
  capacityUtilization,
  skippedImpact,
  subscriberDrawerPath,
  summarizeBatches,
  utilizationBand
} from '../src/lib/batchCapacity.js';

const batch = (id, boxes, kg, status) => ({ id, boxes, kg, status });

test('the weekly capacity converts from boxes at 250 g per box', () => {
  assert.equal(GREEN_KG_PER_BOX, 0.25);
  assert.equal(boxesToKg(2100), 525);
  assert.equal(boxesToKg(0), 0);
  for (const value of [-1, Number.NaN, Number.POSITIVE_INFINITY, '2100', null, undefined]) {
    assert.equal(boxesToKg(value), null, `expected null for ${String(value)}`);
  }
});

test('batch totals sum boxes, kilos and per-status counts', () => {
  const totals = summarizeBatches([
    batch('A', 380, 95, 'roasted'),
    batch('B', 210, 53, 'planned'),
    batch('C', 160, 40, 'planned')
  ]);
  assert.equal(totals.count, 3);
  assert.equal(totals.boxes, 750);
  assert.equal(totals.kg, 188);
  assert.deepEqual(totals.byStatus, { planned: 2, roasting: 0, packing: 0, roasted: 1 });
});

test('batch totals ignore junk rows instead of returning NaN', () => {
  const totals = summarizeBatches([
    null,
    'not a batch',
    batch('A', 380, 95, 'roasted'),
    { id: 'B', boxes: '460', kg: Number.NaN, status: 'unknown' }
  ]);
  assert.equal(totals.count, 2);
  assert.equal(totals.boxes, 380);
  assert.equal(totals.kg, 95);
  assert.deepEqual(totals.byStatus, { planned: 0, roasting: 0, packing: 0, roasted: 1 });
  assert.deepEqual(summarizeBatches(null), {
    count: 0, boxes: 0, kg: 0, byStatus: { planned: 0, roasting: 0, packing: 0, roasted: 0 }
  });
});

test('the utilization band changes exactly at the alert and capacity boundaries', () => {
  assert.equal(utilizationBand(0), CAPACITY_BANDS.normal);
  assert.equal(utilizationBand(0.799).key, 'normal');
  assert.equal(utilizationBand(CAPACITY_ALERT_RATIO).key, 'near');
  assert.equal(utilizationBand(CAPACITY_ALERT_RATIO).label, 'Eşik Yakın');
  assert.equal(utilizationBand(0.999).key, 'near');
  assert.equal(utilizationBand(1).key, 'near', 'exactly full is still inside the plan');
  assert.equal(utilizationBand(1.001).key, 'over');
  assert.equal(utilizationBand(1.001).label, 'Kapasite Aşımı');
  assert.equal(CAPACITY_BANDS.normal.label, 'Normal');
  assert.equal(utilizationBand(Number.NaN), null);
  assert.equal(utilizationBand(-0.1), null);
});

test('a custom alert threshold moves the near band without touching the overrun', () => {
  assert.equal(utilizationBand(0.75, 0.7).key, 'near');
  assert.equal(utilizationBand(0.75, 0.9).key, 'normal');
  for (const bad of [Number.NaN, 0, -0.5, 1.5, '0.8', null]) {
    assert.equal(utilizationBand(0.85, bad).key, 'near', `expected the 80% fallback for ${String(bad)}`);
  }
});

test('utilization carries the real percentage and a clamped progress value', () => {
  const reading = capacityUtilization(
    [batch('A', 200, 100, 'roasted'), batch('B', 200, 100, 'packing')],
    { capacityKg: 250 }
  );
  assert.equal(reading.kg, 200);
  assert.equal(reading.capacityKg, 250);
  assert.equal(reading.ratio, 0.8);
  assert.equal(reading.percent, 80);
  assert.equal(reading.progress, 80);
  assert.equal(reading.thresholdPercent, 80);
  assert.equal(reading.thresholdKg, 200);
  assert.equal(reading.remainingKg, 50);
  assert.equal(reading.overKg, 0);
  assert.equal(reading.band.key, 'near');

  const overrun = capacityUtilization([batch('A', 400, 440, 'roasted')], { capacityKg: 400 });
  assert.equal(overrun.percent, 110);
  assert.equal(overrun.progress, 100, 'the progressbar value never exceeds its maximum');
  assert.equal(overrun.overKg, 40);
  assert.equal(overrun.remainingKg, 0);
  assert.equal(overrun.band.key, 'over');
});

test('an unusable capacity reads as unknown rather than dividing by zero', () => {
  for (const capacityKg of [0, -100, Number.NaN, Number.POSITIVE_INFINITY, null, undefined, '525']) {
    const reading = capacityUtilization([batch('A', 380, 95, 'roasted')], { capacityKg });
    assert.equal(reading.capacityKg, null, `expected no capacity for ${String(capacityKg)}`);
    assert.equal(reading.ratio, null);
    assert.equal(reading.percent, null);
    assert.equal(reading.progress, 0);
    assert.equal(reading.thresholdKg, null);
    assert.equal(reading.remainingKg, 0);
    assert.equal(reading.overKg, 0);
    assert.equal(reading.band, null);
    assert.equal(reading.kg, 95, 'the kilo total still renders');
  }
});

test('an empty batch list is a zero reading at the normal band', () => {
  const reading = capacityUtilization([], { capacityKg: 525 });
  assert.equal(reading.count, 0);
  assert.equal(reading.kg, 0);
  assert.equal(reading.ratio, 0);
  assert.equal(reading.percent, 0);
  assert.equal(reading.band.key, 'normal');
});

test('the bundled week reads 442 kg of 525 kg, 84%, near the 80% threshold', () => {
  const reading = capacityUtilization(data.roastBatches, { capacityKg: boxesToKg(data.roast.capacity) });
  assert.equal(reading.count, 6);
  assert.equal(reading.boxes, 1764);
  assert.equal(reading.kg, 442);
  assert.equal(reading.capacityKg, 525);
  assert.equal(reading.percent, 84);
  assert.equal(reading.thresholdPercent, 80);
  assert.equal(reading.thresholdKg, 420);
  assert.equal(reading.remainingKg, 83);
  assert.equal(reading.overKg, 0);
  assert.equal(reading.band.key, 'near');
  assert.equal(reading.band.label, 'Eşik Yakın');
  assert.equal(reading.progress, 84);
});

test('skipped impact counts the deferred coffee and the weekly share', () => {
  const impact = skippedImpact({
    skipped: 78,
    customers: [],
    batches: [batch('A', 380, 95, 'roasted'), batch('E', 210, 53, 'planned')],
    plans: data.plans,
    activeSubscribers: 1842
  });
  assert.equal(impact.skipped, 78);
  assert.equal(impact.deferredKg, 19.5);
  assert.ok(Math.abs(impact.skippedShare - 78 / 1842) < 1e-12);
  assert.deepEqual(impact.affected, []);
  assert.equal(impact.affectedCount, 0);
  assert.equal(impact.monthlyRevenueAtRisk, 0);
  assert.deepEqual(impact.openBatches, { count: 1, boxes: 210, kg: 53 });
  assert.equal(impact.riskListPath, RISK_LIST_PATH);
});

test('affected subscribers are the risky ones, sorted by risk and deep-linked', () => {
  const plans = [
    { name: 'Keşif', price: 549 },
    { name: 'Tek Menşe', price: 749 },
    { name: 'Ofis', price: 1274 }
  ];
  const customers = [
    { id: 'KV-1', name: 'Düşük', plan: 'Keşif', risk: 12, signal: 'iyi' },
    { id: 'KV-2', name: 'Eşikte', plan: 'Tek Menşe', risk: 35, signal: 'izlemede' },
    { id: 'KV-3', name: 'Kritik', plan: 'Ofis', risk: 82, signal: 'atladı' },
    { id: ' kv-2 ', name: 'Tekrar', plan: 'Keşif', risk: 40, signal: 'duplicate' },
    { id: 'KV-4', name: 'Bilinmeyen plan', plan: 'Yok', risk: 60, signal: 'x' },
    null
  ];
  const impact = skippedImpact({ skipped: 0, customers, plans, activeSubscribers: 100 });
  assert.deepEqual(impact.affected.map((customer) => customer.id), ['KV-3', 'KV-4', 'KV-2']);
  assert.deepEqual(impact.affected.map((customer) => customer.risk), [82, 60, 35]);
  assert.equal(impact.affectedCount, 3);
  assert.equal(impact.criticalCount, 2);
  assert.equal(impact.affected[2].level, 'watch');
  assert.equal(impact.affected[2].pill, 'neutral');
  assert.equal(impact.affected[2].path, '/aboneler?drawer=KV-2&filter=risk');
  assert.equal(impact.affected[1].monthlyValue, 0, 'an unknown plan contributes no revenue');
  assert.equal(impact.monthlyRevenueAtRisk, 1274 + 0 + 749);
  assert.equal(impact.skippedShare, 0);
  assert.equal(impact.deferredKg, 0);
});

test('the risk floor is configurable and unusable skips read as zero', () => {
  const customers = [
    { id: 'KV-1', name: 'A', plan: 'Keşif', risk: 20 },
    { id: 'KV-2', name: 'B', plan: 'Keşif', risk: 50 }
  ];
  const impact = skippedImpact({
    skipped: Number.NaN,
    customers,
    plans: data.plans,
    activeSubscribers: Number.NaN,
    riskFloor: 45
  });
  assert.deepEqual(impact.affected.map((customer) => customer.id), ['KV-2']);
  assert.equal(impact.skipped, 0);
  assert.equal(impact.skippedShare, null);
  assert.equal(impact.deferredKg, 0);
});

test('subscriber drawer links normalise the id and fall back to the risk list', () => {
  assert.equal(subscriberDrawerPath(' kv-1042 '), '/aboneler?drawer=KV-1042&filter=risk');
  assert.equal(subscriberDrawerPath('KV-1042'), '/aboneler?drawer=KV-1042&filter=risk');
  for (const value of ['', '   ', null, undefined, 42]) {
    assert.equal(subscriberDrawerPath(value), RISK_LIST_PATH, `expected the list path for ${String(value)}`);
  }
});

test('the bundled retention exposure matches the week shown on /partiler', () => {
  const impact = skippedImpact({
    skipped: data.roast.skipped,
    customers: data.customers,
    batches: data.roastBatches,
    plans: data.plans,
    activeSubscribers: data.snapshot.activeSubscribers
  });
  const prices = new Map(data.plans.map((plan) => [plan.name, plan.price]));
  const expectedRevenue = data.customers
    .filter((customer) => customer.risk >= 35)
    .reduce((sum, customer) => sum + (prices.get(customer.plan) ?? 0), 0);

  assert.equal(impact.skipped, 78);
  assert.equal(impact.deferredKg, 19.5);
  assert.equal(impact.affectedCount, data.atRisk.length);
  assert.equal(impact.affectedCount, 12);
  assert.equal(impact.criticalCount, 6);
  assert.equal(impact.monthlyRevenueAtRisk, expectedRevenue);
  assert.equal(impact.monthlyRevenueAtRisk, 9038);
  assert.equal(impact.affected[0].id, 'KV-1042');
  assert.equal(impact.affected[0].path, '/aboneler?drawer=KV-1042&filter=risk');
  assert.ok(impact.affected.every((customer) => customer.risk >= 35));
  assert.deepEqual(impact.affected.map((customer) => customer.risk), [...impact.affected.map((c) => c.risk)].sort((a, b) => b - a));
  assert.deepEqual(impact.openBatches, { count: 4, boxes: 924, kg: 232 });
});

test('the live KPI projection splits completed and open work from the same rows', () => {
  const kpis = batchKpis(data.roastBatches);
  assert.equal(kpis.count, 6);
  assert.equal(kpis.boxes, 1764);
  assert.equal(kpis.kg, 442);
  assert.equal(kpis.completedCount, 2);
  assert.equal(kpis.completedBoxes, 840);
  assert.equal(kpis.openCount, 4);
  assert.equal(kpis.openBoxes, 924);
  assert.equal(kpis.openKg, 232);
  assert.deepEqual(kpis.byStatus, { planned: 2, roasting: 0, packing: 2, roasted: 2 });
});

test('completing a batch immediately moves the KPIs and the open-batch summary', () => {
  const completed = data.roastBatches.map((row) => (
    row.id === 'KVR-2411-E' ? { ...row, status: 'roasted', statusLabel: 'Tamamlandı' } : row
  ));
  const kpis = batchKpis(completed);
  assert.equal(kpis.completedCount, 3);
  assert.equal(kpis.completedBoxes, 1050);
  assert.equal(kpis.openCount, 3);
  assert.equal(kpis.openBoxes, 714);
  assert.equal(kpis.openKg, 179);
  assert.equal(kpis.boxes, 1764, 'a status change never unplans the week boxes');
  assert.equal(kpis.kg, 442, 'a status change never unplans the green coffee');

  const reading = capacityUtilization(completed, { capacityKg: boxesToKg(data.roast.capacity) });
  assert.equal(reading.percent, 84);
  assert.equal(reading.band.key, 'near');

  const impact = skippedImpact({
    skipped: data.roast.skipped,
    customers: data.customers,
    batches: completed,
    plans: data.plans,
    activeSubscribers: data.snapshot.activeSubscribers
  });
  assert.deepEqual(impact.openBatches, { count: 3, boxes: 714, kg: 179 });
});

test('re-planning a completed batch reopens it everywhere', () => {
  const replanned = data.roastBatches.map((row) => (
    row.id === 'KVR-2411-A' ? { ...row, status: 'planned', statusLabel: 'Planlandı' } : row
  ));
  const kpis = batchKpis(replanned);
  assert.equal(kpis.completedCount, 1);
  assert.equal(kpis.completedBoxes, 460);
  assert.equal(kpis.openCount, 5);
  assert.equal(kpis.openBoxes, 1304);
  assert.equal(kpis.openKg, 327);
  assert.deepEqual(kpis.byStatus, { planned: 3, roasting: 0, packing: 2, roasted: 1 });
});

test('the live KPI projection ignores junk rows instead of returning NaN', () => {
  const kpis = batchKpis([
    null,
    'not a batch',
    { id: 'A', boxes: 10, kg: 2.5, status: 'roasted' },
    { id: 'B', status: 'roasting' }
  ]);
  assert.equal(kpis.count, 2);
  assert.equal(kpis.boxes, 10);
  assert.equal(kpis.kg, 2.5);
  assert.equal(kpis.completedCount, 1);
  assert.equal(kpis.completedBoxes, 10);
  assert.equal(kpis.openCount, 1);
  assert.equal(kpis.openBoxes, 0);
  assert.equal(kpis.openKg, 0);
  assert.deepEqual(kpis.byStatus, { planned: 0, roasting: 1, packing: 0, roasted: 1 });

  assert.deepEqual(batchKpis(null), {
    count: 0,
    boxes: 0,
    kg: 0,
    byStatus: { planned: 0, roasting: 0, packing: 0, roasted: 0 },
    completedCount: 0,
    completedBoxes: 0,
    openCount: 0,
    openBoxes: 0,
    openKg: 0
  });
});
