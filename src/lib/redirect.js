/* Helpers for the sign-in round trip.

   A signed-out visitor can land on any protected deep link, including one whose
   state lives in the query string (/aboneler?filter=risk&q=ş&drawer=KV-1042).
   The guard records `pathname + search` and the sign-in view validates it
   before navigating back, so query parameters are never dropped and a crafted
   value cannot redirect off-site. */

export const HOME_PATH = '/genel-bakis';
export const SIGN_IN_PATH = '/giris';

/* The exact same-view URL a guard should remember. Only the path and query are
   part of the contract; the hash is intentionally not carried over. */
export const requestedTarget = (location, fallback = HOME_PATH) => {
  if (!location || typeof location !== 'object') return fallback;
  const pathname = typeof location.pathname === 'string' ? location.pathname : '';
  const search = typeof location.search === 'string' ? location.search : '';
  if (!pathname.startsWith('/')) return fallback;
  return `${pathname}${search}`;
};

/* Accept only same-origin absolute paths, never the sign-in page itself.
   `//evil.example` and `/\evil.example` are protocol-relative and rejected. */
export const safeReturnTo = (value, fallback = HOME_PATH) => {
  if (typeof value !== 'string') return fallback;
  const target = value.trim();
  if (!target.startsWith('/')) return fallback;
  if (target.startsWith('//') || target.startsWith('/\\')) return fallback;
  if (target === SIGN_IN_PATH || target.startsWith(`${SIGN_IN_PATH}?`) || target.startsWith(`${SIGN_IN_PATH}#`)) {
    return fallback;
  }
  return target;
};
