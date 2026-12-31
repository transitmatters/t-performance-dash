import { useMemo } from 'react';
import { useSpeedMapDays, useSpeedMapGeometry } from '../../common/api/hooks/speedMap';
import { mergeFailedQueries } from '../../common/api/utils/retryableQuery';
import { ChartPageDiv } from '../../common/components/charts/ChartPageDiv';
import { WidgetDiv } from '../../common/components/widgets/WidgetDiv';
import { WidgetTitle } from '../../common/components/widgets/WidgetTitle';
import { YESTERDAY_STRING } from '../../common/constants/dates';
import { useLinePage, useSingleDate } from '../../common/hooks/usePageParams';
import type { RapidTransitLineShort } from '../../common/types/stations';
import { DIRECTION_IDS } from '../busspeedmap/constants';
import { PeriodInProgressBadge } from '../busspeedmap/InProgressBadge';
import { useDayType, useShownPeriod, useTimeBand } from '../busspeedmap/useBusSpeedParams';
import { SubwaySpeedDataNotes } from './SubwaySpeedDataNotes';
import { SubwaySpeedMapPanel } from './SubwaySpeedMapPanel';
import type { SpeedMapState } from './types';
import { useSubwayDirection } from './useSubwaySpeedParams';
import { isRapidTransitLineShort, periodDays, speedMapSummary, summarizeSegments } from './utils';

export function SubwaySpeedMapDetails() {
  const { lineShort, color } = useLinePage();
  if (!isRapidTransitLineShort(lineShort)) return null;
  return <SubwaySpeedMap line={lineShort} color={color} />;
}

const SubwaySpeedMap = ({ line, color }: { line: RapidTransitLineShort; color: string }) => {
  const { date } = useSingleDate();
  const { shown: period } = useShownPeriod();
  const { value: dayType } = useDayType();
  const { value: timeBand } = useTimeBand();
  const direction = useSubwayDirection(line);

  const days = useMemo(() => periodDays(date, period, YESTERDAY_STRING), [date, period]);
  const result = useSpeedMapDays(line, days);
  const geometry = useSpeedMapGeometry();
  const speeds = useMemo(
    () =>
      result.status === 'success'
        ? summarizeSegments(result.days, { line, period, dayType, timeBand })
        : undefined,
    [result, line, period, dayType, timeBand]
  );

  const summary = speedMapSummary({
    direction: direction.options.find(([key]) => key === direction.value)?.[1],
    date,
    period,
    dayType,
    timeBand,
  });
  const failed = mergeFailedQueries([
    ...(result.status === 'error' ? [result.query] : []),
    ...(geometry.isError ? [geometry] : []),
  ]);
  const state: SpeedMapState = failed
    ? { status: 'error', query: failed }
    : geometry.data && speeds
      ? { status: 'ready', geometry: geometry.data, speeds }
      : { status: 'pending' };

  return (
    <ChartPageDiv>
      <WidgetDiv>
        <WidgetTitle
          title={
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {summary}
              <PeriodInProgressBadge date={date} period={period} latestDate={YESTERDAY_STRING} />
            </span>
          }
        />
        <div className="flex flex-col gap-3">
          <SubwaySpeedMapPanel
            line={line}
            stationColor={color}
            directionId={DIRECTION_IDS[direction.value]}
            state={state}
          />
        </div>
      </WidgetDiv>
      <SubwaySpeedDataNotes />
    </ChartPageDiv>
  );
};
