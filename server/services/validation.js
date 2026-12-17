const categories = [
  'Electronics',
  'Personal Belongings',
  'Identification Cards',
  'School Supplies',
  'Clothing',
  'Accessories',
  'Others'
];

function manilaToday() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const part = (type) => parts.find((entry) => entry.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function isValidDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function validateItem(input, { today = manilaToday() } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('Report data must be a JSON object.'), { statusCode: 400 });
  }
  const required = ['category', 'description', 'date', 'location', 'type'];
  for (const field of required) {
    if (typeof input[field] !== 'string' || !input[field].trim()) {
      throw Object.assign(new Error(`${field} is required.`), { statusCode: 400 });
    }
  }
  if (input.name !== undefined && input.name !== null && typeof input.name !== 'string') {
    throw Object.assign(new Error('Item name must be text.'), { statusCode: 400 });
  }
  if (!categories.includes(input.category)) {
    throw Object.assign(new Error('Choose a valid item category.'), { statusCode: 400 });
  }
  if (!['lost', 'found'].includes(input.type)) {
    throw Object.assign(new Error('Item type must be lost or found.'), { statusCode: 400 });
  }
  if (!isValidDateOnly(input.date)) {
    throw Object.assign(new Error('Enter a valid date in YYYY-MM-DD format.'), { statusCode: 400 });
  }
  if (input.date > today) {
    throw Object.assign(new Error('The report date cannot be in the future.'), { statusCode: 400 });
  }
  if (input.verificationDetails !== undefined && typeof input.verificationDetails !== 'string') {
    throw Object.assign(new Error('Private verification details must be text.'), { statusCode: 400 });
  }
  if (typeof input.verificationDetails === 'string' && input.verificationDetails.length > 1000) {
    throw Object.assign(new Error('Private verification details must be 1000 characters or fewer.'), { statusCode: 400 });
  }
  const hasEstimatedValue = input.estimatedValue !== null && input.estimatedValue !== undefined && input.estimatedValue !== '';
  if (input.type === 'lost' && hasEstimatedValue &&
      (!Number.isFinite(Number(input.estimatedValue)) || Number(input.estimatedValue) < 0)) {
    throw Object.assign(new Error('Estimated value must be a non-negative number.'), { statusCode: 400 });
  }
  const description = input.description.trim().slice(0, 2000);
  const name = typeof input.name === 'string' && input.name.trim()
    ? input.name.trim().slice(0, 100)
    : description.split(/\r?\n/, 1)[0].trim().slice(0, 100) || `${input.category} item`;
  return {
    name,
    category: input.category,
    description,
    date: `${input.date}T00:00:00.000Z`,
    location: input.location.trim().slice(0, 200),
    type: input.type,
    imageUrl: typeof input.imageUrl === 'string' ? input.imageUrl.trim().slice(0, 2000) : '',
    estimatedValue: input.type === 'lost' && hasEstimatedValue
      ? Number(input.estimatedValue)
      : null,
    verificationDetails: input.type === 'found' && typeof input.verificationDetails === 'string'
      ? input.verificationDetails.trim().slice(0, 1000)
      : ''
  };
}

export function validateClaim(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw Object.assign(new Error('Claim data must be a JSON object.'), { statusCode: 400 });
  }
  if (typeof input.explanation !== 'string' || input.explanation.trim().length < 10) {
    throw Object.assign(new Error('Please explain ownership in at least 10 characters.'), { statusCode: 400 });
  }
  return {
    explanation: input.explanation.trim().slice(0, 2000),
    details: typeof input.details === 'string' ? input.details.trim().slice(0, 1000) : '',
    imageUrl: typeof input.imageUrl === 'string' ? input.imageUrl.trim().slice(0, 2000) : ''
  };
}
