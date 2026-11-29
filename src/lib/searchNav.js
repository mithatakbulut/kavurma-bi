/* Pure helpers behind the global subscriber search combobox.

   The component owns focus, ARIA state and rendering; the matching, the
   keyboard index math and the deep-link target live here so they can be tested
   without React. `fold` gives Turkish-aware case and diacritic folding, so
   "odeme", "Ödeme" and "ÖDEME" behave the same. */
import data from '../data.js';
import { RISK_FLOOR, fold } from './format.js';

export const MAX_QUERY = 80;

export const normalizeQuery = (value) => String(value ?? '').slice(0, MAX_QUERY);

/* The demo copy writes "Kartı iki kez reddedildi" or "Fatura onayı bekliyor",
   so a plain substring search for "ödeme" would miss every payment problem.
   Folded aliases keep the quick filters honest without changing the displayed
   signal text. Patterns run against already-folded text (ASCII only). */
const SIGNAL_ALIASES = Object.freeze([
  { test: /kart|fatura|odeme|tahsilat/, terms: ['odeme', 'kart', 'fatura', 'tahsilat'] },
  { test: /teslimat|kargo|adres|iade/, terms: ['teslimat', 'kargo', 'adres', 'iade'] }
]);

const aliasTerms = (signal) => {
  const text = fold(signal);
  return SIGNAL_ALIASES
    .filter((alias) => alias.test.test(text))
    .flatMap((alias) => alias.terms);
};

export const searchableText = (customer) => fold([
  customer.name,
  customer.id,
  customer.plan,
  customer.signal,
  ...aliasTerms(customer.signal)
].join(' '));

export const matchesQuery = (customer, value) => {
  const needle = fold(value ?? '').trim();
  if (!needle) return true;
  return searchableText(customer).includes(needle);
};

export const matchesFor = (value) => {
  const needle = fold(value ?? '').trim();
  if (!needle) return [];
  return data.customers
    .filter((customer) => searchableText(customer).includes(needle))
    .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
};

/* Wrap the active option index for ArrowDown / ArrowUp. A non-positive length
   means "nothing to select" and returns 0 so callers can render without a
   guard; out-of-range input is folded back into range. */
export const nextActiveIndex = (current, length, step = 1) => {
  const size = Number.isInteger(length) && length > 0 ? length : 0;
  if (!size) return 0;
  const move = Number.isInteger(step) ? step : 1;
  const start = Number.isInteger(current) ? current % size : 0;
  return (((start + move) % size) + size) % size;
};

const countFor = (quick) => (
  quick.filter === 'risk'
    ? data.customers.filter((customer) => customer.risk >= RISK_FLOOR).length
    : matchesFor(quick.query).length
);

/* Shown in the empty/focused dropdown. A `filter` chip navigates straight to a
   filtered list; a `query` chip fills the field so the user can keep browsing
   the matches and the live count. */
export const QUICK_FILTERS = Object.freeze([
  { id: 'risk', label: 'Riskli aboneler', hint: 'Risk skoru 35 ve üzeri', filter: 'risk' },
  { id: 'payment', label: 'Ödeme gecikmesi', hint: 'Kart ve fatura sinyalleri', query: 'ödeme' },
  { id: 'delivery', label: 'Teslimat', hint: 'Kargo, adres ve iade izleri', query: 'teslimat' }
].map((quick) => Object.freeze({ ...quick, count: countFor(quick) })));

/* Canonical deep link into the subscriber list. Parameter order is fixed so
   tests and manifest examples agree: filter, q, drawer. */
export const subscriberSearchTarget = ({ filter, q, drawer } = {}) => {
  const params = new URLSearchParams();
  if (filter) params.set('filter', filter);
  const clean = normalizeQuery(q).trim();
  if (clean) params.set('q', clean);
  if (drawer) params.set('drawer', drawer);
  return { pathname: '/aboneler', search: params.toString() };
};
