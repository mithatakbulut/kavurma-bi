/* Pure helpers behind the operations action queue.

   The queue is a demo projection of src/data.js: an action carries no score of
   its own, so its priority is the linked subscriber's risk score. Everything
   here is deterministic — ties always fall back to the due date and then the
   action id — so the rendered order never depends on the input order. */

export const NOTE_MIN = 8;

export const SORT_OPTIONS = Object.freeze([
  { key: 'risk', label: 'Öncelik (Risk)' },
  { key: 'status', label: 'Durum' },
  { key: 'date', label: 'Tarih' }
]);

export const CATEGORY_KEYS = Object.freeze(['all', 'teslimat', 'odeme', 'geri-kazanim']);

export const PRIORITY_BANDS = Object.freeze([
  { key: 'kritik', label: 'Kritik', min: 75, rank: 0 },
  { key: 'yuksek', label: 'Yüksek', min: 55, rank: 1 },
  { key: 'normal', label: 'Normal', min: 0, rank: 2 }
]);

const clampRisk = (risk) => {
  const value = Number(risk);
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
};

const lookupCustomer = (customerById, id) => {
  if (!customerById) return undefined;
  if (customerById instanceof Map) return customerById.get(id);
  return customerById[id];
};

export const actionRisk = (action, customerById) => (
  clampRisk(lookupCustomer(customerById, action?.customerId)?.risk)
);

/* risk >= 75 is Kritik, 55-74 is Yüksek, everything below is Normal. */
export const priorityOf = (risk) => {
  const value = clampRisk(risk);
  return PRIORITY_BANDS.find((band) => value >= band.min) || PRIORITY_BANDS[PRIORITY_BANDS.length - 1];
};

const statusRank = (action) => (action?.status === 'resolved' ? 1 : 0);
const dueValue = (action) => String(action?.due ?? '');
const idValue = (action) => String(action?.id ?? '');
const byText = (left, right) => left.localeCompare(right);

const SORTERS = {
  // Highest risk first, then the closest target date, then the id.
  risk: (a, b, customerById) => (
    actionRisk(b, customerById) - actionRisk(a, customerById)
    || byText(dueValue(a), dueValue(b))
    || byText(idValue(a), idValue(b))
  ),
  // Pending before resolved, then by risk so the open work stays on top.
  status: (a, b, customerById) => (
    statusRank(a) - statusRank(b)
    || actionRisk(b, customerById) - actionRisk(a, customerById)
    || byText(dueValue(a), dueValue(b))
    || byText(idValue(a), idValue(b))
  ),
  // Earliest target date first, then by risk, then the id.
  date: (a, b, customerById) => (
    byText(dueValue(a), dueValue(b))
    || actionRisk(b, customerById) - actionRisk(a, customerById)
    || byText(idValue(a), idValue(b))
  )
};

export const sortActions = (actions, { sort = 'risk', customerById } = {}) => {
  const sorter = SORTERS[sort] || SORTERS.risk;
  return actions.slice().sort((a, b) => sorter(a, b, customerById));
};

/* Chip counts follow the status filter, so the badges answer "how many of
   these are still open (or resolved)" instead of repeating the page totals. */
export const categoryCounts = (actions, status = 'all') => {
  const scoped = status === 'all' ? actions : actions.filter((action) => action.status === status);
  const counts = { all: scoped.length };
  CATEGORY_KEYS.forEach((key) => {
    if (key === 'all') return;
    counts[key] = scoped.filter((action) => action.category === key).length;
  });
  return counts;
};

export const summarizeActions = (actions) => {
  const total = actions.length;
  const resolved = actions.filter((action) => action.status === 'resolved').length;
  return {
    total,
    pending: total - resolved,
    resolved,
    resolvedShare: total ? resolved / total : 0
  };
};

/* Resolving an action needs a real operations note: whitespace is collapsed
   so a note of spaces cannot pass, and short notes fail with a Turkish
   message the dialog can announce and attach to the field. */
export const validateResolutionNote = (value) => {
  const note = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!note) {
    return { ok: false, value: '', error: 'Aksiyonu çözümlemek için operasyon notu zorunlu.' };
  }
  if (note.length < NOTE_MIN) {
    return { ok: false, value: note, error: `Operasyon notu en az ${NOTE_MIN} karakter olmalı.` };
  }
  return { ok: true, value: note, error: '' };
};
