import assert from 'node:assert/strict';
import test from 'node:test';
import {
  EMAIL_ERROR,
  PASSWORD_ERROR,
  isValidEmail,
  validateSignInInput
} from '../src/lib/authValidation.js';

test('isValidEmail accepts the demo addresses and ordinary addresses', () => {
  assert.equal(isValidEmail('admin@kavurma.co'), true);
  assert.equal(isValidEmail('ops@kavurma.co'), true);
  assert.equal(isValidEmail('viewer@kavurma.co'), true);
  assert.equal(isValidEmail('  first.last+tag@sub.example.com  '), true);
});

test('isValidEmail rejects an empty, incomplete or malformed address', () => {
  for (const value of [
    '',
    '   ',
    'admin',
    'admin@',
    '@kavurma.co',
    'admin@kavurma',
    'admin kavurma.co',
    'admin@@kavurma.co',
    'admin@.co',
    'admin@kavurma..co',
    'admin@-kavurma.co',
    '.admin@kavurma.co',
    'admin.@kavurma.co'
  ]) {
    assert.equal(isValidEmail(value), false, `${JSON.stringify(value)} must be rejected`);
  }
  assert.equal(isValidEmail(null), false);
  assert.equal(isValidEmail(undefined), false);
  assert.equal(isValidEmail(`${'a'.repeat(65)}@kavurma.co`), false);
});

test('an empty or malformed email fails before the credential lookup', () => {
  for (const email of ['', '   ', 'admin', 'admin@kavurma']) {
    assert.deepEqual(validateSignInInput({ email, password: 'demo' }), {
      field: 'email',
      message: EMAIL_ERROR
    });
  }
  // The email message wins even when both fields are empty, so a blank form
  // never reads as a failed credential attempt.
  assert.deepEqual(validateSignInInput({ email: '', password: '' }), {
    field: 'email',
    message: EMAIL_ERROR
  });
});

test('a valid email still requires a password and then reaches the lookup', () => {
  assert.deepEqual(validateSignInInput({ email: 'admin@kavurma.co', password: '' }), {
    field: 'password',
    message: PASSWORD_ERROR
  });
  assert.deepEqual(validateSignInInput({ email: 'admin@kavurma.co', password: undefined }), {
    field: 'password',
    message: PASSWORD_ERROR
  });
  assert.equal(validateSignInInput({ email: 'admin@kavurma.co', password: 'demo' }), null);
  assert.deepEqual(validateSignInInput(), { field: 'email', message: EMAIL_ERROR });
  assert.deepEqual(validateSignInInput(null), { field: 'email', message: EMAIL_ERROR });
});
