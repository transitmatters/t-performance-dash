import { describe, expect, it, vi } from 'vitest';
import { mergeFailedQueries } from './retryableQuery';

describe('mergeFailedQueries', () => {
  it('is undefined when nothing failed', () => {
    expect(mergeFailedQueries([])).toBeUndefined();
  });

  it('keeps the first error and retries every failed query', () => {
    const first = { error: new Error('first'), isFetching: false, refetch: vi.fn() };
    const second = { error: new Error('second'), isFetching: true, refetch: vi.fn() };
    const merged = mergeFailedQueries([first, second]);

    expect(merged?.error).toBe(first.error);
    expect(merged?.isFetching).toBe(true);
    merged?.refetch();
    expect(first.refetch).toHaveBeenCalledOnce();
    expect(second.refetch).toHaveBeenCalledOnce();
  });
});
