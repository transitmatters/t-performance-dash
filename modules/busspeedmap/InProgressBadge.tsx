import dayjs from 'dayjs';
import { useLatestBusSpeedDate } from '../../common/api/hooks/busSpeedSegments';
import { Badge } from '../../common/components/ui/badge';
import type { Period } from './types';
import { inProgressThrough } from './utils';

interface InProgressBadgeProps {
  date?: string;
  period: Period;
}

/** Marks a week or month whose figures stop at `latestDate`, the newest day with data. */
export const PeriodInProgressBadge = ({
  date,
  period,
  latestDate,
}: InProgressBadgeProps & { latestDate: string | undefined }) => {
  const throughDate = inProgressThrough(date, period, latestDate);
  if (!throughDate) return null;
  const through = dayjs(throughDate).format('MMM D');
  return (
    <Badge
      variant="warning"
      title={`Figures cover service through ${through}, not the full ${period === 'weekly' ? 'week' : 'month'}.`}
    >
      In progress · through {through}
    </Badge>
  );
};

/** The current week or month has a bus file too, built from the days so far. */
export const InProgressBadge = (props: InProgressBadgeProps) => {
  const { data: latestDate } = useLatestBusSpeedDate();
  return <PeriodInProgressBadge {...props} latestDate={latestDate} />;
};
