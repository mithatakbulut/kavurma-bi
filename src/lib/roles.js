/* Role capabilities shared by the React views and the Node unit tests.
   AuthContext re-exports these so the context stays the single import site
   for components that already depend on it. */

import { HOME_PATH } from './redirect.js';

export const ROLE_VIEWS = {
  admin: ['overview', 'subscribers', 'actions', 'batches'],
  operations: ['overview', 'subscribers', 'actions', 'batches'],
  viewer: ['overview', 'subscribers', 'batches']
};

export const ACTOR_ROLES = ['admin', 'operations'];

export const ROLE_LABELS = {
  admin: 'Yönetici',
  operations: 'Operasyon',
  viewer: 'İzleyici',
  system: 'Sistem'
};

/* The demo switcher presents the three human roles in this order. `system`
   stays a lifecycle label for intervention notes, not a switchable role. */
export const ROLE_ORDER = ['admin', 'operations', 'viewer'];

export const PERMISSION_SHORT = {
  full: 'Tam',
  read: 'Okuma',
  none: 'Yok'
};

export const PERMISSION_LABELS = {
  full: 'Tam erişim',
  read: 'Salt okunur',
  none: 'Yetki yok'
};

/* One matrix drives both the sign-in comparison table and the tests, so the
   disclosure can never drift from what the guards actually allow. */
export const ROLE_PERMISSIONS = [
  {
    key: 'overview-batches',
    label: 'Genel bakış & Partiler',
    levels: { admin: 'full', operations: 'full', viewer: 'read' }
  },
  {
    key: 'selection-csv',
    label: 'Abone seçimi & CSV',
    levels: { admin: 'full', operations: 'full', viewer: 'none' }
  },
  {
    key: 'actions',
    label: 'Aksiyon kuyruğu',
    levels: { admin: 'full', operations: 'full', viewer: 'none' }
  },
  {
    key: 'batch-notes',
    label: 'Parti durumu & not',
    levels: { admin: 'full', operations: 'full', viewer: 'none' }
  }
];

/* A role switch keeps the demo identity (email and name) and adopts the
   selected role's label as the visible title. Unknown or system roles are
   rejected so the session record stays one of the three switchable roles. */
export const buildRoleSwitchRecord = (session, role) => {
  if (!session || typeof session !== 'object') return null;
  if (!ROLE_ORDER.includes(role)) return null;
  return { ...session, role, title: ROLE_LABELS[role] };
};

/* Switching to the viewer role removes access to /aksiyonlar. The layout
   navigates to the overview and the guard suppresses its unauthorized-view
   toast for the role change, leaving the role confirmation as the message. */
export const roleSwitchTarget = (role, pathname) => {
  if (role !== 'viewer' || typeof pathname !== 'string') return null;
  const path = pathname.replace(/\/+$/, '') || '/';
  return path === '/aksiyonlar' || path.startsWith('/aksiyonlar/') ? HOME_PATH : null;
};

export const canActRole = (role) => ACTOR_ROLES.includes(role);

// Only admin and operations may append to a subscriber's intervention log.
// The viewer role gets the read-only log and no note form.
export const canAddInterventionNote = (role) => canActRole(role);

// Row selection and the bulk subscriber export are actor-only affordances:
// the viewer role keeps the read-only list, with no checkboxes and no bulk bar.
export const canBulkSelect = (role) => canActRole(role);

// Batch status transitions and inline roast notes change the week's plan, so
// the viewer role gets the read-only table with neither control rendered.
export const canManageBatches = (role) => canActRole(role);
