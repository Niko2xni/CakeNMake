import { describe, it, expect } from 'vitest';
import { formatBadgeCount } from './badgeUtils';

describe('formatBadgeCount', () => {
  it('returns null for zero, negative or non-numeric counts', () => {
    expect(formatBadgeCount(0)).toBeNull();
    expect(formatBadgeCount(-1)).toBeNull();
    expect(formatBadgeCount(null)).toBeNull();
    expect(formatBadgeCount(undefined)).toBeNull();
    expect(formatBadgeCount('abc')).toBeNull();
  });

  it('formats counts from 1 to 99 as strings', () => {
    expect(formatBadgeCount(1)).toBe('1');
    expect(formatBadgeCount(7)).toBe('7');
    expect(formatBadgeCount(99)).toBe('99');
    expect(formatBadgeCount('42')).toBe('42');
  });

  it('caps counts greater than 99 with "99+"', () => {
    expect(formatBadgeCount(100)).toBe('99+');
    expect(formatBadgeCount(101)).toBe('99+');
    expect(formatBadgeCount(999)).toBe('99+');
    expect(formatBadgeCount(5000)).toBe('99+');
  });
});

