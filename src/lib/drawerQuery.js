/* URL state for the subscriber drawer on /aboneler.

   The drawer is a <dialog>, not a route, but its open/closed state lives in the
   `drawer` query parameter so a deep link such as
   /aboneler?filter=risk&q=selin&drawer=KV-1042 opens the same subscriber. All
   helpers are pure and operate on a URLSearchParams copy so callers never
   mutate the router's params in place. */
import data from '../data.js';

export const DRAWER_PARAM = 'drawer';

const customerIds = new Set(data.customers.map((customer) => customer.id));

const asParams = (search) => {
  if (search instanceof URLSearchParams) return new URLSearchParams(search);
  if (typeof search === 'string') return new URLSearchParams(search);
  return new URLSearchParams();
};

/* Subscriber IDs are stored in upper case. Accept a lower-case or padded deep
   link, but reject anything that is not a real subscriber so the caller can
   clean the URL instead of rendering a broken drawer. */
export const normalizeDrawerId = (value) => {
  if (typeof value !== 'string') return null;
  const candidate = value.trim().toUpperCase();
  return candidate && customerIds.has(candidate) ? candidate : null;
};

export const readDrawerParam = (search) => normalizeDrawerId(asParams(search).get(DRAWER_PARAM));

export const hasDrawerParam = (search) => asParams(search).has(DRAWER_PARAM);

/* Preserves every other query parameter, including filter and q. An unknown id
   removes the parameter rather than writing a value that cannot be opened. */
export const withDrawerParam = (search, id) => {
  const params = asParams(search);
  const normalized = normalizeDrawerId(id);
  if (normalized) params.set(DRAWER_PARAM, normalized);
  else params.delete(DRAWER_PARAM);
  return params;
};

export const withoutDrawerParam = (search) => {
  const params = asParams(search);
  params.delete(DRAWER_PARAM);
  return params;
};
