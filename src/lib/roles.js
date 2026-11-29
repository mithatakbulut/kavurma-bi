/* Role capabilities shared by the React views and the Node unit tests.
   AuthContext re-exports these so the context stays the single import site
   for components that already depend on it. */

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
