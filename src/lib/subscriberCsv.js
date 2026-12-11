/* Pure helpers for the subscriber list's bulk selection and CSV export.
   The view owns React state and the browser download; everything here is data
   in, data out, so the rules can be unit tested with `node --test`. */

// Selection sets are treated as immutable: every helper returns a new Set so
// React state updates stay predictable and callers never mutate a previous
// render's value.
export const toggleSelection = (selected, id) => {
  const next = new Set(selected);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
};

export const setAllSelected = (selected, ids, checked) => {
  const next = new Set(selected);
  ids.forEach((id) => {
    if (checked) next.add(id);
    else next.delete(id);
  });
  return next;
};

// A selection only covers rows that are still in the filtered list. Keeping the
// set bounded avoids exporting hidden subscribers after a filter or search.
export const pruneSelection = (selected, ids) => {
  const visible = new Set(ids);
  const next = new Set();
  selected.forEach((id) => {
    if (visible.has(id)) next.add(id);
  });
  return next;
};

// `monthlyByPlan` maps a plan name to its monthly TRY price. Unknown plans
// still count as subscribers but contribute nothing to the monthly value.
export const selectionSummary = (customers, selected, monthlyByPlan = {}) => {
  let count = 0;
  let monthlyTotal = 0;
  customers.forEach((customer) => {
    if (!selected.has(customer.id)) return;
    count += 1;
    const price = Number(monthlyByPlan[customer.plan]);
    if (Number.isFinite(price)) monthlyTotal += price;
  });
  return { count, monthlyTotal };
};

// The monthly value of exactly the rows the list currently shows, so a
// filter or search changes the total together with the visible rows.
export const visibleMonthlyTotal = (customers, monthlyByPlan = {}) =>
  selectionSummary(customers, new Set(customers.map((customer) => customer.id)), monthlyByPlan)
    .monthlyTotal;

// RFC 4180: fields containing a comma, a double quote or a line break are
// wrapped in double quotes, and inner double quotes are doubled. Turkish
// characters are left as UTF-8; the BOM in buildSubscriberCsv lets Excel read
// them correctly.
const RFC_4180_SPECIAL = /[",\r\n]/;

export const escapeCsvField = (value) => {
  const text = value == null ? '' : String(value);
  if (!RFC_4180_SPECIAL.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
};

export const CSV_HEADER = ['Abone No', 'Abone', 'Plan', 'Risk Skoru', 'Sinyal'];

export const buildSubscriberCsv = (customers) => {
  const rows = [
    CSV_HEADER,
    ...customers.map((customer) => [
      customer.id,
      customer.name,
      customer.plan,
      customer.risk,
      customer.signal
    ])
  ];
  return `\uFEFF${rows.map((row) => row.map(escapeCsvField).join(',')).join('\r\n')}\r\n`;
};

export const subscriberCsvFileName = (date) => `kavurma-secili-aboneler-${date}.csv`;
