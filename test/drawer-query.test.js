import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DRAWER_PARAM,
  hasDrawerParam,
  normalizeDrawerId,
  readDrawerParam,
  withDrawerParam,
  withoutDrawerParam
} from '../src/lib/drawerQuery.js';
import data from '../src/data.js';

test('drawer ids are normalized to the stored subscriber id', () => {
  const known = data.customers[0].id;
  assert.equal(normalizeDrawerId(known), known);
  assert.equal(normalizeDrawerId(` ${known.toLowerCase()} `), known);
  assert.equal(normalizeDrawerId(''), null);
  assert.equal(normalizeDrawerId('   '), null);
  assert.equal(normalizeDrawerId(null), null);
  assert.equal(normalizeDrawerId(undefined), null);
});

test('unknown drawer ids are rejected instead of crashing the drawer', () => {
  assert.equal(normalizeDrawerId('KV-0000'), null);
  assert.equal(normalizeDrawerId('../etc/passwd'), null);
  assert.equal(readDrawerParam('?drawer=KV-0000'), null);
});

test('opening a drawer preserves filter and q and sets the drawer parameter', () => {
  const known = data.customers[0].id;
  const params = withDrawerParam('?filter=risk&q=selin', known);
  assert.equal(params.get(DRAWER_PARAM), known);
  assert.equal(params.get('filter'), 'risk');
  assert.equal(params.get('q'), 'selin');
  assert.equal(hasDrawerParam(params), true);
});

test('a deep link reads the drawer id with other parameters intact', () => {
  const known = data.customers[0].id;
  const search = `?filter=healthy&q=${encodeURIComponent('mert kaya')}&drawer=${known.toLowerCase()}`;
  assert.equal(readDrawerParam(search), known);
  assert.equal(readDrawerParam('?drawer=KV-0000&filter=risk'), null);
});

test('closing a drawer removes only the drawer parameter', () => {
  const known = data.customers[0].id;
  const open = withDrawerParam('?filter=risk&q=selin', known);
  const closed = withoutDrawerParam(open);
  assert.equal(closed.get(DRAWER_PARAM), null);
  assert.equal(closed.get('filter'), 'risk');
  assert.equal(closed.get('q'), 'selin');
});

test('helpers never mutate the URLSearchParams they receive', () => {
  const source = new URLSearchParams('filter=risk&drawer=KV-1042');
  withDrawerParam(source, 'KV-1087');
  withoutDrawerParam(source);
  assert.equal(source.get(DRAWER_PARAM), 'KV-1042');
});
