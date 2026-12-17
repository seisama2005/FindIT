import test from 'node:test';
import assert from 'node:assert/strict';
import { validateClaim, validateItem } from '../server/services/validation.js';
import { getPasswordResetEmailConfig } from '../server/services/passwordResetEmail.js';
import { escapeHTML, formatCurrency, formatDate } from '../src/js/logic/itemLogic.js';
import {
  validateCredentials,
  validateForgotPassword,
  validatePasswordReset,
  validateProfile,
  validateReport
} from '../src/js/logic/validation.js';

test('report validation accepts complete lost and found records', () => {
  const report = {
    name: 'Umbrella',
    category: 'Personal Belongings',
    description: 'Compact black umbrella.',
    date: '2026-12-10',
    location: 'Main Library',
    type: 'lost'
  };
  assert.deepEqual(validateItem(report, { today: '2026-12-10' }), {
    ...report,
    date: '2026-12-10T00:00:00.000Z',
    imageUrl: '',
    estimatedValue: null,
    verificationDetails: ''
  });
  assert.equal(validateReport(report, '2026-12-10'), true);
});

test('report titles are optional and default to the first description line', () => {
  const report = {
    category: 'Personal Belongings',
    description: 'Brown wallet with a snap button.\nFound near the library.',
    date: '2026-12-10',
    location: 'Main Library',
    type: 'found'
  };
  assert.equal(validateReport(report, '2026-12-10'), true);
  assert.equal(validateItem(report, { today: '2026-12-10' }).name, 'Brown wallet with a snap button.');
});

test('profile names accept a single character without the old minimum-length error', () => {
  assert.equal(validateProfile({ name: 'A' }), true);
  assert.throws(() => validateProfile({ name: '' }), (error) => Boolean(error.errors.name));
  assert.throws(() => validateProfile({ name: 'A'.repeat(101) }), (error) => Boolean(error.errors.name));
});

test('server validation rejects missing fields and unsupported categories', () => {
  assert.throws(() => validateItem(undefined), (error) => error.statusCode === 400);
  assert.throws(() => validateItem({ name: 'Wallet' }), /category is required/);
  assert.throws(() => validateItem({
    name: 'Wallet',
    category: 'Not a category',
    description: 'Brown wallet',
    date: '2026-12-10',
    location: 'Library',
    type: 'lost'
  }), /valid item category/);
  assert.throws(() => validateItem({
    name: 'Wallet',
    category: 'Personal Belongings',
    description: 'Brown wallet',
    date: '2026-12-10',
    location: 'Library',
    type: 'lost',
    estimatedValue: -1
  }), /non-negative number/);
});

test('report dates require valid YYYY-MM-DD calendar dates no later than today', () => {
  const report = {
    name: 'Wallet',
    category: 'Personal Belongings',
    description: 'Brown wallet.',
    date: '2026-02-31',
    location: 'Library',
    type: 'lost'
  };
  assert.throws(() => validateItem(report, { today: '2026-12-10' }), /YYYY-MM-DD/);
  assert.throws(() => validateItem({ ...report, date: '2026-12-11' }, { today: '2026-12-10' }), /future/);
  assert.throws(() => validateReport(report, '2026-12-10'), (error) => Boolean(error.errors.date));
  assert.throws(() => validateReport({ ...report, date: '2026-12-11' }, '2026-12-10'), (error) => Boolean(error.errors.date));
  assert.throws(() => validateItem({ ...report, date: '12/10/2026' }, { today: '2026-12-10' }), /YYYY-MM-DD/);
});

test('found reports retain private verification details and enforce their size limit', () => {
  const foundReport = {
    name: 'Headphones',
    category: 'Electronics',
    description: 'Blue over-ear headphones.',
    date: '2026-12-10',
    location: 'Library',
    type: 'found',
    verificationDetails: 'Small scratch inside right ear cup.'
  };
  assert.equal(validateItem(foundReport, { today: '2026-12-10' }).verificationDetails, foundReport.verificationDetails);
  assert.throws(() => validateItem({
    ...foundReport,
    verificationDetails: 'x'.repeat(1001)
  }, { today: '2026-12-10' }), /1000 characters/);
  assert.throws(() => validateReport({
    ...foundReport,
    verificationDetails: 'x'.repeat(1001)
  }, '2026-12-10'), (error) => Boolean(error.errors.verificationDetails));
});

