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

/* The three queues a new action can target. `CATEGORY_KEYS` also carries the
   "all" filter chip, which is not a creatable category. */
export const CREATE_CATEGORIES = Object.freeze([
  { key: 'teslimat', label: 'Teslimat' },
  { key: 'odeme', label: 'Ödeme' },
  { key: 'geri-kazanim', label: 'Geri kazanım' }
]);

const CATEGORY_LABEL = Object.fromEntries(CREATE_CATEGORIES.map((item) => [item.key, item.label]));

export const categoryLabel = (key) => CATEGORY_LABEL[key] ?? '';

export const NEW_ACTION_FIELDS = Object.freeze(['customerId', 'category', 'due', 'note']);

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
export const validateOperationsNote = (value, verb = 'çözümlemek') => {
  const note = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!note) {
    return { ok: false, value: '', error: `Aksiyonu ${verb} için operasyon notu zorunlu.` };
  }
  if (note.length < NOTE_MIN) {
    return { ok: false, value: note, error: `Operasyon notu en az ${NOTE_MIN} karakter olmalı.` };
  }
  return { ok: true, value: note, error: '' };
};

export const validateResolutionNote = (value) => validateOperationsNote(value, 'çözümlemek');

/* Dates travel through the URL, the CSV and the queue as YYYY-MM-DD strings.
   Parsing in UTC keeps the day stable regardless of the reader's timezone and
   rejects impossible dates such as 2026-02-30 instead of silently rolling
   them into March. */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const parseIsoDate = (value) => {
  const match = ISO_DATE.exec(String(value ?? ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) return null;
  return date;
};

const toIsoDate = (date) => [
  date.getUTCFullYear(),
  String(date.getUTCMonth() + 1).padStart(2, '0'),
  String(date.getUTCDate()).padStart(2, '0')
].join('-');

export const addDaysIso = (iso, days = 1) => {
  const date = parseIsoDate(iso);
  if (!date) return '';
  date.setUTCDate(date.getUTCDate() + Number(days || 0));
  return toIsoDate(date);
};

/* The form opens on the next day after the demo snapshot, which is the first
   target date the seeded queue already uses. */
export const defaultActionDue = (today) => {
  const base = parseIsoDate(today) ? String(today) : toIsoDate(new Date());
  return addDaysIso(base, 1);
};

const ACTION_ID = /^AK-(\d+)$/;

/* Ids continue above the highest existing number, so creating actions in one
   session is deterministic and never collides with the seeded queue. */
export const nextActionId = (actions = []) => {
  const highest = actions.reduce((max, action) => {
    const match = ACTION_ID.exec(String(action?.id ?? ''));
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `AK-${highest + 1}`;
};

/* One validator drives the create dialog: it returns per-field Turkish
   messages, the first field to focus, and the cleaned draft. */
export const validateNewAction = (input = {}, { customerById } = {}) => {
  const errors = {};
  const customerId = String(input.customerId ?? '').trim();

  if (!customerId) {
    errors.customerId = 'Aksiyon için bir abone seçin.';
  } else if (customerById && !lookupCustomer(customerById, customerId)) {
    errors.customerId = 'Seçilen abone bulunamadı.';
  }

  if (!CREATE_CATEGORIES.some((item) => item.key === input.category)) {
    errors.category = 'Aksiyon için bir kategori seçin.';
  }

  const due = String(input.due ?? '').trim();
  if (!due) {
    errors.due = 'Hedef tarih seçin.';
  } else if (!parseIsoDate(due)) {
    errors.due = 'Geçerli bir hedef tarih girin.';
  }

  const note = validateOperationsNote(input.note, 'oluşturmak');
  if (!note.ok) errors.note = note.error;

  const ok = NEW_ACTION_FIELDS.every((field) => !errors[field]);
  return {
    ok,
    errors,
    firstInvalid: NEW_ACTION_FIELDS.find((field) => errors[field]) ?? null,
    value: ok ? { customerId, category: input.category, due, note: note.value } : null
  };
};

/* Builds the queue row for a validated draft: pending, unresolved, labelled
   from the same table as the filter chips, and numbered after the newest id. */
export const buildActionItem = (input = {}, actions = []) => {
  const result = validateNewAction(input);
  if (!result.ok) return null;
  const { customerId, category, due, note } = result.value;
  return {
    id: nextActionId(actions),
    customerId,
    category,
    categoryLabel: categoryLabel(category),
    due,
    status: 'pending',
    resolution: '',
    note
  };
};
