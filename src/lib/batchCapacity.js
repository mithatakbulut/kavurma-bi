/* Weekly roast-capacity maths for /partiler.

   The capacity panel and the skipped-subscriber impact panel both read from
   here, so the status badge, the progress bar, the headroom figure and the
   retention list cannot disagree with the batch rows. Every helper is pure and
   defensive: a malformed row or a missing capacity yields a null reading
   instead of NaN, and the view renders a dash. */
import { RISK_FLOOR, riskLevel } from './format.js';

// A subscription box carries 250 g of green coffee, so the weekly box capacity
// in data.js converts to a kilo budget without a second hand-typed total.
export const GREEN_KG_PER_BOX = 0.25;

// The roastery alerts at 80% of the weekly capacity: the last fifth is the
// buffer for re-roasts, defects and late additions.
export const CAPACITY_ALERT_RATIO = 0.8;

// At exactly the weekly capacity the week is still inside its plan; only above
// it the roastery has to defer work, so the overrun band starts above 100%.
export const CAPACITY_OVER_RATIO = 1;

export const RISK_LIST_PATH = '/aboneler?filter=risk';

const isCount = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const isRatio = (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const round1 = (value) => Math.round(value * 10) / 10;

// The alert threshold is a ratio in (0, 1]; anything else falls back to the
// documented 80% so a bad argument cannot silently disable the warning.
const alertThreshold = (alertRatio) => (
  isRatio(alertRatio) && alertRatio > 0 && alertRatio <= CAPACITY_OVER_RATIO
    ? alertRatio
    : CAPACITY_ALERT_RATIO
);

export const boxesToKg = (boxes) => (isCount(boxes) ? boxes * GREEN_KG_PER_BOX : null);

// Totals for every figure the page shows: batch count, boxes, green kilos and
// a per-status count. Rows that are not objects, or carry unusable numbers,
// are skipped instead of poisoning the sums with NaN.
export function summarizeBatches(batches) {
  const list = Array.isArray(batches) ? batches : [];
  const byStatus = { planned: 0, roasting: 0, packing: 0, roasted: 0 };
  let count = 0;
  let boxes = 0;
  let kg = 0;
  for (const row of list) {
    if (!row || typeof row !== 'object') continue;
    count += 1;
    if (isCount(row.boxes)) boxes += row.boxes;
    if (isCount(row.kg)) kg += row.kg;
    if (isCount(byStatus[row.status])) byStatus[row.status] += 1;
  }
  return { count, boxes, kg, byStatus };
}

/* The live KPI strip for /partiler. Every figure the page prints above the
   table comes from the same in-memory rows the operator mutates, so completing
   a batch moves "Tamamlanan parti" and the open-batch summary in one render
   instead of leaving the module-scope snapshot behind. */
export function batchKpis(batches) {
  const rows = (Array.isArray(batches) ? batches : []).filter((row) => row && typeof row === 'object');
  const totals = summarizeBatches(rows);
  const completed = summarizeBatches(rows.filter((row) => row.status === 'roasted'));
  const open = summarizeBatches(rows.filter((row) => row.status !== 'roasted'));
  return {
    count: totals.count,
    boxes: totals.boxes,
    kg: totals.kg,
    byStatus: totals.byStatus,
    completedCount: completed.count,
    completedBoxes: completed.boxes,
    openCount: open.count,
    openBoxes: open.boxes,
    openKg: round1(open.kg)
  };
}

export const CAPACITY_BANDS = {
  normal: { key: 'normal', label: 'Normal', tone: 'positive' },
  near: { key: 'near', label: 'Eşik Yakın', tone: 'warning' },
  over: { key: 'over', label: 'Kapasite Aşımı', tone: 'negative' }
};

export function utilizationBand(ratio, alertRatio = CAPACITY_ALERT_RATIO) {
  if (!isRatio(ratio)) return null;
  if (ratio > CAPACITY_OVER_RATIO) return CAPACITY_BANDS.over;
  if (ratio >= alertThreshold(alertRatio)) return CAPACITY_BANDS.near;
  return CAPACITY_BANDS.normal;
}

// One reading for the whole capacity panel. `progress` is the clamped 0-100
// value a progressbar may carry; `ratio` and `percent` keep the real figure so
// an overrun still reads as 112%, not a flat 100%. `band` is null only when no
// usable weekly capacity was supplied.
export function capacityUtilization(batches, { capacityKg, alertRatio = CAPACITY_ALERT_RATIO } = {}) {
  const totals = summarizeBatches(batches);
  const capacity = isCount(capacityKg) && capacityKg > 0 ? capacityKg : null;
  const threshold = alertThreshold(alertRatio);
  const ratio = capacity === null ? null : totals.kg / capacity;
  const percent = ratio === null ? null : Math.round(ratio * 100);
  return {
    ...totals,
    capacityKg: capacity,
    ratio,
    percent,
    progress: percent === null ? 0 : Math.min(100, Math.max(0, percent)),
    thresholdPercent: Math.round(threshold * 100),
    thresholdKg: capacity === null ? null : round1(capacity * threshold),
    remainingKg: capacity === null ? 0 : round1(Math.max(0, capacity - totals.kg)),
    overKg: capacity === null ? 0 : round1(Math.max(0, totals.kg - capacity)),
    band: utilizationBand(ratio, threshold)
  };
}

// Deep link into the subscriber list with that subscriber's drawer already
// open and the risky filter applied. An unusable id falls back to the list so
// a link is never written that cannot resolve.
export const subscriberDrawerPath = (id) => (
  typeof id === 'string' && id.trim()
    ? `/aboneler?drawer=${encodeURIComponent(id.trim().toUpperCase())}&filter=risk`
    : RISK_LIST_PATH
);

const planPrices = (plans) => {
  const prices = new Map();
  for (const plan of Array.isArray(plans) ? plans : []) {
    if (!plan || typeof plan.name !== 'string' || !isCount(plan.price)) continue;
    prices.set(plan.name, plan.price);
  }
  return prices;
};

/* The retention exposure of a week that turned subscribers away: how many were
   skipped, how much green coffee that deferred, and which at-risk subscribers
   an operator should open first. The affected rows are the bundled subscribers
   at or above the risk floor, sorted by risk and then by id so the order never
   depends on the input order. `openBatches` is the work still to be roasted
   (packing and planned), which is the capacity this impact would compete for. */
export function skippedImpact({
  skipped,
  customers,
  batches = [],
  plans = [],
  activeSubscribers,
  riskFloor = RISK_FLOOR
} = {}) {
  const skippedCount = isCount(skipped) ? skipped : 0;
  const active = isCount(activeSubscribers) && activeSubscribers > 0 ? activeSubscribers : null;
  const floor = Number.isFinite(riskFloor) ? riskFloor : RISK_FLOOR;
  const prices = planPrices(plans);
  const affected = [];
  const seen = new Set();

  for (const customer of Array.isArray(customers) ? customers : []) {
    if (!customer || typeof customer !== 'object') continue;
    if (typeof customer.id !== 'string' || !customer.id.trim()) continue;
    if (!Number.isFinite(customer.risk) || customer.risk < floor) continue;
    const id = customer.id.trim().toUpperCase();
    if (seen.has(id)) continue;
    seen.add(id);
    const band = riskLevel(customer.risk);
    affected.push({
      id,
      name: typeof customer.name === 'string' && customer.name ? customer.name : id,
      plan: typeof customer.plan === 'string' ? customer.plan : '',
      risk: customer.risk,
      signal: typeof customer.signal === 'string' ? customer.signal : '',
      level: band.level,
      levelLabel: band.label,
      pill: band.pill,
      monthlyValue: prices.get(customer.plan) ?? 0,
      path: subscriberDrawerPath(id)
    });
  }

  affected.sort((a, b) => (b.risk - a.risk) || a.id.localeCompare(b.id));

  const openBatches = summarizeBatches(
    (Array.isArray(batches) ? batches : []).filter((row) => row && typeof row === 'object' && row.status !== 'roasted')
  );

  return {
    skipped: skippedCount,
    deferredKg: round1(skippedCount * GREEN_KG_PER_BOX),
    skippedShare: active === null ? null : skippedCount / active,
    affected,
    affectedCount: affected.length,
    criticalCount: affected.filter((customer) => customer.level === 'high').length,
    monthlyRevenueAtRisk: affected.reduce((sum, customer) => sum + customer.monthlyValue, 0),
    openBatches: { count: openBatches.count, boxes: openBatches.boxes, kg: round1(openBatches.kg) },
    riskListPath: RISK_LIST_PATH
  };
}
