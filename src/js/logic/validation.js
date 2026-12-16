import { getTodayDate, isValidCalendarDate } from './itemLogic.js';

const categories = [
  'Electronics',
  'Personal Belongings',
  'Identification Cards',
  'School Supplies',
  'Clothing',
  'Accessories',
  'Others'
];

export class ValidationError extends Error {
  constructor(errors) {
    super('Please correct the highlighted fields.');
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

function throwIfInvalid(errors) {
  if (Object.keys(errors).length) throw new ValidationError(errors);
  return true;
}

export function validateReport(values, today = getTodayDate()) {
  const errors = {};
  const required = ['name', 'category', 'description', 'date', 'location'];
  for (const field of required) {
    if (!String(values[field] ?? '').trim()) errors[field] = 'This field is required.';
  }
  if (values.name && String(values.name).trim().length > 100) {
    errors.name = 'Use 100 characters or fewer.';
  }
  if (values.category && !categories.includes(values.category)) {
    errors.category = 'Choose a category from the list.';
  }
  if (values.date && !isValidCalendarDate(values.date)) {
    errors.date = 'Enter a valid date in YYYY-MM-DD format.';
  } else if (values.date && values.date > today) {
    errors.date = 'The report date cannot be in the future.';
  }
  if (typeof values.verificationDetails === 'string' && values.verificationDetails.length > 1000) {
    errors.verificationDetails = 'Use 1000 characters or fewer.';
  }
  if (values.estimatedValue !== '' && values.estimatedValue !== undefined &&
      (!Number.isFinite(Number(values.estimatedValue)) || Number(values.estimatedValue) < 0)) {
    errors.estimatedValue = 'Enter a valid non-negative amount.';
  }
  return throwIfInvalid(errors);
}

export function validateClaim(values) {
  const errors = {};
  if (!String(values.explanation ?? '').trim()) errors.explanation = 'Tell us why you believe this item is yours.';
  else if (String(values.explanation).trim().length < 10) errors.explanation = 'Please write at least 10 characters.';
  return throwIfInvalid(errors);
}

export function validateCredentials(values, isRegister = false) {
  const errors = {};
  const name = String(values.name ?? '').trim();
  const email = String(values.email ?? '').trim();
  const password = String(values.password ?? '');
  const passwordBytes = new TextEncoder().encode(password).length;
  if (isRegister && name.length < 2) errors.name = 'Enter your name.';
  if (isRegister && name.length > 100) errors.name = 'Use 100 characters or fewer.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (passwordBytes < 8) errors.password = 'Use at least 8 characters.';
  else if (isRegister && passwordBytes > 72) errors.password = 'Use a password of no more than 72 bytes.';
  if (isRegister && password !== String(values.confirmPassword ?? '')) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return throwIfInvalid(errors);
}

export function validateForgotPassword(values) {
  const errors = {};
  const email = String(values.email ?? '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    errors.email = 'Enter a valid email address.';
  }
  return throwIfInvalid(errors);
}

export function validatePasswordReset(values) {
  const errors = {};
  const token = String(values.token ?? '');
  const password = String(values.password ?? '');
  const confirmPassword = String(values.confirmPassword ?? '');
  const passwordBytes = new TextEncoder().encode(password).length;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) errors.token = 'This reset link is invalid or expired.';
  if (passwordBytes < 8) errors.password = 'Use at least 8 characters.';
  else if (passwordBytes > 72) errors.password = 'Use a password of no more than 72 bytes.';
  if (!confirmPassword) errors.confirmPassword = 'Confirm your new password.';
  else if (password !== confirmPassword) errors.confirmPassword = 'Passwords do not match.';
  return throwIfInvalid(errors);
}

export function validateProfile(values) {
  const errors = {};
  if (String(values.name ?? '').trim().length < 2) errors.name = 'Enter at least 2 characters.';
  if (String(values.name ?? '').trim().length > 100) errors.name = 'Use 100 characters or fewer.';
  return throwIfInvalid(errors);
}
