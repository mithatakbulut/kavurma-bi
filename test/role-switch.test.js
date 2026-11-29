import assert from 'node:assert/strict';
import test from 'node:test';
import { HOME_PATH } from '../src/lib/redirect.js';
import {
  PERMISSION_LABELS,
  PERMISSION_SHORT,
  ROLE_LABELS,
  ROLE_ORDER,
  ROLE_PERMISSIONS,
  ROLE_VIEWS,
  buildRoleSwitchRecord,
  canActRole,
  roleSwitchTarget
} from '../src/lib/roles.js';

test('the comparison matrix names the three roles and four permissions', () => {
  assert.deepEqual(ROLE_ORDER, ['admin', 'operations', 'viewer']);
  assert.deepEqual(ROLE_ORDER.map((role) => ROLE_LABELS[role]), ['Yönetici', 'Operasyon', 'İzleyici']);
  assert.deepEqual(ROLE_PERMISSIONS.map((row) => row.label), [
    'Genel bakış & Partiler',
    'Abone seçimi & CSV',
    'Aksiyon kuyruğu',
    'Parti durumu & not'
  ]);

  for (const row of ROLE_PERMISSIONS) {
    assert.deepEqual(Object.keys(row.levels).sort(), [...ROLE_ORDER].sort());
    for (const role of ROLE_ORDER) {
      assert.ok(PERMISSION_SHORT[row.levels[role]], `${row.key}/${role} needs a short label`);
      assert.ok(PERMISSION_LABELS[row.levels[role]], `${row.key}/${role} needs an accessible label`);
    }
  }
});

test('every matrix level agrees with the route and action guards', () => {
  const row = (key) => ROLE_PERMISSIONS.find((item) => item.key === key);

  for (const role of ROLE_ORDER) {
    const readOnly = row('overview-batches').levels[role];
    assert.equal(readOnly === 'none', !ROLE_VIEWS[role].includes('overview'));
    assert.equal(readOnly === 'none', !ROLE_VIEWS[role].includes('batches'));

    const actorLevel = canActRole(role) ? 'full' : 'none';
    assert.equal(row('selection-csv').levels[role], actorLevel);
    assert.equal(row('actions').levels[role], actorLevel);
    assert.equal(row('batch-notes').levels[role], actorLevel);
  }
});

test('a role switch keeps the identity and adopts the role label', () => {
  const session = {
    email: 'ops@kavurma.co',
    role: 'operations',
    name: 'Deniz Acar',
    title: 'Operasyon'
  };
  const next = buildRoleSwitchRecord(session, 'viewer');

  assert.deepEqual(next, {
    email: 'ops@kavurma.co',
    role: 'viewer',
    name: 'Deniz Acar',
    title: 'İzleyici'
  });
  assert.equal(session.role, 'operations', 'the current session must not be mutated');
  assert.equal(buildRoleSwitchRecord(session, 'admin').title, 'Yönetici');
  assert.equal(buildRoleSwitchRecord(session, 'operations').title, 'Operasyon');
});

test('a role switch rejects unknown, system and missing sessions', () => {
  const session = { email: 'admin@kavurma.co', role: 'admin', name: 'Elif Demir', title: 'Yönetici' };
  assert.equal(buildRoleSwitchRecord(session, 'system'), null);
  assert.equal(buildRoleSwitchRecord(session, 'owner'), null);
  assert.equal(buildRoleSwitchRecord(session, ''), null);
  assert.equal(buildRoleSwitchRecord(null, 'viewer'), null);
  assert.equal(buildRoleSwitchRecord(undefined, 'viewer'), null);
});

test('switching to viewer leaves the action queue for the overview', () => {
  assert.equal(roleSwitchTarget('viewer', '/aksiyonlar'), HOME_PATH);
  assert.equal(roleSwitchTarget('viewer', '/aksiyonlar/'), HOME_PATH);
  assert.equal(roleSwitchTarget('viewer', '/aksiyonlar/AK-1042'), HOME_PATH);
  assert.equal(roleSwitchTarget('viewer', '/aboneler'), null);
  assert.equal(roleSwitchTarget('viewer', '/genel-bakis'), null);
  assert.equal(roleSwitchTarget('admin', '/aksiyonlar'), null);
  assert.equal(roleSwitchTarget('operations', '/aksiyonlar'), null);
  assert.equal(roleSwitchTarget('viewer', null), null);
  assert.equal(roleSwitchTarget('viewer', undefined), null);
});