test('claim validation requires a meaningful ownership explanation', () => {
  assert.throws(() => validateClaim(undefined), (error) => error.statusCode === 400);
  assert.throws(() => validateClaim({ explanation: 'mine' }), /at least 10 characters/);
  assert.deepEqual(validateClaim({ explanation: 'I can identify the unique sticker.' }), {
    explanation: 'I can identify the unique sticker.',
    details: '',
    imageUrl: ''
  });
});

test('client credential validation checks email and password length', () => {
  assert.throws(() => validateCredentials({ email: 'not-an-email', password: 'short' }), (error) => {
    assert.equal(error.errors.email, 'Enter a valid email address.');
    assert.equal(error.errors.password, 'Use at least 8 characters.');
    return true;
  });
  assert.throws(() => validateCredentials({
    name: 'Kai',
    email: 'kai@example.edu',
    password: 'secure-password',
    confirmPassword: 'a-different-password'
  }, true), (error) => Boolean(error.errors.confirmPassword));
  assert.throws(() => validateCredentials({
    name: 'Kai',
    email: 'kai@example.edu',
    password: 'secure-password'
  }, true), (error) => Boolean(error.errors.confirmPassword));
  assert.throws(() => validateCredentials({
    name: 'Kai',
    email: 'kai@example.edu',
    password: 'p'.repeat(73),
    confirmPassword: 'p'.repeat(73)
  }, true), (error) => Boolean(error.errors.password));
  assert.equal(validateCredentials({
    name: 'Kai',
    email: 'kai@example.edu',
    password: 'secure-password',
    confirmPassword: 'secure-password'
  }, true), true);
});

test('password recovery validation checks email, token, password length, and confirmation', () => {
  assert.throws(() => validateForgotPassword({ email: 'bad-address' }), (error) => Boolean(error.errors.email));
  assert.equal(validateForgotPassword({ email: 'kai@example.edu' }), true);
  const token = 'A'.repeat(43);
  assert.throws(() => validatePasswordReset({
    token,
    password: 'short',
    confirmPassword: 'short'
  }), (error) => Boolean(error.errors.password));
  assert.throws(() => validatePasswordReset({
    token,
    password: 'correct-horse',
    confirmPassword: 'different-password'
  }), (error) => Boolean(error.errors.confirmPassword));
  assert.throws(() => validatePasswordReset({
    token: 'invalid',
    password: 'correct-horse',
    confirmPassword: 'correct-horse'
  }), (error) => Boolean(error.errors.token));
  assert.equal(validatePasswordReset({
    token,
    password: 'correct-horse',
    confirmPassword: 'correct-horse'
  }), true);
});

test('password recovery email configuration requires SMTP values and HTTPS outside local development', () => {
  const names = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'APP_BASE_URL'];
  const previous = new Map(names.map((name) => [name, process.env[name]]));
  try {
    Object.assign(process.env, {
      SMTP_HOST: 'smtp.example.test',
      SMTP_PORT: '587',
      SMTP_USER: 'test-user',
      SMTP_PASS: 'test-password',
      SMTP_FROM: 'FindIT Test <findit@example.test>',
      APP_BASE_URL: 'https://findit.example.test'
    });
    assert.equal(getPasswordResetEmailConfig().baseUrl, 'https://findit.example.test');
    process.env.APP_BASE_URL = 'http://findit.example.test';
    assert.throws(() => getPasswordResetEmailConfig(), (error) => error.statusCode === 503);
    process.env.APP_BASE_URL = 'http://localhost:3000';
    assert.equal(getPasswordResetEmailConfig().baseUrl, 'http://localhost:3000');
    process.env.SMTP_PASS = '';
    assert.throws(() => getPasswordResetEmailConfig(), (error) =>
      error.statusCode === 503 && error.message.includes('SMTP_PASS'));
  } finally {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test('date and PHP formatting helpers return safe display strings', () => {
  assert.equal(formatDate('not a date'), 'Date unavailable');
  assert.match(formatDate('2026-12-10'), /2026/);
  assert.match(formatCurrency(125), /125/);
  assert.equal(escapeHTML('<script>"&</script>'), '&lt;script&gt;&quot;&amp;&lt;/script&gt;');
});
