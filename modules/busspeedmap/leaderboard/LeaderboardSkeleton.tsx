import { Skeleton } from '../../../common/components/ui/skeleton';

// Uneven widths, so the rows read as a list of names rather than a block of identical bars.
const NAME_WIDTHS = ['w-20', 'w-24', 'w-16', 'w-28', 'w-20', 'w-24', 'w-16'];
const STOPS_WIDTHS = ['w-56', 'w-44', 'w-64', 'w-48', 'w-52', 'w-40'];

interface LeaderboardSkeletonProps {
  variant: 'route' | 'segment';
  rows: number;
}

/** Rows in the shape of the ranked list about to load, so the page holds its height. */
export const LeaderboardSkeleton = ({ variant, rows }: LeaderboardSkeletonProps) => (
  <div role="status" aria-label="Loading rankings">
    <ol className="flex flex-col divide-y divide-border">
      {Array.from({ length: rows }, (_, index) => (
        <li key={index} className="flex items-start justify-between gap-4 py-2">
          <span className="flex items-start gap-3">
            <span className="flex h-5 w-5 items-center justify-end">
              <Skeleton className="h-3 w-3" />
            </span>
            {variant === 'route' ? (
              <span className="flex h-5 items-center">
                <Skeleton className={`h-3.5 ${NAME_WIDTHS[index % NAME_WIDTHS.length]}`} />
              </span>
            ) : (
              <span className="flex flex-col">
                <span className="flex h-5 items-center">
                  <Skeleton className={`h-3.5 ${NAME_WIDTHS[index % NAME_WIDTHS.length]}`} />
                </span>
                <span className="flex h-5 items-center">
                  <Skeleton
                    className={`h-3.5 max-w-[50vw] ${STOPS_WIDTHS[index % STOPS_WIDTHS.length]}`}
                  />
                </span>
                <span className="flex h-4 items-center">
                  <Skeleton className="h-2.5 w-28" />
                </span>
              </span>
            )}
          </span>
          <span className="flex flex-col items-end">
            <span className="flex h-5 items-center">
              <Skeleton className="h-3.5 w-12" />
            </span>
            {variant === 'segment' && (
              <span className="flex h-4 items-center">
                <Skeleton className="h-2.5 w-20" />
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
    <span className="sr-only">Loading rankings…</span>
  </div>
);
