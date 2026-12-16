export function imageSource(value) {
  if (typeof value !== 'string') return '';
  try {
    const url = new URL(value, window.location.origin);
    if (url.protocol === 'https:' || url.protocol === 'http:' || value.startsWith('data:image/')) return value;
  } catch {
    return '';
  }
  return '';
}
