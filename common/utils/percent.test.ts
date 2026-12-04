import { describe, expect, it } from 'vitest';

import { formatPercent, formatShare, percentText } from './percent';

describe('formatPercent', () => {
  it('rounds to a whole percent from 10% up', () => {
    expect(formatPercent(79.37)).toBe('79%');
    expect(formatPercent(10)).toBe('10%');
    expect(formatPercent(56.5)).toBe('57%');
  });

  it('keeps a tenth under 10%, so small shares are not all 0% or 1%', () => {
    expect(formatPercent(2.29)).toBe('2.3%');
    expect(formatPercent(0.57)).toBe('0.6%');
    expect(formatPercent(2)).toBe('2.0%');
    expect(formatPercent(0)).toBe('0.0%');
  });

  it('decides on the rounded figure, so 9.96 reads 10% rather than 10.0%', () => {
    expect(formatPercent(9.96)).toBe('10%');
    expect(formatPercent(9.94)).toBe('9.9%');
  });

  it('never rounds a sliver down to zero', () => {
    expect(formatPercent(0.03)).toBe('<0.1%');
    expect(formatPercent(0.05)).toBe('0.1%');
  });

  it('never rounds up to 100% short of it', () => {
    expect(formatPercent(99.96)).toBe('>99%');
    expect(formatPercent(99.5)).toBe('>99%');
    expect(formatPercent(99.44)).toBe('99%');
    expect(formatPercent(100)).toBe('100%');
    expect(formatPercent(100.4)).toBe('100%');
    expect(formatPercent(112.6)).toBe('113%');
  });

  it('shows a dash when there is no value', () => {
    expect(formatPercent(undefined)).toBe('—');
    expect(formatPercent(null)).toBe('—');
    expect(formatPercent(NaN)).toBe('—');
    expect(formatPercent(Infinity)).toBe('—');
  });
});

describe('formatShare', () => {
  it('formats a 0–1 share the same way', () => {
    expect(formatShare(0.7937)).toBe('79%');
    expect(formatShare(0.0057)).toBe('0.6%');
    expect(formatShare(0.0996)).toBe('10%');
    expect(formatShare(undefined)).toBe('—');
  });
});

describe('percentText', () => {
  it('leaves the % sign off, for widgets that set it in smaller type', () => {
    expect(percentText(4.26)).toBe('4.3');
    expect(percentText(85.2)).toBe('85');
  });
});
