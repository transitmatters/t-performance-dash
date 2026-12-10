import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { Widget } from '../../common/components/widgets';
import { TitleWithInfo } from '../../common/components/general/InfoTooltip';
import { useReliabilityDirection } from '../../common/hooks/usePageFilters';
import type { ReliabilityEntry } from '../../common/types/dataPoints';
import type { Line } from '../../common/types/lines';
import type { AggType } from '../speed/constants/speeds';
import { BunchingAndGapsLines } from './charts/BunchingAndGapsLines';
import { HeadwayBreakdown } from './charts/HeadwayBreakdown';
import { OnTimeBars } from './charts/OnTimeBars';
import { getHeadwayTotals, toHeadwayRows } from './utils';

interface HeadwayReliabilityProps {
  reliability: UseQueryResult<ReliabilityEntry[]>;
  line: Line;
  agg: AggType;
  startDate?: string;
  endDate?: string;
}

/** Each period's headway counts, in the direction the page shows. Bus counts have no direction. */
export const useHeadwayRows = (data: ReliabilityEntry[] | undefined, line: Line) => {
  const { value: direction } = useReliabilityDirection();
  return toHeadwayRows(data ?? [], line === 'line-bus' ? 'both' : direction);
};

/** Headway reliability for a subway line or bus route. Only subway counts are split by direction. */
export const HeadwayReliability = ({
  reliability,
  line,
  agg,
  startDate,
  endDate,
}: HeadwayReliabilityProps) => {
  const isBus = line === 'line-bus';
  const vehicle = isBus ? 'bus' : 'train';

  const rows = useHeadwayRows(reliability.data, line);
  const ready = [reliability, startDate, endDate];

  if (!startDate || !endDate) return null;
  const chartProps = { rows, agg, startDate, endDate };

  const card = (title: string, info: string, chart: ReactNode) => (
    <Widget title={<TitleWithInfo title={title} info={info} />} ready={ready}>
      {chart}
    </Widget>
  );

  return (
    <>
      {card(
        'Headways by share of scheduled gap',
        `A headway is the gap between one ${vehicle} and the next. Each is compared with the scheduled headway at that time: on time is within 25% of it (with a ${vehicle} every 8 minutes, a gap of 6–10 minutes), bunched is half of it or less, and a long gap is half again as long or more.`,
        <HeadwayBreakdown counts={getHeadwayTotals(rows)} />
      )}
      {card(
        'Headways on time',
        `The share of headways within 25% of the scheduled headway. This is the measure the home page judges each line on.`,
        <OnTimeBars {...chartProps} />
      )}
      {card(
        'Headways bunched or with long gaps',
        `Long gaps mean longer waits. Bunching often follows them, as the next ${vehicle} catches up to the late one, so the two tend to rise together.`,
        <BunchingAndGapsLines {...chartProps} />
      )}
    </>
  );
};
