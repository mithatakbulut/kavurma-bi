import assert from 'node:assert/strict';
import test from 'node:test';
import { HOME_PATH, requestedTarget, safeReturnTo } from '../src/lib/redirect.js';

test('a protected deep link keeps pathname and the full query string', () => {
  const location = {
    pathname: '/aboneler',
    search: '?filter=risk&q=%C5%9F&drawer=KV-1042',
    hash: '#abonelik'
  };
  assert.equal(requestedTarget(location), '/aboneler?filter=risk&q=%C5%9F&drawer=KV-1042');
});

test('requestedTarget tolerates a missing query string and bad input', () => {
  assert.equal(requestedTarget({ pathname: '/partiler', search: '' }), '/partiler');
  assert.equal(requestedTarget({ pathname: '/partiler' }), '/partiler');
  assert.equal(requestedTarget({ pathname: 'partiler' }), HOME_PATH);
  assert.equal(requestedTarget({ search: '?q=x' }), HOME_PATH);
  assert.equal(requestedTarget(null), HOME_PATH);
  assert.equal(requestedTarget(undefined), HOME_PATH);
  assert.equal(requestedTarget({ pathname: '/aboneler' }, '/giris'), '/aboneler');
});

test('safeReturnTo restores the exact protected URL after sign-in', () => {
  const from = '/aboneler?filter=risk&q=%C5%9F&drawer=KV-1042';
  assert.equal(safeReturnTo(from), from);
  assert.equal(safeReturnTo('/partiler?status=packing'), '/partiler?status=packing');
  assert.equal(safeReturnTo('  /aksiyonlar?sort=risk  '), '/aksiyonlar?sort=risk');
});

test('safeReturnTo rejects the sign-in page, off-site and protocol-relative targets', () => {
  assert.equal(safeReturnTo('/giris'), HOME_PATH);
  assert.equal(safeReturnTo('/giris?next=/aboneler'), HOME_PATH);
  assert.equal(safeReturnTo('/giris#form'), HOME_PATH);
  assert.equal(safeReturnTo('//evil.example/aboneler'), HOME_PATH);
  assert.equal(safeReturnTo('/\\evil.example/aboneler'), HOME_PATH);
  assert.equal(safeReturnTo('https://evil.example/aboneler'), HOME_PATH);
  assert.equal(safeReturnTo('aboneler?filter=risk'), HOME_PATH);
  assert.equal(safeReturnTo(''), HOME_PATH);
  assert.equal(safeReturnTo(null), HOME_PATH);
  assert.equal(safeReturnTo(undefined), HOME_PATH);
  assert.equal(safeReturnTo('/giris', '/partiler'), '/partiler');
});
