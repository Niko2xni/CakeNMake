/**
 * Formats a notification/update count for display on navigation icons.
 * When count > 99, returns '99+'.
 * When count <= 0 or not a number, returns null (no badge).
 */
export function formatBadgeCount(count) {
  const num = Number(count);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num > 99) return '99+';
  return String(Math.floor(num));
}

