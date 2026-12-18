/** What an error notice needs of a query: why it failed, and a way to try again. */
export interface RetryableQuery {
  error: Error | null;
  isFetching: boolean;
  refetch: () => unknown;
}

/** Several failed queries as one, whose retry refetches them all. Undefined when none failed. */
export const mergeFailedQueries = (failed: RetryableQuery[]): RetryableQuery | undefined => {
  const [first] = failed;
  if (!first) return undefined;
  return {
    error: first.error,
    isFetching: failed.some((query) => query.isFetching),
    refetch: () => failed.forEach((query) => query.refetch()),
  };
};
