/* Batch status lifecycle for /partiler.

   The view asks these helpers for the next state, its operator label and the
   role gate; it never carries a second transition table in JSX. The seeded week
   also contains `packing` rows, so a packed batch completes directly instead of
   being treated as still planned. */
import { canActRole } from './roles.js';

// A roaster note has to stay readable inside one table cell, so it is capped
// rather than truncated silently: the editor counts up to the limit.
export const BATCH_NOTE_MAX = 140;

export const BATCH_STATUS_LABELS = {
  planned: 'Planlandı',
  roasting: 'Kavruluyor',
  packing: 'Paketlemede',
  roasted: 'Tamamlandı'
};

// Lifecycle order used by the table's status filter.
export const BATCH_STATUS_ORDER = ['planned', 'roasting', 'packing', 'roasted'];

/* One action per state, named from the operator's point of view: start the
   roast, finish it, or put a finished batch back on the plan. */
export const BATCH_TRANSITIONS = {
  planned: { next: 'roasting', action: 'Kavurmayı Başlat' },
  roasting: { next: 'roasted', action: 'Tamamla' },
  packing: { next: 'roasted', action: 'Tamamla' },
  roasted: { next: 'planned', action: 'Yeniden Planla' }
};

export const batchTransition = (status) => BATCH_TRANSITIONS[status] ?? null;

// Unknown or missing states have no transition, so a caller can render no
// button instead of guessing a target state.
export const nextBatchStatus = (status) => batchTransition(status)?.next ?? null;

export const batchStatusLabel = (status) => BATCH_STATUS_LABELS[status] ?? status;

/* Status changes and inline notes mutate this week's plan, so they are
   actor-only: the viewer role keeps the read-only table with no controls. */
export const canTransitionBatch = (role, status) => (
  canActRole(role) && Boolean(batchTransition(status))
);
